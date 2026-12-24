from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
import models
from crm_display import utc_iso, simulation_title
from routers.auth import WorkspacePrincipal, current_workspace, require_csrf
from routers.workspace import get_workspace_lead_or_404

router = APIRouter(prefix="/crm", tags=["CRM Sync & Activity"])

DEFAULT_STATUS_ITEMS = [
    ("Contact Synced", "Pending", "Local simulation", "Prepare contact record"),
    ("Activity Logged", "Pending", "Local simulation", "Prepare activity log"),
    ("Deal Stage Updated", "Pending", "Local simulation", "Prepare deal-stage update"),
    ("Task Created", "Pending", "Local simulation", "Prepare follow-up task"),
]


class CrmSyncRequest(BaseModel):
    crm_platform: Optional[str] = "Local simulation"
    sync_status: Optional[str] = None
    detail: Optional[str] = None


def _build_status_payload(lead: models.Lead, db: Session, workspace_id: int) -> dict:
    sync_logs = (
        db.query(models.CrmSyncLog)
        .filter(models.CrmSyncLog.lead_id == lead.id, models.CrmSyncLog.workspace_id == workspace_id)
        .order_by(models.CrmSyncLog.synced_at.desc(), models.CrmSyncLog.id.desc())
        .all()
    )
    activities = (
        db.query(models.ActivityLog)
        .filter(models.ActivityLog.lead_id == lead.id, models.ActivityLog.workspace_id == workspace_id)
        .order_by(models.ActivityLog.created_at.desc(), models.ActivityLog.id.desc())
        .all()
    )

    latest_by_status = {}
    for log in sync_logs:
        latest_by_status.setdefault(log.sync_status, log)
    status_cards = []
    for label, default_badge, default_platform, default_detail in DEFAULT_STATUS_ITEMS:
        matched = latest_by_status.get(label)
        status_cards.append(
            {
                "label": label,
                "badge": "Simulated" if matched else "Pending",
                "platform": "Local simulation",
                "detail": "Local simulation recorded; no external CRM write." if matched else default_detail,
                "synced_at": utc_iso(matched.synced_at) if matched else None,
                "is_synced": False,
                "is_simulated": matched is not None,
            }
        )

    return {
        "lead_id": lead.id,
        "company_name": lead.company_name,
        "overall_status": "Simulation recorded" if sync_logs else "Pending",
        "mode": "local_simulation",
        "last_synced_at": utc_iso(sync_logs[0].synced_at) if sync_logs else None,
        "sync_statuses": status_cards,
        "sync_logs": [
            {
                "id": s.id,
                "lead_id": s.lead_id,
                "crm_platform": s.crm_platform,
                "sync_status": s.sync_status,
                "badge": s.badge,
                "detail": s.detail,
                "synced_at": utc_iso(s.synced_at),
            }
            for s in sync_logs
        ],
        "recent_activity": [
            {
                "id": a.id,
                "lead_id": a.lead_id,
                "title": simulation_title(a.title) if a.activity_type in ("crm_sync", "crm_simulation") else a.title,
                "activity_type": a.activity_type,
                "detail": a.detail or lead.company_name,
                "created_at": utc_iso(a.created_at),
            }
            for a in activities
        ],
    }


@router.post("/sync/{lead_id}")
def sync_lead_to_crm(
    lead_id: int,
    payload: Optional[CrmSyncRequest] = None,
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(require_csrf),
):
    lead = get_workspace_lead_or_404(db, principal.workspace_id, lead_id)

    now = datetime.utcnow()
    platform = "Local simulation"
    custom_detail = "Local simulation recorded; no external CRM write."

    statuses_to_record = (
        [(payload.sync_status, "Simulated", custom_detail)]
        if payload and payload.sync_status
        else [
            (label, "Simulated", custom_detail)
            for label, badge, _, _ in DEFAULT_STATUS_ITEMS
        ]
    )

    created_logs = []
    for status_label, badge, detail_text in statuses_to_record:
        sync_entry = models.CrmSyncLog(
            lead_id=lead.id,
            crm_platform=platform,
            sync_status=status_label,
            badge=badge,
            detail=detail_text,
            synced_at=now,
            workspace_id=principal.workspace_id,
        )
        db.add(sync_entry)
        created_logs.append(sync_entry)

        activity_entry = models.ActivityLog(
            lead_id=lead.id,
            title=simulation_title(status_label),
            activity_type="crm_sync",
            detail=f"{lead.company_name} • {detail_text}",
            created_at=now,
            workspace_id=principal.workspace_id,
        )
        db.add(activity_entry)

    db.commit()
    for entry in created_logs:
        db.refresh(entry)

    status_payload = _build_status_payload(lead, db, principal.workspace_id)
    status_payload["simulated_count"] = len(created_logs)
    status_payload["synced_count"] = 0
    return status_payload


@router.get("/status/{lead_id}")
def get_crm_status(
    lead_id: int,
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(current_workspace),
):
    lead = get_workspace_lead_or_404(db, principal.workspace_id, lead_id)
    return _build_status_payload(lead, db, principal.workspace_id)
