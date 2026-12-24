from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from database import get_db
import models, schema, api_service
from routers.auth import WorkspacePrincipal, current_workspace, require_csrf
from routers.workspace import get_workspace_lead_or_404

router = APIRouter(prefix="/analysis", tags=["Company Analysis"])

@router.post("/{lead_id}", response_model=schema.CompanyAnalysisResponse)
def generate_company_analysis(
    lead_id: int,
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(require_csrf),
):
    lead = get_workspace_lead_or_404(db, principal.workspace_id, lead_id)

    ai_result = api_service.analyze_company_with_gemini(lead)

    analysis = models.CompanyAnalysis(
        lead_id=lead.id,
        company_overview=ai_result.get("company_overview", ""),
        business_needs=ai_result.get("business_needs", ""),
        opportunities=ai_result.get("opportunities", ""),
        industry_analysis=ai_result.get("industry_analysis", ""),
        qualification_score=ai_result.get("qualification_score", 0),
        recommended_action=ai_result.get("recommended_action", ""),
        workspace_id=principal.workspace_id,
    )
    db.add(analysis)
    db.commit()
    db.refresh(analysis)
    return analysis

@router.get("/{lead_id}", response_model=list[schema.CompanyAnalysisResponse])
def get_company_analyses(
    lead_id: int,
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(current_workspace),
):
    get_workspace_lead_or_404(db, principal.workspace_id, lead_id)
    return (
        db.query(models.CompanyAnalysis)
        .filter(
            models.CompanyAnalysis.lead_id == lead_id,
            models.CompanyAnalysis.workspace_id == principal.workspace_id,
        )
        .all()
    )
