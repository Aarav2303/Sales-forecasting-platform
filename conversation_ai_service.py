
import os
from typing import Optional, List

from google import genai
from google.genai import types
from pydantic import BaseModel, Field

# Structure of each action item
class AIActionItem(BaseModel):
    task: str
    assignee: Optional[str] = None
    due_date: Optional[str] = None

# Structure of AI-generated meeting summary
class MeetingSummaryGeneration(BaseModel):
    summary: str
    key_discussion_points: List[str] = Field(default_factory=list)
    action_items: List[AIActionItem] = Field(default_factory=list)

# Fallback summary if Gemini is unavailable
def fallback_meeting_summary(transcript: str):

    sentences = [
        sentence.strip()
        for sentence in transcript.replace("\n", ".").split(".")
        if sentence.strip()
    ]

    summary = " ".join(sentences[:5])

    return {
        "summary": summary or "No meeting summary available.",
        "key_discussion_points": sentences[:5],
        "action_items": []
    }

# Generate meeting summary using Gemini AI
def generate_meeting_summary(
    meeting_title: str,
    transcript: str,
    participants: Optional[List[str]] = None
):

    api_key = os.getenv("GEMINI_API_KEY")

    if not api_key:
        return fallback_meeting_summary(transcript)

    model_name = os.getenv(
        "GEMINI_MODEL",
        "gemini-2.5-flash"
    )

    prompt = f"""
    You are an intelligent meeting assistant.

    Analyze the following meeting information.

    Meeting Title: {meeting_title}

    Participants: {participants or []}

    Meeting Transcript:
    {transcript}

    Generate:

    1. A clear and concise meeting summary.
    2. Important key discussion points.
    3. Action items decided during the meeting.
    4. Assignee for each action item, if mentioned.
    5. Due date for each action item, if mentioned.

    Do not invent assignees or due dates.
    If they are not mentioned, return null.
    """

    try:

        client = genai.Client(api_key=api_key)

        response = client.models.generate_content(
            model=model_name,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=MeetingSummaryGeneration,
            ),
        )

        parsed = MeetingSummaryGeneration.model_validate_json(
            response.text
        )

        return parsed.model_dump()

    except Exception as exc:

        print(
            f"Gemini summary generation failed: {exc}"
        )

        return fallback_meeting_summary(transcript)