from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from database import get_db
import models
import schema
from routers.auth import WorkspacePrincipal, current_workspace, require_csrf
from routers.workspace import get_workspace_lead_or_404

router = APIRouter(prefix="/leads", tags=["Leads"])

@router.post("/", response_model=schema.LeadResponse)
def create_lead(
    lead: schema.LeadCreate,
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(require_csrf),
):
    db_lead = models.Lead(**lead.model_dump(), workspace_id=principal.workspace_id)
    db.add(db_lead)
    db.commit()
    db.refresh(db_lead)
    return db_lead

@router.get("/", response_model=List[schema.LeadResponse])
def get_all_leads(
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(current_workspace),
):
    return db.query(models.Lead).filter(models.Lead.workspace_id == principal.workspace_id).all()

@router.get("/{lead_id}", response_model=schema.LeadResponse)
def get_lead(
    lead_id: int,
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(current_workspace),
):
    return get_workspace_lead_or_404(db, principal.workspace_id, lead_id)
