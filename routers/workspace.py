"""Small, explicit query helpers for server-side workspace authorization."""

from fastapi import HTTPException
from sqlalchemy.orm import Session

import models


def get_workspace_lead_or_404(db: Session, workspace_id: int, lead_id: int) -> models.Lead:
    lead = (
        db.query(models.Lead)
        .filter(models.Lead.id == lead_id, models.Lead.workspace_id == workspace_id)
        .first()
    )
    if lead is None:
        # Do not reveal whether a record exists in another workspace.
        raise HTTPException(status_code=404, detail="Lead not found")
    return lead
