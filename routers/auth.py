import os
from datetime import datetime, timedelta, timezone
from typing import Annotated

import jwt
from fastapi import APIRouter, Cookie, HTTPException, Request, Response
from pydantic import BaseModel, EmailStr, Field
from pwdlib import PasswordHash
from pwdlib.exceptions import UnknownHashError
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token

router = APIRouter(prefix="/auth", tags=["Authentication"])
password_hash = PasswordHash.recommended()
SESSION_COOKIE = "sales_session"
SESSION_SECONDS = 1800
ISSUER = "sales-forecasting"
AUDIENCE = "sales-forecasting-web"
ALGORITHM = "HS256"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=256)


class GoogleLoginRequest(BaseModel):
    credential: str = Field(min_length=1)


class Account(BaseModel):
    email: EmailStr


def demo_credentials():
    email = os.getenv("DEMO_LOGIN_EMAIL", "").strip().lower()
    hashed_password = os.getenv("DEMO_LOGIN_PASSWORD_HASH", "")
    signing_key = os.getenv("JWT_SECRET_KEY", "")
    if not email or not hashed_password or len(signing_key.encode()) < 32:
        raise HTTPException(503, "Demo login is not configured.")
    return email, hashed_password, signing_key


@router.post("/login", response_model=Account)
def login(payload: LoginRequest, request: Request, response: Response):
    email, hashed_password, signing_key = demo_credentials()
    try:
        valid_password = password_hash.verify(payload.password, hashed_password)
    except (UnknownHashError, ValueError):
        raise HTTPException(503, "Demo login is not configured.") from None
    if not valid_password or payload.email.lower() != email:
        raise HTTPException(401, "Invalid email or password.")

    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {
            "sub": email,
            "iss": ISSUER,
            "aud": AUDIENCE,
            "iat": now,
            "exp": now + timedelta(seconds=SESSION_SECONDS),
        },
        signing_key,
        algorithm=ALGORITHM,
    )
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=SESSION_SECONDS,
        path="/auth",
        httponly=True,
        secure=request.url.scheme == "https",
        samesite="strict",
    )
    response.headers["Cache-Control"] = "no-store"
    return Account(email=email)


@router.get("/me", response_model=Account)
def current_account(
    response: Response, session: Annotated[str | None, Cookie(alias=SESSION_COOKIE)] = None
):
    if not session:
        raise HTTPException(401, "Please log in.")
    signing_key = os.getenv("JWT_SECRET_KEY", "").strip()
    if len(signing_key.encode()) < 32:
        raise HTTPException(503, "Authentication is not configured.")
    try:
        claims = jwt.decode(
            session,
            signing_key,
            algorithms=[ALGORITHM],
            issuer=ISSUER,
            audience=AUDIENCE,
            options={"require": ["sub", "iss", "aud", "iat", "exp"]},
        )
    except jwt.InvalidTokenError:
        raise HTTPException(401, "Your session is invalid or has expired.") from None
    response.headers["Cache-Control"] = "no-store"
    return Account(email=claims["sub"])


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response):
    response.delete_cookie(
        SESSION_COOKIE,
        path="/",
        httponly=True,
        secure=request.url.scheme == "https",
        samesite="lax",
    )
    response.headers["Cache-Control"] = "no-store"


@router.post("/google", response_model=Account)
def google_login(
    payload: GoogleLoginRequest,
    request: Request,
    response: Response,
):
    client_id = os.getenv("GOOGLE_CLIENT_ID", "").strip()
    signing_key = os.getenv("JWT_SECRET_KEY", "").strip()
    if not client_id or len(signing_key) < 32:
        raise HTTPException(
            status_code=503,
            detail="Google sign-in is not configured on this backend.",
        )

    try:
        idinfo = id_token.verify_oauth2_token(
            payload.credential,
            google_requests.Request(),
            client_id,
        )
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid Google token.")

    email = idinfo.get("email", "").strip().lower()
    if not email:
        raise HTTPException(status_code=401, detail="Google account has no email.")

    now = datetime.now(timezone.utc)
    token = jwt.encode(
        {
            "sub": email,
            "iss": ISSUER,
            "aud": AUDIENCE,
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(seconds=SESSION_SECONDS)).timestamp()),
        },
        signing_key,
        algorithm=ALGORITHM,
    )

    response.set_cookie(
        SESSION_COOKIE,
        token,
        path="/",
        httponly=True,
        secure=request.url.scheme == "https",
        samesite="lax",
        max_age=SESSION_SECONDS,
    )
    response.headers["Cache-Control"] = "no-store"
    return Account(email=email)