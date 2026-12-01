
from sqlalchemy.orm import Session

import conversation_models
import conversation_schemas

from services.conversation_ai_service import generate_meeting_summary

def create_conversation_summary(
    db: Session,
    lead_id: int,
    conversation_data: conversation_schemas.ConversationCreate
):

    conversation = conversation_models.Conversation(
        lead_id=lead_id,
        meeting_title=conversation_data.meeting_title,
        transcript=conversation_data.transcript,
        participants=conversation_data.participants,
        meeting_date=conversation_data.meeting_date
    )

    db.add(conversation)
    db.commit()
    db.refresh(conversation)

    # Generate meeting summary using Gemini
    ai_result = generate_meeting_summary(
        meeting_title=conversation.meeting_title,
        transcript=conversation.transcript,
        participants=conversation.participants
    )

    # Save generated summary
    summary = conversation_models.MeetingSummary(
        conversation_id=conversation.id,
        lead_id=lead_id,
        summary=ai_result["summary"],
        key_discussion_points=ai_result["key_discussion_points"],
        action_items=ai_result["action_items"]
    )

    db.add(summary)
    db.commit()
    db.refresh(summary)

    return conversation_schemas.ConversationBundleResponse(
        conversation=conversation,
        summary=summary
    )

def get_conversation_details(db: Session, lead_id: int):
    conversation = (
        db.query(conversation_models.Conversation)
        .filter(conversation_models.Conversation.lead_id == lead_id)
        .order_by(conversation_models.Conversation.created_at.desc())
        .first()
    )

    if not conversation:
        return None

    summary = (
        db.query(conversation_models.MeetingSummary)
        .filter(
            conversation_models.MeetingSummary.conversation_id
            == conversation.id
        )
        .first()
    )

    if not summary:
        return None

    return conversation_schemas.ConversationBundleResponse(
        conversation=conversation,
        summary=summary
    )