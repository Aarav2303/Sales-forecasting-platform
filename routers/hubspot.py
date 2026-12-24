import os
from ipaddress import ip_address

import httpx
from fastapi import APIRouter, Body, Depends, HTTPException, Request
from pydantic import BaseModel, EmailStr, Field, TypeAdapter, ValidationError
from sqlalchemy import func, select, text
from sqlalchemy.orm import Session

from database import get_db
from crm_display import utc_iso
from local_preview import local_preview_enabled, preview_live_integrations_enabled
from models import HubSpotImportRun, Lead, Workspace
from routers.workspace import get_workspace_lead_or_404
from routers.auth import WorkspacePrincipal, current_workspace, require_csrf

CONTACTS_URL = "https://api.hubapi.com/crm/v3/objects/contacts"
PROPERTIES = "email,firstname,lastname,company,website,phone,industry"
BATCH_SIZE = 25
EMAIL = TypeAdapter(EmailStr)
SAMPLE_CONTACTS = [
    {"email": "alex@orbit.example.com", "firstname": "Alex", "lastname": "Shah", "company": "Orbit Labs"},
    {"email": "sam@cedar.example.com", "firstname": "Sam", "lastname": "Rao", "company": "Cedar Systems"},
]


def require_local_demo(request: Request):
    try:
        is_local = request.client and ip_address(request.client.host).is_loopback
    except ValueError:
        is_local = False
    if not is_local:
        raise HTTPException(status_code=403, detail="HubSpot import is available on the local demo server.")


def require_workspace_hubspot(
    principal: WorkspacePrincipal = Depends(current_workspace),
    db: Session = Depends(get_db),
):
    """Allow the explicitly assigned local demo owner only; never share a global token."""
    configured = os.getenv("HUBSPOT_DEMO_WORKSPACE_ID", "").strip()
    email = os.getenv("SALESGENIE_PREVIEW_EMAIL", "").strip().lower()
    workspace = db.get(Workspace, principal.workspace_id)
    if not (
        local_preview_enabled() and configured == str(principal.workspace_id)
        and email and principal.provider == "demo"
        and (principal.email or "").lower() == email
        and workspace and workspace.owner_account_id == principal.account_id
    ):
        raise HTTPException(503, "HubSpot is not configured for this workspace.")
    return principal


router = APIRouter(
    prefix="/crm",
    tags=["HubSpot Import"],
    dependencies=[Depends(require_local_demo), Depends(require_workspace_hubspot)],
)


def read_contacts(limit: int = BATCH_SIZE):
    if local_preview_enabled() and not preview_live_integrations_enabled():
        return "sandbox", SAMPLE_CONTACTS[:limit]
    token = os.getenv("HUBSPOT_ACCESS_TOKEN", "").strip()
    if not token:
        if preview_live_integrations_enabled():
            raise HTTPException(503, "HubSpot access token is not configured.")
        return "sandbox", SAMPLE_CONTACTS[:limit]

    try:
        response = httpx.get(
            CONTACTS_URL,
            headers={"Authorization": f"Bearer {token}"},
            params={"limit": limit, "properties": PROPERTIES},
            timeout=10,
        )
        response.raise_for_status()
        return "live", [record["properties"] for record in response.json()["results"]]
    except httpx.HTTPStatusError as exc:
        raise HTTPException(
            status_code=502, detail=f"HubSpot returned HTTP {exc.response.status_code}."
        ) from exc
    except (httpx.RequestError, ValueError, KeyError, TypeError) as exc:
        raise HTTPException(status_code=502, detail="Could not read contacts from HubSpot.") from exc


def mapped_batch():
    mode, contacts = read_contacts()
    mapped = {}
    for contact in contacts:
        try:
            email = EMAIL.validate_python(contact.get("email")).lower()
        except ValidationError:
            continue
        if len(email) > 255 or email in mapped:
            continue
        name = " ".join(
            value.strip()
            for value in (contact.get("firstname"), contact.get("lastname"))
            if value and value.strip()
        )
        company = (contact.get("company") or "").strip()
        mapped[email] = {
            "email": email,
            "company_name": (company or email)[:255],
            "contact_person": name[:255] or None,
            "industry": (contact.get("industry") or "").strip()[:255] or None,
            "website": (contact.get("website") or "").strip()[:255] or None,
            "phone": (contact.get("phone") or "").strip()[:50] or None,
        }
    return mode, mapped, len(contacts) - len(mapped)


def run_summary(run: HubSpotImportRun):
    return {
        "id": run.id,
        "mode": run.mode,
        "created": run.created_count,
        "updated": run.updated_count,
        "skipped": run.skipped_count,
        "synced_at": utc_iso(run.synced_at),
    }


@router.get("/connection")
def connection():
    mode, _ = read_contacts(limit=1)
    return {"mode": mode, "can_write": mode == "live" and hubspot_writes_enabled()}


@router.get("/contacts/preview")
def preview():
    mode, mapped, skipped = mapped_batch()
    return {"mode": mode, "contacts": list(mapped.values()), "skipped": skipped}


@router.post("/sync/contacts")
def sync_contacts(
    _payload: dict = Body(), db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(require_csrf),
):
    mode, mapped, skipped = mapped_batch()
    # The existing Lead table allows duplicate emails. Serialize import writes
    # while choosing the oldest matching lead deterministically.
    dialect = db.get_bind().dialect.name
    if dialect == "postgresql":
        db.execute(text("LOCK TABLE leads IN SHARE ROW EXCLUSIVE MODE"))
    elif dialect == "sqlite":
        db.execute(text("BEGIN IMMEDIATE"))
    existing = {}
    if mapped:
        matches = db.scalars(
            select(Lead)
            .where(Lead.workspace_id == principal.workspace_id, func.lower(func.trim(Lead.email)).in_(list(mapped)))
            .order_by(Lead.id)
        )
        for lead in matches:
            existing.setdefault(lead.email.strip().lower(), lead)

    created = updated = 0
    for email, fields in mapped.items():
        lead = existing.get(email)
        if lead is None:
            db.add(Lead(**fields, workspace_id=principal.workspace_id, crm_source='hubspot' if mode == 'live' else 'sandbox'))
            created += 1
            continue

        changed = False
        for field in ("contact_person", "industry", "website", "phone", "company_name"):
            value = fields[field]
            if field == "company_name" and value == email:
                continue
            if value and getattr(lead, field) != value:
                setattr(lead, field, value)
                changed = True
        updated += int(changed)
        skipped += int(not changed)

    run = HubSpotImportRun(
        mode=mode, created_count=created, updated_count=updated, skipped_count=skipped,
        workspace_id=principal.workspace_id
    )
    db.add(run)
    db.flush()
    result = run_summary(run)
    db.commit()
    return result


@router.get("/logs")
def logs(
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(current_workspace),
):
    runs = db.scalars(select(HubSpotImportRun).where(
        HubSpotImportRun.workspace_id == principal.workspace_id
    ).order_by(HubSpotImportRun.id.desc()).limit(20))
    return [run_summary(run) for run in runs]


class HubSpotContactInput(BaseModel):
    email: EmailStr
    firstname: str = Field(default="", max_length=100)
    lastname: str = Field(default="", max_length=100)
    company: str = Field(default="", max_length=255)


def hubspot_writes_enabled() -> bool:
    if local_preview_enabled() and not preview_live_integrations_enabled():
        return False
    return os.getenv("HUBSPOT_CONTACT_WRITES_ENABLED", "").strip().lower() in {"1", "true"}


write_router = APIRouter(
    prefix="/auth/hubspot",
    tags=["HubSpot Contact Creation"],
    dependencies=[Depends(require_local_demo), Depends(require_workspace_hubspot), Depends(require_csrf)],
)


@write_router.post("/contacts", status_code=201)
def create_hubspot_contact(payload: HubSpotContactInput, request: Request):
    if request.headers.get("x-sales-workspace-action") != "create-hubspot-contact":
        raise HTTPException(403, "Unrecognized contact action.")
    token = os.getenv("HUBSPOT_ACCESS_TOKEN", "").strip()
    if not token or not hubspot_writes_enabled():
        raise HTTPException(409, "HubSpot contact creation is not enabled for this demo.")
    properties = {"email": str(payload.email).strip().lower()}
    if len(properties["email"]) > 255:
        raise HTTPException(422, "Email must be 255 characters or fewer.")
    for field in ("firstname", "lastname", "company"):
        value = getattr(payload, field).strip()
        if value:
            properties[field] = value
    try:
        response = httpx.post(
            CONTACTS_URL,
            headers={"Authorization": f"Bearer {token}"},
            json={"properties": properties},
            timeout=10,
        )
        response.raise_for_status()
        contact_id = response.json()["id"]
    except httpx.HTTPStatusError as exc:
        if exc.response.status_code == 409:
            raise HTTPException(409, "A contact already exists for this email in HubSpot.") from exc
        if exc.response.status_code in (401, 403):
            raise HTTPException(403, "HubSpot did not authorize contact creation. Check the token and contact write scope.") from exc
        raise HTTPException(502, "HubSpot could not create the contact.") from exc
    except (httpx.RequestError, ValueError, TypeError, KeyError) as exc:
        raise HTTPException(502, "HubSpot did not confirm creation. Check HubSpot before retrying.") from exc
    return {"id": str(contact_id), "destination": "hubspot"}


@router.get("/contact-capability")
def contact_capability():
    return {"can_write": bool(os.getenv("HUBSPOT_ACCESS_TOKEN", "").strip()) and hubspot_writes_enabled()}


@write_router.post("/leads/{lead_id}/contact", status_code=201)
def create_contact_from_lead(
    lead_id: int, request: Request,
    db: Session = Depends(get_db),
    principal: WorkspacePrincipal = Depends(require_csrf),
):
    lead = get_workspace_lead_or_404(db, principal.workspace_id, lead_id)
    names = (lead.contact_person or "").strip().split(maxsplit=1)
    try:
        payload = HubSpotContactInput(
            email=lead.email, firstname=names[0][:100] if names else "",
            lastname=names[1][:100] if len(names) > 1 else "",
            company=lead.company_name[:255],
        )
    except ValidationError:
        raise HTTPException(422, "This lead does not have a usable contact email.") from None
    # Create only: an existing email returns conflict, never overwrites a remote customer.
    return create_hubspot_contact(payload, request)
