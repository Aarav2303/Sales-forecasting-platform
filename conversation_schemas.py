from datetime import datetime
from typing import Annotated, List, Optional

from pydantic import BaseModel, ConfigDict, Field, StringConstraints


class ConversationCreate(BaseModel):
    meeting_title: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)
    ]
    transcript: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1)
    ]
    participants: List[str] = Field(default_factory=list)
    meeting_date: Optional[datetime] = None


class ConversationResponse(BaseModel):
    id: int
    lead_id: int
    meeting_title: str
    transcript: str
    participants: List[str]
    meeting_date: datetime
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ActionItem(BaseModel):
    task: str
    assignee: Optional[str] = None
    due_date: Optional[str] = None


class MeetingSummaryResponse(BaseModel):
    id: int
    conversation_id: int
    lead_id: int
    summary: str
    key_discussion_points: List[str]
    action_items: List[ActionItem]
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class ConversationBundleResponse(BaseModel):
    conversation: ConversationResponse
    summary: MeetingSummaryResponse
