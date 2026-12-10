from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from database import get_db
from followup_service import get_follow_up_recommendations

router = APIRouter(prefix="/followups", tags=["Follow-ups"])


@router.get("/recommendations")
def list_follow_up_recommendations(
    category: str | None = Query(
        default=None,
        description="Optional filter: 'overdue_action_item' or 'missing_outreach'",
    ),
    db: Session = Depends(get_db),
):
    data = get_follow_up_recommendations(db)
    if category:
        filtered = [
            item for item in data["recommendations"] if item["category"] == category
        ]
        data["recommendations"] = filtered
        data["total_count"] = len(filtered)
    return data