from datetime import datetime, timedelta
from typing import Any
from sqlalchemy.orm import Session
from sqlalchemy import desc

import models
import conversation_models


def _parse_due_date(raw_date: Any) -> datetime | None:
    """Safely parse ISO date strings if present inside structured action_items."""
    if not raw_date or not isinstance(raw_date, str):
        return None
    for fmt in ("%Y-%m-%d", "%Y-%m-%dT%H:%M:%S", "%Y-%m-%d %H:%M:%S", "%d-%m-%Y"):
        try:
            return datetime.strptime(raw_date.strip()[:19], fmt)
        except ValueError:
            continue
    return None


def get_follow_up_recommendations(db: Session, workspace_id: int) -> dict:
    """
    Generate prioritized follow-up recommendations:
    1. Overdue meeting action items from MeetingSummary / Conversation.
    2. High-priority leads (LeadScore.priority == 'high' or total_score >= 75) without an OutreachPlan.
    3. Active leads stuck in 'new' without recent outreach or meeting follow-up.
    """
    now = datetime.utcnow()
    overdue_cutoff = now - timedelta(days=2)
    recommendations: list[dict] = []

    leads = db.query(models.Lead).filter(models.Lead.workspace_id == workspace_id).all()
    lead_map = {lead.id: lead for lead in leads}

    # Preload latest score per lead
    latest_scores: dict[int, models.LeadScore] = {}
    all_scores = (
        db.query(models.LeadScore)
        .filter(models.LeadScore.workspace_id == workspace_id)
        .order_by(models.LeadScore.lead_id, desc(models.LeadScore.created_at))
        .all()
    )
    for sc in all_scores:
        if sc.lead_id not in latest_scores:
            latest_scores[sc.lead_id] = sc

    # Preload leads that already have an outreach draft
    leads_with_outreach = {
        row[0]
        for row in db.query(models.OutreachPlan.lead_id)
        .filter(models.OutreachPlan.workspace_id == workspace_id)
        .distinct()
        .all()
    }

    # 1. Overdue meeting action items
    summaries = (
        db.query(conversation_models.MeetingSummary)
        .filter(conversation_models.MeetingSummary.workspace_id == workspace_id)
        .order_by(desc(conversation_models.MeetingSummary.created_at))
        .all()
    )
    convo_map = {
        c.id: c
        for c in db.query(conversation_models.Conversation)
        .filter(conversation_models.Conversation.workspace_id == workspace_id)
        .all()
    }

    for summary in summaries:
        lead = lead_map.get(summary.lead_id)
        if not lead:
            continue
        convo = convo_map.get(summary.conversation_id)
        meeting_ref_date = (
            convo.meeting_date if convo and convo.meeting_date else summary.created_at
        )
        meeting_title = (
            convo.meeting_title if convo else f"Conversation #{summary.conversation_id}"
        )

        items = summary.action_items or []
        for idx, item in enumerate(items):
            if isinstance(item, dict):
                status = str(item.get("status", "")).lower()
                if item.get("completed") is True or status in {"done", "completed", "closed"}:
                    continue
                task_text = (
                    item.get("task")
                    or item.get("action")
                    or item.get("description")
                    or item.get("title")
                    or str(item)
                )
                due_dt = _parse_due_date(item.get("due_date") or item.get("deadline"))
                is_overdue = (due_dt is not None and due_dt < now) or (
                    due_dt is None and meeting_ref_date < overdue_cutoff
                )
                due_label = (
                    due_dt.strftime("%Y-%m-%d")
                    if due_dt
                    else f"{max(1, (now - meeting_ref_date).days)}d since meeting"
                )
            else:
                task_text = str(item).strip()
                if not task_text:
                    continue
                is_overdue = meeting_ref_date < overdue_cutoff
                due_label = f"{max(1, (now - meeting_ref_date).days)}d since meeting"

            if is_overdue:
                recommendations.append(
                    {
                        "id": f"overdue-{summary.id}-{idx}",
                        "category": "overdue_action_item",
                        "urgency": "high",
                        "lead_id": lead.id,
                        "company_name": lead.company_name,
                        "contact_person": lead.contact_person or lead.email,
                        "lead_status": lead.status,
                        "next_action": f"Complete overdue action item: {task_text}",
                        "reason": (
                            f"Action item from '{meeting_title}' is overdue ({due_label}) "
                            f"and risks stalling deal momentum."
                        ),
                        "target_route": f"/Conversations?leadId={lead.id}",
                        "cta_label": "Review Meeting",
                        "created_at": meeting_ref_date.isoformat(),
                    }
                )

    # 2. High-priority leads without an outreach draft
    for lead in leads:
        if lead.status and lead.status.lower() in {"won", "lost", "closed", "disqualified"}:
            continue

        score = latest_scores.get(lead.id)
        has_draft = lead.id in leads_with_outreach

        is_high_priority = False
        reason_detail = ""
        if score:
            prio = (score.priority or "").lower()
            if prio in {"high", "urgent", "hot"} or (score.total_score and score.total_score >= 75):
                is_high_priority = True
                prob_str = (
                    f" ({round(score.conversion_probability * 100)}% conversion probability)"
                    if score.conversion_probability is not None
                    else ""
                )
                reason_detail = (
                    f"Scored {score.total_score}/100 ({score.priority.upper()} priority){prob_str}, "
                    f"but no outreach draft has been generated yet."
                )

        if is_high_priority and not has_draft:
            recommendations.append(
                {
                    "id": f"missing-outreach-{lead.id}",
                    "category": "missing_outreach",
                    "urgency": "high",
                    "lead_id": lead.id,
                    "company_name": lead.company_name,
                    "contact_person": lead.contact_person or lead.email,
                    "lead_status": lead.status,
                    "next_action": f"Generate and send initial outreach email to {lead.company_name}",
                    "reason": reason_detail,
                    "target_route": f"/Outreach?leadId={lead.id}",
                    "cta_label": "Draft Outreach",
                    "created_at": lead.created_at.isoformat() if lead.created_at else now.isoformat(),
                }
            )
        elif not has_draft and (lead.status or "").lower() == "new":
            days_old = max(0, (now - lead.created_at).days) if lead.created_at else 0
            recommendations.append(
                {
                    "id": f"new-no-outreach-{lead.id}",
                    "category": "missing_outreach",
                    "urgency": "medium",
                    "lead_id": lead.id,
                    "company_name": lead.company_name,
                    "contact_person": lead.contact_person or lead.email,
                    "lead_status": lead.status,
                    "next_action": f"Create first outreach draft for {lead.company_name}",
                    "reason": (
                        f"Lead is in 'new' status ({days_old}d old) with no outreach plan drafted yet."
                    ),
                    "target_route": f"/Outreach?leadId={lead.id}",
                    "cta_label": "Draft Outreach",
                    "created_at": lead.created_at.isoformat() if lead.created_at else now.isoformat(),
                }
            )

    urgency_rank = {"high": 0, "medium": 1, "low": 2}
    recommendations.sort(key=lambda r: urgency_rank.get(r["urgency"], 3))

    return {
        "total_count": len(recommendations),
        "overdue_action_items_count": sum(
            1 for r in recommendations if r["category"] == "overdue_action_item"
        ),
        "missing_outreach_count": sum(
            1 for r in recommendations if r["category"] == "missing_outreach"
        ),
        "recommendations": recommendations,
    }
