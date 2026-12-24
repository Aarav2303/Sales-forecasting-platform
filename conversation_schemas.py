from datetime import datetime
from typing import Annotated, List, Optional

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, computed_field


class ConversationCreate(BaseModel):
    meeting_title: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)
    ]
    transcript: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1)
    ]
    participants: List[str] = Field(default_factory=list)
    meeting_date: Optional[datetime] = None
    rep_name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)] | None = None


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

    def _section(self, label: str) -> str | None:
        prefix = label + ": "
        return next((point[len(prefix):] for point in self.key_discussion_points if point.startswith(prefix)), None)

    @computed_field
    @property
    def customer_needs(self) -> str | None:
        return self._section("Customer needs")

    @computed_field
    @property
    def concerns(self) -> str | None:
        return self._section("Concerns and open questions")

    @computed_field
    @property
    def timeline_budget(self) -> str | None:
        return self._section("Timeline and budget")

    @computed_field
    @property
    def next_step(self) -> str | None:
        return self._section("Next step")

    @computed_field
    @property
    def source(self) -> str:
        if self.summary.startswith("Gemini-generated summary: "):
            return "gemini"
        if self.summary.startswith("Local extractive fallback: "):
            return "local_fallback"
        return "legacy"

    @computed_field
    @property
    def outcome(self) -> str | None:
        if self.customer_needs is None:
            return None
        return self.summary.split(": ", 1)[-1]



class ConversationBundleResponse(BaseModel):
    conversation: ConversationResponse
    summary: MeetingSummaryResponse
