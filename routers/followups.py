from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from database import get_db
from followup_service import get_follow_up_recommendations
from routers.auth import WorkspacePrincipal, current_workspace

router = APIRouter(prefix="/followups", tags=["Follow-ups"])


@router.get("/recommendations")
def list_follow_up_recommendations(
    category: str | None = Query(
        default=None,
        description="Optional filter: 'overdue_action_item' or 'missing_outreach'",
    ),
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(current_workspace),
):
    data = get_follow_up_recommendations(db, principal.workspace_id)
    if category:
        filtered = [
            item for item in data["recommendations"] if item["category"] == category
        ]
        data["recommendations"] = filtered
        data["total_count"] = len(filtered)
    return data
