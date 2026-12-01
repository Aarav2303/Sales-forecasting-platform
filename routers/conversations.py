from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

import models
from conversation_schemas import ConversationBundleResponse, ConversationCreate
from conversation_service import create_conversation_summary, get_conversation_details
from database import get_db

router = APIRouter(prefix="/conversations", tags=["Conversations"])


def require_lead(lead_id: int, db: Session) -> None:
    if db.get(models.Lead, lead_id) is None:
        raise HTTPException(status_code=404, detail="Lead not found")


@router.post(
    "/{lead_id}/summarize",
    response_model=ConversationBundleResponse,
    status_code=status.HTTP_201_CREATED,
)
def summarize_conversation(
    lead_id: int,
    payload: ConversationCreate,
    db: Session = Depends(get_db),
):
    require_lead(lead_id, db)
    return create_conversation_summary(db, lead_id, payload)


@router.get("/{lead_id}", response_model=ConversationBundleResponse | None)
def latest_conversation(lead_id: int, db: Session = Depends(get_db)):
    require_lead(lead_id, db)
    return get_conversation_details(db, lead_id)
