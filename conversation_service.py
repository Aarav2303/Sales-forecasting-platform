from sqlalchemy import select
from sqlalchemy.orm import Session

from conversation_ai_service import generate_meeting_summary
from conversation_models import Conversation, MeetingSummary
from conversation_schemas import ConversationBundleResponse, ConversationCreate


def create_conversation_summary(
    db: Session, lead_id: int, conversation_data: ConversationCreate, workspace_id: int,
    contact_name: str | None = None, company: str | None = None
) -> ConversationBundleResponse:
    ai_result = generate_meeting_summary(
        meeting_title=conversation_data.meeting_title,
        transcript=conversation_data.transcript,
        participants=conversation_data.participants,
        contact_name=contact_name, company=company, rep_name=conversation_data.rep_name,
    )

    conversation = Conversation(
        lead_id=lead_id,
        workspace_id=workspace_id,
        **conversation_data.model_dump(exclude_none=True, exclude={'rep_name'}),
    )
    db.add(conversation)
    db.flush()

    summary = MeetingSummary(
        conversation_id=conversation.id,
        lead_id=lead_id,
        workspace_id=workspace_id,
        **ai_result,
    )
    db.add(summary)
    db.flush()

    bundle = ConversationBundleResponse(conversation=conversation, summary=summary)
    db.commit()
    return bundle


def get_conversation_details(
    db: Session, lead_id: int, workspace_id: int
) -> ConversationBundleResponse | None:
    latest = db.execute(
        select(Conversation, MeetingSummary)
        .join(MeetingSummary, MeetingSummary.conversation_id == Conversation.id)
        .where(
            Conversation.lead_id == lead_id,
            Conversation.workspace_id == workspace_id,
            MeetingSummary.workspace_id == workspace_id,
        )
        .order_by(Conversation.created_at.desc(), Conversation.id.desc())
        .limit(1)
    ).first()

    if latest is None:
        return None

    conversation, summary = latest
    return ConversationBundleResponse(conversation=conversation, summary=summary)
