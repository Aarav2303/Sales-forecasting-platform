from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

import models
from database import get_db
from routers.auth import current_account

# Keep CRM history under the existing JWT cookie's /auth scope.
router = APIRouter(
    prefix="/auth/crm-activity",
    tags=["CRM Activity History"],
    dependencies=[Depends(current_account)],
)


@router.get("/import-runs")
def list_hubspot_import_runs(
    mode: Optional[str] = Query(default=None, description="Filter by mode: live or sandbox"),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
):
    query = db.query(models.HubSpotImportRun)
    if mode and mode.strip().lower() != "all":
        query = query.filter(models.HubSpotImportRun.mode == mode.strip().lower())

    runs = (
        query.order_by(models.HubSpotImportRun.synced_at.desc(), models.HubSpotImportRun.id.desc())
        .limit(limit)
        .all()
    )

    return [
        {
            "id": run.id,
            "mode": run.mode,
            "created": run.created_count,
            "updated": run.updated_count,
            "skipped": run.skipped_count,
            "total_processed": run.created_count + run.updated_count + run.skipped_count,
            "synced_at": run.synced_at.isoformat() if isinstance(run.synced_at, datetime) else str(run.synced_at),
            "lead_id": None,
            "lead_name": None,
        }
        for run in runs
    ]


@router.get("/activities")
def list_crm_activities(
    lead_id: Optional[int] = Query(default=None, ge=1),
    activity_type: Optional[str] = Query(default=None, description="Filter by activity type or source"),
    search: Optional[str] = Query(default=None, description="Search lead, title, or detail"),
    limit: int = Query(default=100, ge=1, le=300),
    db: Session = Depends(get_db),
):
    activity_query = (
        db.query(models.ActivityLog, models.Lead)
        .join(models.Lead, models.ActivityLog.lead_id == models.Lead.id)
    )
    if lead_id is not None:
        activity_query = activity_query.filter(models.ActivityLog.lead_id == lead_id)

    sync_query = (
        db.query(models.CrmSyncLog, models.Lead)
        .join(models.Lead, models.CrmSyncLog.lead_id == models.Lead.id)
    )
    if lead_id is not None:
        sync_query = sync_query.filter(models.CrmSyncLog.lead_id == lead_id)

    items = []

    for act, lead in activity_query.all():
        items.append(
            {
                "id": f"activity-{act.id}",
                "record_id": act.id,
                "source": "activity_log",
                "activity_type": act.activity_type or "crm_sync",
                "title": act.title,
                "detail": act.detail or "",
                "badge": None,
                "platform": None,
                "occurred_at": act.created_at,
                "lead_id": lead.id,
                "company_name": lead.company_name,
                "contact_person": lead.contact_person,
                "lead_email": lead.email,
                "lead_status": lead.status,
            }
        )

    for sync, lead in sync_query.all():
        items.append(
            {
                "id": f"sync-{sync.id}",
                "record_id": sync.id,
                "source": "crm_sync_log",
                "activity_type": "crm_sync",
                "title": sync.sync_status,
                "detail": sync.detail or f"{sync.crm_platform} ({sync.badge})",
                "badge": sync.badge,
                "platform": sync.crm_platform,
                "occurred_at": sync.synced_at,
                "lead_id": lead.id,
                "company_name": lead.company_name,
                "contact_person": lead.contact_person,
                "lead_email": lead.email,
                "lead_status": lead.status,
            }
        )

    if activity_type and activity_type.strip().lower() != "all":
        filter_val = activity_type.strip().lower()
        items = [
            item
            for item in items
            if item["activity_type"].lower() == filter_val
            or item["source"].lower() == filter_val
            or (item["platform"] and item["platform"].lower() == filter_val)
        ]

    if search and search.strip():
        needle = search.strip().lower()
        items = [
            item
            for item in items
            if needle in (item["title"] or "").lower()
            or needle in (item["detail"] or "").lower()
            or needle in (item["company_name"] or "").lower()
            or needle in (item["contact_person"] or "").lower()
            or needle in (item["lead_email"] or "").lower()
        ]

    items.sort(key=lambda x: x["occurred_at"], reverse=True)
    trimmed = items[:limit]

    return [
        {
            **item,
            "occurred_at": (
                item["occurred_at"].isoformat()
                if isinstance(item["occurred_at"], datetime)
                else str(item["occurred_at"])
            ),
        }
        for item in trimmed
    ]


@router.get("/leads/{lead_id}")
def get_lead_crm_activity(lead_id: int, db: Session = Depends(get_db)):
    lead = db.query(models.Lead).filter(models.Lead.id == lead_id).first()
    if not lead:
        raise HTTPException(status_code=404, detail="Lead not found")

    activities = (
        db.query(models.ActivityLog)
        .filter(models.ActivityLog.lead_id == lead.id)
        .order_by(models.ActivityLog.created_at.desc(), models.ActivityLog.id.desc())
        .all()
    )
    sync_logs = (
        db.query(models.CrmSyncLog)
        .filter(models.CrmSyncLog.lead_id == lead.id)
        .order_by(models.CrmSyncLog.synced_at.desc(), models.CrmSyncLog.id.desc())
        .all()
    )

    return {
        "lead": {
            "id": lead.id,
            "company_name": lead.company_name,
            "contact_person": lead.contact_person,
            "email": lead.email,
            "status": lead.status,
        },
        "activities": [
            {
                "id": a.id,
                "title": a.title,
                "activity_type": a.activity_type,
                "detail": a.detail,
                "created_at": a.created_at.isoformat(),
            }
            for a in activities
        ],
        "sync_logs": [
            {
                "id": s.id,
                "crm_platform": s.crm_platform,
                "sync_status": s.sync_status,
                "badge": s.badge,
                "detail": s.detail,
                "synced_at": s.synced_at.isoformat(),
            }
            for s in sync_logs
        ],
    }
