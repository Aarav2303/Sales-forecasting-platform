from datetime import date, datetime, timezone
from decimal import Decimal
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Path
from pydantic import BaseModel, ConfigDict, Field, StringConstraints
from sqlalchemy import Column, Date, ForeignKey, Integer, Numeric, String
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from database import Base, get_db
from routers.auth import WorkspacePrincipal, current_workspace, require_csrf

router = APIRouter(prefix="/pipeline")
Stage = Literal["Prospecting", "Qualified", "Proposal", "Negotiation", "Won", "Lost"]
Money = Annotated[Decimal, Field(ge=0, max_digits=14, decimal_places=2)]
Currency = Literal["USD", "EUR", "GBP", "INR", "CAD", "AUD"]


class Deal(Base):
    __tablename__ = "workspace_deals"
    id = Column(Integer, primary_key=True)
    workspace_id = Column(ForeignKey("workspaces.id"), nullable=False, index=True)
    company = Column(String(160), nullable=False)
    stage = Column(String(20), nullable=False)
    amount = Column(Numeric(14, 2), nullable=False)
    currency = Column(String(3), nullable=False)
    expected = Column(Date, nullable=False)
    actual = Column(Date)


class Target(Base):
    __tablename__ = "workspace_quarter_targets"
    workspace_id = Column(ForeignKey("workspaces.id"), primary_key=True)
    quarter = Column(String(7), primary_key=True)
    currency = Column(String(3), primary_key=True)
    amount = Column(Numeric(14, 2), nullable=False)


class StageChange(BaseModel):
    stage: Stage


class DealInput(StageChange):
    company: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
    amount: Money
    currency: Currency
    expected: date
    actual: date | None = None


class DealView(DealInput):
    model_config = ConfigDict(from_attributes=True)
    id: int
    actual: date | None


class TargetInput(BaseModel):
    currency: Currency
    amount: Money


@router.get("/")
def pipeline(db: Session = Depends(get_db), user: WorkspacePrincipal = Depends(current_workspace)):
    deals = db.query(Deal).filter_by(workspace_id=user.workspace_id).order_by(Deal.expected, Deal.id)
    targets = db.query(Target).filter_by(workspace_id=user.workspace_id)
    return {"deals": [DealView.model_validate(d) for d in deals],
            "targets": [{"quarter": t.quarter, "currency": t.currency, "amount": str(t.amount)} for t in targets]}


@router.post("/deals", response_model=DealView, status_code=201)
def create(payload: DealInput, db: Session = Depends(get_db), user: WorkspacePrincipal = Depends(require_csrf)):
    closed = payload.stage in ("Won", "Lost")
    today = datetime.now(timezone.utc).date()
    if payload.actual and (not closed or payload.actual > today):
        raise HTTPException(422, "Use a past or current actual close date for closed deals only.")
    deal = Deal(workspace_id=user.workspace_id, **payload.model_dump(exclude={"actual"}),
                actual=(payload.actual or today) if closed else None)
    db.add(deal)
    db.commit()
    return deal


@router.patch("/deals/{deal_id}", response_model=DealView)
def move(deal_id: int, payload: StageChange, db: Session = Depends(get_db), user: WorkspacePrincipal = Depends(require_csrf)):
    deal = db.query(Deal).filter_by(workspace_id=user.workspace_id, id=deal_id).with_for_update().first()
    if deal is None:
        raise HTTPException(404, "Deal not found")
    deal.stage = payload.stage
    deal.actual = (deal.actual or datetime.now(timezone.utc).date()) if payload.stage in ("Won", "Lost") else None
    db.commit()
    return deal


@router.put("/targets/{quarter}")
def save_target(quarter: Annotated[str, Path(pattern=r"^[0-9]{4}-Q[1-4]$")], payload: TargetInput,
                db: Session = Depends(get_db), user: WorkspacePrincipal = Depends(require_csrf)):
    insert = {"sqlite": sqlite_insert, "postgresql": pg_insert}[db.get_bind().dialect.name]
    stmt = insert(Target).values(workspace_id=user.workspace_id, quarter=quarter, **payload.model_dump())
    db.execute(stmt.on_conflict_do_update(index_elements=["workspace_id", "quarter", "currency"],
                                          set_={"amount": payload.amount}))
    db.commit()
    return {"saved": True}
