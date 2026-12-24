from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from conversation_schemas import ConversationBundleResponse, ConversationCreate
from conversation_service import create_conversation_summary, get_conversation_details
from database import get_db
from routers.auth import WorkspacePrincipal, current_workspace, require_csrf
from routers.workspace import get_workspace_lead_or_404

router = APIRouter(prefix="/conversations", tags=["Conversations"])


@router.post(
    "/{lead_id}/summarize",
    response_model=ConversationBundleResponse,
    status_code=status.HTTP_201_CREATED,
)
def summarize_conversation(
    lead_id: int,
    payload: ConversationCreate,
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(require_csrf),
):
    lead = get_workspace_lead_or_404(db, principal.workspace_id, lead_id)
    return create_conversation_summary(db, lead_id, payload, principal.workspace_id, lead.contact_person, lead.company_name)


@router.get("/{lead_id}", response_model=ConversationBundleResponse | None)
def latest_conversation(
    lead_id: int,
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(current_workspace),
):
    get_workspace_lead_or_404(db, principal.workspace_id, lead_id)
    return get_conversation_details(db, lead_id, principal.workspace_id)
