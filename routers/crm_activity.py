from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

import models
from crm_display import utc_iso, simulation_title
from database import get_db
from routers.auth import WorkspacePrincipal, current_workspace
from routers.workspace import get_workspace_lead_or_404

# Keep CRM history under the existing JWT cookie's /auth scope.
router = APIRouter(
    prefix="/auth/crm-activity",
    tags=["CRM Activity History"],
)


@router.get("/import-runs")
def list_hubspot_import_runs(
    mode: Optional[str] = Query(default=None, description="Filter by mode: live or sandbox"),
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(current_workspace),
):
    query = db.query(models.HubSpotImportRun).filter(
        models.HubSpotImportRun.workspace_id == principal.workspace_id
    )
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
            "synced_at": utc_iso(run.synced_at) if isinstance(run.synced_at, datetime) else str(run.synced_at),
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
    principal: WorkspacePrincipal = Depends(current_workspace),
):
    activity_query = (
        db.query(models.ActivityLog, models.Lead)
        .join(models.Lead, models.ActivityLog.lead_id == models.Lead.id)
        .filter(
            models.ActivityLog.workspace_id == principal.workspace_id,
            models.Lead.workspace_id == principal.workspace_id,
        )
    )
    if lead_id is not None:
        activity_query = activity_query.filter(models.ActivityLog.lead_id == lead_id)

    sync_query = (
        db.query(models.CrmSyncLog, models.Lead)
        .join(models.Lead, models.CrmSyncLog.lead_id == models.Lead.id)
        .filter(
            models.CrmSyncLog.workspace_id == principal.workspace_id,
            models.Lead.workspace_id == principal.workspace_id,
        )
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
                "title": simulation_title(act.title) if act.activity_type in ("crm_sync", "crm_simulation") else act.title,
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
                "title": simulation_title(sync.sync_status) if sync.crm_platform == "Local simulation" else sync.sync_status,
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
                utc_iso(item["occurred_at"])
                if isinstance(item["occurred_at"], datetime)
                else str(item["occurred_at"])
            ),
        }
        for item in trimmed
    ]


@router.get("/leads/{lead_id}")
def get_lead_crm_activity(
    lead_id: int,
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(current_workspace),
):
    lead = get_workspace_lead_or_404(db, principal.workspace_id, lead_id)

    activities = (
        db.query(models.ActivityLog)
        .filter(models.ActivityLog.lead_id == lead.id, models.ActivityLog.workspace_id == principal.workspace_id)
        .order_by(models.ActivityLog.created_at.desc(), models.ActivityLog.id.desc())
        .all()
    )
    sync_logs = (
        db.query(models.CrmSyncLog)
        .filter(models.CrmSyncLog.lead_id == lead.id, models.CrmSyncLog.workspace_id == principal.workspace_id)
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
                "title": simulation_title(a.title) if a.activity_type in ("crm_sync", "crm_simulation") else a.title,
                "activity_type": a.activity_type,
                "detail": a.detail,
                "created_at": utc_iso(a.created_at),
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
                "synced_at": utc_iso(s.synced_at),
            }
            for s in sync_logs
        ],
    }
