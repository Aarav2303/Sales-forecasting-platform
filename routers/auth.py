"""Cookie-session authentication and optional Google OpenID Connect sign-in.

Authorization is workspace based: an authenticated account only receives a
workspace it is a member of.  Legacy rows deliberately have no workspace and
are therefore not reachable through this module.
"""

import os
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from typing import Annotated
from urllib.parse import urlparse

import jwt
from fastapi import APIRouter, Cookie, Depends, Header, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, EmailStr, Field, TypeAdapter, ValidationError
from pwdlib import PasswordHash
from pwdlib.exceptions import UnknownHashError
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

import models
from database import get_db
from local_preview import LOCAL_PREVIEW_DEFAULT_EMAIL, local_preview_enabled, preview_live_integrations_enabled

try:  # Keep demo-only local development usable until new dependencies are installed.
    from authlib.integrations.base_client.errors import OAuthError
    from authlib.integrations.starlette_client import OAuth
except ImportError:  # pragma: no cover - exercised only before requirements are installed
    OAuth = None
    OAuthError = Exception


router = APIRouter(prefix="/auth", tags=["Authentication"])
password_hash = PasswordHash.recommended()
SESSION_COOKIE = "sales_session"
CSRF_COOKIE = "sales_csrf"
SESSION_SECONDS = 1800
ISSUER = "sales-forecasting"
AUDIENCE = "sales-forecasting-web"
ALGORITHM = "HS256"
GOOGLE_ISSUERS = {"https://accounts.google.com", "accounts.google.com"}
EMAIL = TypeAdapter(EmailStr)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


class GoogleCredentialRequest(BaseModel):
    credential: str = Field(min_length=1)


class AccountResponse(BaseModel):
    email: EmailStr | None = None
    provider: str
    workspace_id: int


@dataclass(frozen=True)
class WorkspacePrincipal:
    account_id: int
    workspace_id: int
    email: str | None
    provider: str
    csrf_token: str


@dataclass(frozen=True)
class GoogleOidcSettings:
    client_id: str
    client_secret: str
    redirect_uri: str
    session_secret: str
    allowed_subjects: frozenset[str]
    invited_emails: frozenset[str]
    external_signup_enabled: bool


@dataclass(frozen=True)
class GoogleIdentity:
    provider_subject: str
    verified_email: str | None
    email_is_google_authoritative: bool


def is_production() -> bool:
    return os.getenv("APP_ENV", "development").strip().lower() in {"prod", "production"}


def _secure_cookies(request: Request) -> bool:
    if is_production():
        return True
    override = os.getenv("SESSION_COOKIE_SECURE", "").strip().lower()
    if override in {"1", "true", "yes"}:
        return True
    if override in {"0", "false", "no"}:
        return False
    return request.url.scheme == "https"


def frontend_origin() -> str:
    origin = os.getenv("FRONTEND_ORIGIN", "http://127.0.0.1:5179").strip().rstrip("/")
    parsed = urlparse(origin)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc or parsed.path or parsed.query or parsed.fragment:
        raise HTTPException(503, "FRONTEND_ORIGIN must be an exact HTTP(S) origin.")
    if is_production() and parsed.scheme != "https":
        raise HTTPException(503, "FRONTEND_ORIGIN must use HTTPS in production.")
    return origin


def _configured_invited_emails() -> frozenset[str]:
    """Normalize only syntactically valid, explicit local invitation entries."""
    invited = set()
    for raw_email in os.getenv("GOOGLE_INVITED_EMAILS", "").split(","):
        if not raw_email.strip():
            continue
        try:
            email = str(EMAIL.validate_python(raw_email.strip())).casefold()
        except ValidationError:
            continue
        if len(email) <= 255:
            invited.add(email)
    return frozenset(invited)


def _google_settings() -> GoogleOidcSettings | None:
    client_id = os.getenv("GOOGLE_OAUTH_CLIENT_ID", "").strip()
    client_secret = os.getenv("GOOGLE_OAUTH_CLIENT_SECRET", "").strip()
    redirect_uri = os.getenv("GOOGLE_OAUTH_REDIRECT_URI", "").strip()
    session_secret = os.getenv("GOOGLE_OIDC_SESSION_SECRET", "").strip()
    subjects = frozenset(value.strip() for value in os.getenv("GOOGLE_ALLOWED_SUBJECTS", "").split(",") if value.strip())
    invited_emails = _configured_invited_emails()
    signup_enabled = os.getenv("GOOGLE_EXTERNAL_SIGNUP_ENABLED", "0").strip().lower() in {"1", "true", "yes"}
    if not all((client_id, client_secret, redirect_uri, session_secret)):
        return None
    parsed = urlparse(redirect_uri)
    if parsed.scheme not in {"http", "https"} or not parsed.netloc or parsed.query or parsed.fragment:
        return None
    if is_production() and parsed.scheme != "https":
        return None
    return GoogleOidcSettings(
        client_id=client_id,
        client_secret=client_secret,
        redirect_uri=redirect_uri,
        session_secret=session_secret,
        allowed_subjects=subjects,
        invited_emails=invited_emails,
        external_signup_enabled=signup_enabled,
    )


def google_oidc_enabled() -> bool:
    """Whether all server configuration needed to begin OIDC is present."""
    settings = _google_settings()
    return settings is not None and (
        bool(settings.allowed_subjects)
        or bool(settings.invited_emails)
        or settings.external_signup_enabled
    )


def google_oidc_session_secret() -> str:
    settings = _google_settings()
    if settings is None:
        raise RuntimeError("Google OIDC session secret is not configured.")
    return settings.session_secret


def _signing_key() -> str:
    if local_preview_enabled():
        if preview_live_integrations_enabled():
            key = os.getenv("SALESGENIE_PREVIEW_SESSION_SECRET", "")
            if len(key) < 32:
                raise HTTPException(503, "Live local preview signing is not configured.")
            return key
        password = os.getenv("SALESGENIE_PREVIEW_PASSWORD", "")
        if not password:
            raise HTTPException(503, "Set SALESGENIE_PREVIEW_PASSWORD before starting the local preview.")
        return sha256(f"salesgenie-local-preview:{password}".encode()).hexdigest()
    signing_key = os.getenv("JWT_SECRET_KEY", "")
    if len(signing_key.encode()) < 32:
        raise HTTPException(503, "Session signing is not configured.")
    return signing_key


def demo_credentials() -> tuple[str, str]:
    if is_production():
        raise HTTPException(404, "Not found.")
    if local_preview_enabled():
        email = os.getenv("SALESGENIE_PREVIEW_EMAIL", LOCAL_PREVIEW_DEFAULT_EMAIL).strip().lower()
        if preview_live_integrations_enabled():
            hashed = os.getenv("SALESGENIE_PREVIEW_PASSWORD_HASH", "")
            if not email or not hashed:
                raise HTTPException(503, "Live local preview login is not configured.")
            return email, hashed
        password = os.getenv("SALESGENIE_PREVIEW_PASSWORD", "")
        if not email or not password:
            raise HTTPException(503, "Set SALESGENIE_PREVIEW_PASSWORD before starting the local preview.")
        return email, password_hash.hash(password)
    if os.getenv("DEMO_LOGIN_ENABLED", "1").strip().lower() not in {"1", "true", "yes"}:
        raise HTTPException(404, "Not found.")
    email = os.getenv("DEMO_LOGIN_EMAIL", "").strip().lower()
    hashed_password = os.getenv("DEMO_LOGIN_PASSWORD_HASH", "")
    if not email or not hashed_password:
        raise HTTPException(503, "Demo login is not configured.")
    return email, hashed_password


def _get_or_create_workspace_account(
    db: Session, *, provider: str, provider_subject: str, email: str | None
) -> tuple[models.Account, models.Workspace]:
    """Provision an account and one empty workspace; never link by email."""
    account = (
        db.query(models.Account)
        .filter(
            models.Account.provider == provider,
            models.Account.provider_subject == provider_subject,
        )
        .first()
    )
    if account is None:
        account = models.Account(provider=provider, provider_subject=provider_subject, email=email)
        db.add(account)
        db.flush()
        workspace = models.Workspace(
            name="My SalesGenie workspace",
            owner_account_id=account.id,
        )
        db.add(workspace)
        db.flush()
        db.add(models.WorkspaceMembership(workspace_id=workspace.id, account_id=account.id))
        db.commit()
        return account, workspace

    if email and account.email != email:
        account.email = email
        db.commit()

    membership = (
        db.query(models.WorkspaceMembership)
        .filter(models.WorkspaceMembership.account_id == account.id)
        .order_by(models.WorkspaceMembership.workspace_id.asc())
        .first()
    )
    if membership:
        workspace = db.get(models.Workspace, membership.workspace_id)
        if workspace:
            return account, workspace

    # Recover only an incomplete account provision by creating an empty workspace.
    workspace = models.Workspace(name="My SalesGenie workspace", owner_account_id=account.id)
    db.add(workspace)
    db.flush()
    db.add(models.WorkspaceMembership(workspace_id=workspace.id, account_id=account.id))
    db.commit()
    return account, workspace


def _workspace_for_account(db: Session, account: models.Account) -> models.Workspace:
    membership = (
        db.query(models.WorkspaceMembership)
        .filter(models.WorkspaceMembership.account_id == account.id)
        .order_by(models.WorkspaceMembership.workspace_id.asc())
        .first()
    )
    workspace = db.get(models.Workspace, membership.workspace_id) if membership else None
    if workspace is None:
        raise HTTPException(503, "This Google account has no active workspace.")
    return workspace


def _provision_google_workspace(
    db: Session, identity: GoogleIdentity, settings: GoogleOidcSettings
) -> tuple[models.Account, models.Workspace, str]:
    """Enroll an explicitly authorized identity or return its existing workspace.

    Google subjects are the identity key. An email invitation is an enrollment
    grant only; its database binding prevents the same invitation from being
    redeemed by a second subject even under concurrent first-login attempts.
    """
    account = (
        db.query(models.Account)
        .filter(
            models.Account.provider == "google",
            models.Account.provider_subject == identity.provider_subject,
        )
        .first()
    )
    if account is not None:
        if identity.verified_email and account.email != identity.verified_email:
            account.email = identity.verified_email
            db.commit()
        return account, _workspace_for_account(db, account), "repeat"

    invitation_binding = None
    if identity.verified_email:
        invitation_binding = (
            db.query(models.GoogleEmailInvitationBinding)
            .filter(models.GoogleEmailInvitationBinding.email == identity.verified_email)
            .with_for_update()
            .first()
        )
        if (
            invitation_binding is not None
            and invitation_binding.provider_subject != identity.provider_subject
        ):
            raise HTTPException(403, "This invitation has already been redeemed.")

    subject_authorized = identity.provider_subject in settings.allowed_subjects
    email_invited = (
        identity.verified_email is not None
        and identity.email_is_google_authoritative
        and identity.verified_email in settings.invited_emails
    )
    if not (subject_authorized or email_invited or settings.external_signup_enabled):
        raise HTTPException(403, "This Google account is not authorized for SalesGenie.")

    try:
        if email_invited and invitation_binding is None:
            db.add(
                models.GoogleEmailInvitationBinding(
                    email=identity.verified_email,
                    provider_subject=identity.provider_subject,
                )
            )
            # The unique email constraint is the concurrency guard for two
            # browser sessions attempting to redeem one invite at once.
            db.flush()

        account = models.Account(
            provider="google",
            provider_subject=identity.provider_subject,
            email=identity.verified_email,
        )
        db.add(account)
        db.flush()
        workspace = models.Workspace(
            name="My SalesGenie workspace",
            owner_account_id=account.id,
        )
        db.add(workspace)
        db.flush()
        db.add(models.WorkspaceMembership(workspace_id=workspace.id, account_id=account.id))
        db.commit()
        return account, workspace, "enrolled"
    except IntegrityError:
        db.rollback()
        binding = (
            db.query(models.GoogleEmailInvitationBinding)
            .filter(models.GoogleEmailInvitationBinding.email == identity.verified_email)
            .first()
            if identity.verified_email
            else None
        )
        if binding is not None and binding.provider_subject != identity.provider_subject:
            raise HTTPException(403, "This invitation has already been redeemed.") from None
        account = (
            db.query(models.Account)
            .filter(
                models.Account.provider == "google",
                models.Account.provider_subject == identity.provider_subject,
            )
            .first()
        )
        if account is not None:
            return account, _workspace_for_account(db, account), "repeat"
        raise HTTPException(409, "Google enrollment could not be completed. Please try again.") from None


def _issue_session(response: Response, request: Request, account: models.Account, workspace: models.Workspace) -> WorkspacePrincipal:
    now = datetime.now(timezone.utc)
    csrf_token = secrets.token_urlsafe(32)
    token = jwt.encode(
        {
            "sub": f"account:{account.id}",
            "account_id": account.id,
            "workspace_id": workspace.id,
            "provider": account.provider,
            "email": account.email,
            "csrf": csrf_token,
            "iss": ISSUER,
            "aud": AUDIENCE,
            "iat": now,
            "exp": now + timedelta(seconds=SESSION_SECONDS),
        },
        _signing_key(),
        algorithm=ALGORITHM,
    )
    secure = _secure_cookies(request)
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_SECONDS,
        path="/",
        httponly=True,
        secure=secure,
        samesite="strict",
    )
    response.set_cookie(
        CSRF_COOKIE,
        csrf_token,
        max_age=SESSION_SECONDS,
        path="/",
        httponly=False,
        secure=secure,
        samesite="strict",
    )
    response.headers["Cache-Control"] = "no-store"
    return WorkspacePrincipal(account.id, workspace.id, account.email, account.provider, csrf_token)


def current_workspace(
    db: Session = Depends(get_db),
    session: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None,
) -> WorkspacePrincipal:
    if not session:
        raise HTTPException(401, "Please log in.")
    try:
        claims = jwt.decode(
            session,
            _signing_key(),
            algorithms=[ALGORITHM],
            issuer=ISSUER,
            audience=AUDIENCE,
            options={"require": ["sub", "account_id", "workspace_id", "provider", "csrf", "iss", "aud", "iat", "exp"]},
        )
        account_id = int(claims["account_id"])
        workspace_id = int(claims["workspace_id"])
    except (jwt.InvalidTokenError, KeyError, TypeError, ValueError):
        raise HTTPException(401, "Your session is invalid or has expired.") from None
    if claims.get("sub") != f"account:{account_id}":
        raise HTTPException(401, "Your session is invalid or has expired.")

    account = db.get(models.Account, account_id)
    membership = (
        db.query(models.WorkspaceMembership)
        .filter(
            models.WorkspaceMembership.account_id == account_id,
            models.WorkspaceMembership.workspace_id == workspace_id,
        )
        .first()
    )
    if account is None or membership is None or db.get(models.Workspace, workspace_id) is None:
        raise HTTPException(401, "Your workspace session is no longer active.")
    return WorkspacePrincipal(
        account_id=account.id,
        workspace_id=workspace_id,
        email=account.email,
        provider=account.provider,
        csrf_token=str(claims["csrf"]),
    )


def current_account(principal: WorkspacePrincipal = Depends(current_workspace)) -> WorkspacePrincipal:
    """Compatibility dependency for authenticated routes; always workspace scoped."""
    return principal


def require_csrf(
    principal: WorkspacePrincipal = Depends(current_workspace),
    csrf_header: Annotated[str | None, Header(alias="X-CSRF-Token")] = None,
    csrf_cookie: Annotated[str | None, Cookie(alias=CSRF_COOKIE)] = None,
) -> WorkspacePrincipal:
    if not csrf_header or not csrf_cookie:
        raise HTTPException(403, "CSRF token is required.")
    if not secrets.compare_digest(csrf_header, csrf_cookie) or not secrets.compare_digest(csrf_header, principal.csrf_token):
        raise HTTPException(403, "CSRF token is invalid.")
    return principal


def _google_client():
    settings = _google_settings()
    if settings is None:
        raise HTTPException(404, "Google sign-in is not configured.")
    if OAuth is None:
        raise HTTPException(503, "Google sign-in dependency is not installed.")
    # Register once per process. Authlib stores state, nonce, and PKCE verifier in
    # SessionMiddleware while it executes the authorization-code exchange.
    global _oauth
    if _oauth is None:
        _oauth = OAuth()
        _oauth.register(
            name="google",
            server_metadata_url="https://accounts.google.com/.well-known/openid-configuration",
            client_id=settings.client_id,
            client_secret=settings.client_secret,
            client_kwargs={"scope": "openid email", "code_challenge_method": "S256"},
        )
    return _oauth.create_client("google")


_oauth = None


def _validated_google_claims(claims: dict, settings: GoogleOidcSettings) -> GoogleIdentity:
    issuer = claims.get("iss")
    audience = claims.get("aud")
    audiences = set(audience) if isinstance(audience, list) else {audience}
    expires_at = claims.get("exp")
    subject = claims.get("sub")
    if issuer not in GOOGLE_ISSUERS or settings.client_id not in audiences:
        raise HTTPException(401, "Google identity validation failed.")
    if not isinstance(expires_at, (int, float)) or expires_at <= datetime.now(timezone.utc).timestamp():
        raise HTTPException(401, "Google identity validation failed.")
    if not isinstance(subject, str) or not subject or len(subject) > 255:
        raise HTTPException(401, "Google identity validation failed.")
    verified_email = None
    if claims.get("email_verified") is True and isinstance(claims.get("email"), str):
        try:
            verified_email = str(EMAIL.validate_python(claims["email"])).casefold()
        except ValidationError:
            verified_email = None
    hosted_domain = claims.get("hd")
    email_is_google_authoritative = bool(
        verified_email
        and (
            verified_email.endswith("@gmail.com")
            or (isinstance(hosted_domain, str) and bool(hosted_domain.strip()))
        )
    )
    return GoogleIdentity(
        provider_subject=subject,
        verified_email=verified_email,
        email_is_google_authoritative=email_is_google_authoritative,
    )


@router.get("/google/config")
def google_config() -> dict[str, bool]:
    """Expose only whether the optional button should be displayed."""
    return {"enabled": google_oidc_enabled() and OAuth is not None}


@router.get("/google/login")
async def google_login(request: Request):
    settings = _google_settings()
    if settings is None or not google_oidc_enabled():
        raise HTTPException(404, "Google sign-in is not configured.")
    client = _google_client()
    nonce = secrets.token_urlsafe(32)
    return await client.authorize_redirect(request, settings.redirect_uri, nonce=nonce)


@router.get("/google/callback")
async def google_callback(request: Request, db: Session = Depends(get_db)):
    settings = _google_settings()
    if settings is None or not google_oidc_enabled():
        raise HTTPException(404, "Google sign-in is not configured.")
    try:
        token = await _google_client().authorize_access_token(request)
        claims = token.get("userinfo") or await _google_client().parse_id_token(request, token)
    except OAuthError:
        raise HTTPException(401, "Google sign-in could not be verified.") from None
    if not isinstance(claims, dict):
        raise HTTPException(401, "Google identity validation failed.")
    identity = _validated_google_claims(claims, settings)
    account, workspace, enrollment = _provision_google_workspace(db, identity, settings)
    response = RedirectResponse(url=f"{frontend_origin()}/Dashboard/", status_code=303)
    _issue_session(response, request, account, workspace)
    response.headers["X-SalesGenie-Enrollment"] = enrollment
    return response


@router.post("/login", response_model=AccountResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    email, hashed_password = demo_credentials()
    try:
        valid_password = password_hash.verify(payload.password, hashed_password)
    except (UnknownHashError, ValueError):
        raise HTTPException(503, "Demo login is not configured.") from None
    if not valid_password or payload.email.lower() != email:
        raise HTTPException(401, "Invalid email or password.")
    account, workspace = _get_or_create_workspace_account(
        db,
        provider="demo",
        provider_subject=email,
        email=email,
    )
    principal = _issue_session(response, request, account, workspace)
    return AccountResponse(email=principal.email, provider=principal.provider, workspace_id=principal.workspace_id)


@router.get("/me", response_model=AccountResponse)
def me(response: Response, principal: WorkspacePrincipal = Depends(current_workspace)):
    response.headers["Cache-Control"] = "no-store"
    return AccountResponse(email=principal.email, provider=principal.provider, workspace_id=principal.workspace_id)


@router.post("/logout", status_code=204)
def logout(
    request: Request,
    response: Response,
    _principal: WorkspacePrincipal = Depends(require_csrf),
):
    secure = _secure_cookies(request)
    for path in ("/", "/auth"):
        response.delete_cookie(SESSION_COOKIE, path=path, httponly=True, secure=secure, samesite="strict")
        response.delete_cookie(CSRF_COOKIE, path=path, httponly=False, secure=secure, samesite="strict")
    response.headers["Cache-Control"] = "no-store"


@router.post("/google", response_model=AccountResponse)
def google_token_login(
    payload: GoogleCredentialRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    """Verify a client-side Google ID token using the same signup rules as OIDC."""
    # The JSON credential POST is initiated by our configured web origin only.
    if request.headers.get("origin") != frontend_origin():
        raise HTTPException(403, "Google sign-in origin is not authorized.")
    settings = _google_settings()
    if settings is None or not google_oidc_enabled():
        raise HTTPException(404, "Google sign-in is not configured.")

    try:
        from google.auth.transport import requests as google_requests
        from google.oauth2 import id_token
    except ImportError:
        raise HTTPException(503, "Google auth dependency is not installed.") from None

    try:
        idinfo = id_token.verify_oauth2_token(
            payload.credential,
            google_requests.Request(),
            settings.client_id,
        )
    except ValueError:
        raise HTTPException(401, "Invalid Google token.") from None

    identity = _validated_google_claims(idinfo, settings)
    account, workspace, enrollment = _provision_google_workspace(db, identity, settings)
    principal = _issue_session(response, request, account, workspace)
    response.headers["X-SalesGenie-Enrollment"] = enrollment
    return AccountResponse(
        email=principal.email,
        provider=principal.provider,
        workspace_id=principal.workspace_id,
    )