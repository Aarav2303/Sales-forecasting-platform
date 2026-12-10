from datetime import datetime
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from database import get_db
import models

router = APIRouter(prefix="/crm", tags=["CRM Sync & Activity"])

DEFAULT_STATUS_ITEMS = [
    ("Contact Synced", "Added", "Salesforce", "Contact record synced to CRM"),
    ("Activity Logged", "Updated", "HubSpot", "Outreach & engagement activity logged"),
    ("Deal Stage Updated", "Moved", "Salesforce", "Pipeline stage synchronized"),
    ("Task Created", "New", "Salesforce", "Follow-up task queued in CRM"),
]


class CrmSyncRequest(BaseModel):
    crm_platform: Optional[str] = "Salesforce"
    sync_status: Optional[str] = None
    detail: Optional[str] = None


def _build_status_payload(lead: models.Lead, db: Session) -> dict:
    sync_logs = (
        db.query(models.CrmSyncLog)
        .filter(models.CrmSyncLog.lead_id == lead.id)
        .order_by(models.CrmSyncLog.synced_at.desc(), models.CrmSyncLog.id.desc())
        .all()
    )
    activities = (
        db.query(models.ActivityLog)
        .filter(models.ActivityLog.lead_id == lead.id)
        .order_by(models.ActivityLog.created_at.desc(), models.ActivityLog.id.desc())
        .all()
    )

    latest_by_status = {log.sync_status: log for log in sync_logs}
    status_cards = []
    for label, default_badge, default_platform, default_detail in DEFAULT_STATUS_ITEMS:
        matched = latest_by_status.get(label)
        status_cards.append(
            {
                "label": label,
                "badge": matched.badge if matched else default_badge,
                "platform": matched.crm_platform if matched else default_platform,
                "detail": matched.detail if matched and matched.detail else default_detail,
                "synced_at": matched.synced_at.isoformat() if matched else None,
                "is_synced": matched is not None,
            }
        )

    return {
        "lead_id": lead.id,
        "company_name": lead.company_name,
        "overall_status": "Synced" if sync_logs else "Ready to Sync",
        "last_synced_at": sync_logs[0].synced_at.isoformat() if sync_logs else None,
        "sync_statuses": status_cards,
        "sync_logs": [
            {
                "id": s.id,
                "lead_id": s.lead_id,
                "crm_platform": s.crm_platform,
                "sync_status": s.sync_status,
                "badge": s.badge,
                "detail": s.detail,
                "synced_at": s.synced_at.isoformat(),
            }
            for s in sync_logs
        ],
        "recent_activity": [
            {
                "id": a.id,
                "lead_id": a.lead_id,
                "title": a.title,
                "activity_type": a.activity_type,
                "detail": a.detail or lead.company_name,
                "created_at": a.created_at.isoformat(),
            }
            for a in activities
        ],
    }


@router.post("/sync/{lead_id}")
def sync_lead_to_crm(
    lead_id: int,
    payload: Optional[CrmSyncRequest] = None,
    db: Session = Depends(get_db),
):
    lead = db.query(models.Lead).filter(models.Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    now = datetime.utcnow()
    platform = payload.crm_platform if payload and payload.crm_platform else "Salesforce"
    custom_detail = payload.detail if payload else None

    statuses_to_record = (
        [(payload.sync_status, "Synced", custom_detail or f"Synced {lead.company_name} with {platform}")]
        if payload and payload.sync_status
        else [
            (label, badge, custom_detail or f"{label} for {lead.company_name}")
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
        )
        db.add(sync_entry)
        created_logs.append(sync_entry)

        activity_entry = models.ActivityLog(
            lead_id=lead.id,
            title=status_label,
            activity_type="crm_sync",
            detail=f"{lead.company_name} • {detail_text}",
            created_at=now,
        )
        db.add(activity_entry)

    db.commit()
    for entry in created_logs:
        db.refresh(entry)

    status_payload = _build_status_payload(lead, db)
    status_payload["synced_count"] = len(created_logs)
    return status_payload


@router.get("/status/{lead_id}")
def get_crm_status(lead_id: int, db: Session = Depends(get_db)):
    lead = db.query(models.Lead).filter(models.Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")
    return _build_status_payload(lead, db)
