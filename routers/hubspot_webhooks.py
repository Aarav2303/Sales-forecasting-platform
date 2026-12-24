"""Verified, receipt-only HubSpot contact webhooks."""
import base64
import hashlib
import hmac
import json
import os
import re
import time
from typing import Annotated, Literal
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, ValidationError
from sqlalchemy.dialects.postgresql import insert as postgres_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from sqlalchemy.orm import Session

from database import get_db
from models import CRMWebhookEvent, CRMWebhookReceipt
from routers.auth import WorkspacePrincipal, current_workspace
from schema import CRMWebhookEventResponse

receiver = APIRouter(prefix="/crm", tags=["HubSpot webhooks"])
feed = APIRouter(prefix="/auth/crm", tags=["HubSpot webhooks"])

MAX_BODY = 2 * 1024 * 1024
MAX_SKEW_MS = 300_000


class ContactEvent(BaseModel):
    model_config = ConfigDict(strict=True)
    appId: int = Field(gt=0, le=2**63-1)
    portalId: int = Field(gt=0, le=2**63-1)
    subscriptionId: int = Field(gt=0, le=2**63-1)
    eventId: int = Field(ge=-(2**63), le=2**63-1)
    objectId: int = Field(gt=0, le=2**63-1)
    occurredAt: int = Field(gt=0, le=2**63-1)
    subscriptionType: Literal["contact.creation", "contact.propertyChange"]
    propertyName: str | None = Field(default=None, max_length=255)
    propertyValue: str | None = Field(default=None, max_length=65_536)


Batch = Annotated[list[ContactEvent], Field(min_length=1, max_length=100)]
batch_validator = TypeAdapter(Batch)


def _verify(request: Request, body: bytes, secret: str, version: str, url: str):
    if version == "v1":
        signature = request.headers.get("x-hubspot-signature", "")
        if (request.headers.get("x-hubspot-signature-version") != "v1"
                or not re.fullmatch(r"[0-9a-f]{64}", signature)):
            raise HTTPException(401, "Invalid webhook signature")
        expected = hashlib.sha256(secret.encode() + body).hexdigest()
    else:
        signature = request.headers.get("x-hubspot-signature-v3", "")
        stamp = request.headers.get("x-hubspot-request-timestamp", "")
        if (not re.fullmatch(r"[A-Za-z0-9+/]{43}=", signature)
                or not re.fullmatch(r"[0-9]{13}", stamp)
                or abs(time.time_ns() // 1_000_000 - int(stamp)) > MAX_SKEW_MS):
            raise HTTPException(401, "Invalid webhook signature")
        source = (request.method + url).encode() + body + stamp.encode()
        expected = base64.b64encode(hmac.digest(secret.encode(), source, "sha256")).decode()
    if not hmac.compare_digest(expected, signature):
        raise HTTPException(401, "Invalid webhook signature")


async def verified_batch(request: Request) -> list[ContactEvent]:
    secret = os.getenv("HUBSPOT_WEBHOOK_CLIENT_SECRET", "")
    version = os.getenv("HUBSPOT_WEBHOOK_SIGNATURE_VERSION", "")
    app = os.getenv("HUBSPOT_WEBHOOK_APP_ID", "")
    portal = os.getenv("HUBSPOT_WEBHOOK_PORTAL_ID", "")
    url = os.getenv("HUBSPOT_WEBHOOK_PUBLIC_URL", "")
    if (not secret or version not in {"v1", "v3"} or
            not re.fullmatch(r"[1-9][0-9]{0,18}", app) or
            not re.fullmatch(r"[1-9][0-9]{0,18}", portal)):
        raise HTTPException(503, "HubSpot webhook is not configured")
    if version == "v3":
        # Use the exact HTTPS subscription URL, not Host or proxy headers.
        # This endpoint requires a plain URL with no encoding or query string.
        try:
            parts = urlsplit(url)
        except ValueError:
            raise HTTPException(503, "HubSpot webhook URL is not configured") from None
        if (parts.scheme != "https" or not parts.hostname or parts.username is not None
                or not parts.path.endswith("/crm/webhook") or any(c in url for c in "%?#")):
            raise HTTPException(503, "HubSpot webhook URL is not configured")
    if request.url.query:
        raise HTTPException(400, "Webhook URL must not include a query")
    raw = bytearray()
    async for chunk in request.stream():
        if len(raw) + len(chunk) > MAX_BODY:
            raise HTTPException(413, "Webhook body exceeds size limit")
        raw.extend(chunk)
    body = bytes(raw)
    _verify(request, body, secret, version, url)
    try:
        events = batch_validator.validate_json(body)
    except ValidationError:
        # Do not reflect the raw event or customer property values in errors.
        raise HTTPException(422, "Expected a batch of supported HubSpot contact events") from None
    if any(event.appId != int(app) or event.portalId != int(portal) for event in events):
        raise HTTPException(403, "Unexpected HubSpot app or account")
    return events


@receiver.post("/webhook")
def receive(events: Annotated[list[ContactEvent], Depends(verified_batch)],
            db: Session = Depends(get_db)):
    insert = {"sqlite": sqlite_insert, "postgresql": postgres_insert}.get(
        db.get_bind().dialect.name
    )
    if insert is None:
        raise HTTPException(503, "Unsupported webhook database")
    recorded = 0
    # A key from stable event fields avoids relying on eventId alone. Retry
    # metadata is ignored. Sort keys to avoid reverse lock order across batches.
    unique = {
        hashlib.sha256(json.dumps(event.model_dump(), sort_keys=True, separators=(",", ":"))
                       .encode()).hexdigest(): event
        for event in events
    }
    for key, event in sorted(unique.items()):
        result = db.execute(insert(CRMWebhookReceipt).values(event_key=key)
                            .on_conflict_do_nothing(index_elements=["event_key"]))
        if result.rowcount != 1:
            continue
        db.add(CRMWebhookEvent(provider="hubspot", event_type=event.subscriptionType,
                               external_object_id=str(event.objectId), processed=False))
        recorded += 1
    db.commit()
    return {"received": len(events), "recorded": recorded, "duplicates": len(events) - recorded}


@feed.get("/webhook/events", response_model=list[CRMWebhookEventResponse])
def list_events(
    limit: Annotated[int, Query(ge=1, le=100)] = 20,
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(current_workspace),
):
    return (db.query(CRMWebhookEvent)
            .filter(CRMWebhookEvent.workspace_id == principal.workspace_id)
            .order_by(CRMWebhookEvent.received_at.desc(), CRMWebhookEvent.id.desc())
            .limit(limit).all())
