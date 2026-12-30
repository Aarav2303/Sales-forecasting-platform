"""Offline authorization regressions for two independent workspaces."""

import os
import secrets
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import jwt
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool
from fastapi import HTTPException
from pwdlib import PasswordHash

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["PYTHON_DOTENV_DISABLED"] = "1"
os.environ["SALESGENIE_LOCAL_PREVIEW"] = "0"
os.environ["GOOGLE_OAUTH_CLIENT_ID"] = ""
os.environ["GOOGLE_OAUTH_CLIENT_SECRET"] = ""
os.environ["GOOGLE_OAUTH_REDIRECT_URI"] = ""
os.environ["GOOGLE_OIDC_SESSION_SECRET"] = ""
os.environ["GOOGLE_INVITED_EMAILS"] = ""

from database import get_db
from main import app
from models import Account, ActivityLog, Base, GoogleEmailInvitationBinding, Lead, Workspace, WorkspaceMembership
from routers.auth import (
    ALGORITHM,
    AUDIENCE,
    CSRF_COOKIE,
    ISSUER,
    SESSION_COOKIE,
    GoogleIdentity,
    GoogleOidcSettings,
    _provision_google_workspace,
    demo_credentials,
)


class WorkspaceIsolationTest(unittest.TestCase):
    def setUp(self):
        self.signing_key = secrets.token_urlsafe(48)
        self.environment = patch.dict(
            os.environ,
            {
                "APP_ENV": "development",
                "SALESGENIE_LOCAL_PREVIEW": "0",
                "JWT_SECRET_KEY": self.signing_key,
            },
        )
        self.environment.start()
        self.addCleanup(self.environment.stop)
        self.engine = create_engine(
            "sqlite://",
            poolclass=StaticPool,
            connect_args={"check_same_thread": False},
        )
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)

        def test_db():
            with Session(self.engine) as db:
                yield db

        app.dependency_overrides[get_db] = test_db
        self.addCleanup(app.dependency_overrides.pop, get_db)
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.first_account, self.first_workspace = self._workspace("one", "one@example.test")
        self.second_account, self.second_workspace = self._workspace("two", "two@example.test")

    def _workspace(self, subject: str, email: str):
        with Session(self.engine) as db:
            account = Account(provider="google", provider_subject=subject, email=email)
            db.add(account)
            db.flush()
            workspace = Workspace(name=f"workspace-{subject}", owner_account_id=account.id)
            db.add(workspace)
            db.flush()
            db.add(WorkspaceMembership(workspace_id=workspace.id, account_id=account.id))
            db.commit()
            return account.id, workspace.id

    def _cookies(self, account_id: int, workspace_id: int):
        csrf = secrets.token_urlsafe(32)
        now = datetime.now(timezone.utc)
        session = jwt.encode(
            {
                "sub": f"account:{account_id}",
                "account_id": account_id,
                "workspace_id": workspace_id,
                "provider": "google",
                "csrf": csrf,
                "iss": ISSUER,
                "aud": AUDIENCE,
                "iat": now,
                "exp": now + timedelta(minutes=10),
            },
            self.signing_key,
            algorithm=ALGORITHM,
        )
        return {SESSION_COOKIE: session, CSRF_COOKIE: csrf}, csrf

    def _seed_leads(self):
        with Session(self.engine) as db:
            first = Lead(company_name="First only", email="first-lead@example.test", workspace_id=self.first_workspace)
            second = Lead(company_name="Second only", email="second-lead@example.test", workspace_id=self.second_workspace)
            legacy = Lead(company_name="Legacy", email="legacy@example.test", workspace_id=None)
            db.add_all((first, second, legacy))
            db.flush()
            db.add(ActivityLog(lead_id=second.id, title="Second activity", workspace_id=self.second_workspace))
            db.commit()
            return first.id, second.id, legacy.id

    def _google_settings(self, *, subjects=(), invitations=(), external_signup=False):
        return GoogleOidcSettings(
            client_id="test-client-id",
            client_secret="test-client-secret",
            redirect_uri="http://127.0.0.1:8000/auth/google/callback",
            session_secret="test-session-secret",
            allowed_subjects=frozenset(subjects),
            invited_emails=frozenset(invitations),
            external_signup_enabled=external_signup,
        )

    def test_two_accounts_can_only_read_their_own_workspace(self):
        # Independent browser sessions must also isolate saved deals and targets.
        first, csrf = self._cookies(self.first_account, self.first_workspace)
        second, other_csrf = self._cookies(self.second_account, self.second_workspace)
        response = self.client.post("/pipeline/deals", cookies=first, headers={"X-CSRF-Token": csrf},
                                    json={"company":"Fictional","stage":"Proposal","currency":"USD",
                                          "amount":"50000.00","expected":"2027-06-20"})
        self.assertEqual(response.status_code, 201, response.text)
        deal_id = response.json()["id"]
        self.assertEqual(self.client.patch(f"/pipeline/deals/{deal_id}", cookies=second,
                         headers={"X-CSRF-Token":other_csrf}, json={"stage":"Won"}).status_code, 404)
        for value in ("60000.00","65000.00"):
            result = self.client.put("/pipeline/targets/2027-Q2", cookies=first,
                                     headers={"X-CSRF-Token":csrf}, json={"currency":"USD","amount":value})
            self.assertEqual(result.status_code, 200, result.text)
        self.assertEqual(self.client.get("/pipeline/", cookies=second).json(), {"deals":[], "targets":[]})
        self.assertEqual(self.client.get("/pipeline/", cookies=first).json()["targets"],
                         [{"quarter":"2027-Q2","currency":"USD","amount":"65000.00"}])

    def test_lead_lists_and_activity_are_scoped(self):
        first_id, second_id, legacy_id = self._seed_leads()
        first_cookies, _ = self._cookies(self.first_account, self.first_workspace)
        second_cookies, _ = self._cookies(self.second_account, self.second_workspace)

        first_list = self.client.get("/leads/", cookies=first_cookies)
        self.assertEqual(first_list.status_code, 200, first_list.text)
        self.assertEqual([lead["id"] for lead in first_list.json()], [first_id])
        self.assertEqual(self.client.get(f"/leads/{second_id}", cookies=first_cookies).status_code, 404)
        self.assertEqual(self.client.get(f"/leads/{legacy_id}", cookies=first_cookies).status_code, 404)

        second_list = self.client.get("/leads/", cookies=second_cookies)
        self.assertEqual(second_list.status_code, 200, second_list.text)
        self.assertEqual([lead["id"] for lead in second_list.json()], [second_id])
        self.assertEqual(self.client.get("/auth/crm-activity/activities", cookies=first_cookies).json(), [])

    def test_writes_ignore_client_workspace_and_use_authenticated_membership(self):
        cookies, csrf = self._cookies(self.first_account, self.first_workspace)
        response = self.client.post(
            "/leads/",
            cookies=cookies,
            headers={"X-CSRF-Token": csrf},
            json={
                "company_name": "Owned by first",
                "email": "owned@example.test",
                "status": "new",
                "workspace_id": self.second_workspace,
            },
        )
        self.assertEqual(response.status_code, 200, response.text)
        lead_id = response.json()["id"]
        with Session(self.engine) as db:
            self.assertEqual(db.get(Lead, lead_id).workspace_id, self.first_workspace)
        second_cookies, _ = self._cookies(self.second_account, self.second_workspace)
        self.assertEqual(self.client.get(f"/leads/{lead_id}", cookies=second_cookies).status_code, 404)

    def test_cookie_authenticated_writes_require_a_matching_csrf_token(self):
        cookies, _ = self._cookies(self.first_account, self.first_workspace)
        response = self.client.post(
            "/leads/",
            cookies=cookies,
            json={"company_name": "Blocked", "email": "blocked@example.test", "status": "new"},
        )
        self.assertEqual(response.status_code, 403)

    def test_google_gmail_invitation_binds_once_then_allows_repeat_sign_in(self):
        first_identity = GoogleIdentity("google-subject-one", "tester@gmail.com", True)
        settings = self._google_settings(invitations=("tester@gmail.com",))
        with Session(self.engine) as db:
            account, workspace, status = _provision_google_workspace(db, first_identity, settings)
            self.assertEqual(status, "enrolled")
            self.assertEqual(account.provider_subject, "google-subject-one")
            self.assertEqual(workspace.owner_account_id, account.id)
            binding = db.query(GoogleEmailInvitationBinding).one()
            self.assertEqual(binding.email, "tester@gmail.com")
            self.assertEqual(binding.provider_subject, "google-subject-one")

            repeated, repeated_workspace, repeat_status = _provision_google_workspace(
                db,
                first_identity,
                self._google_settings(),
            )
            self.assertEqual(repeat_status, "repeat")
            self.assertEqual(repeated.id, account.id)
            self.assertEqual(repeated_workspace.id, workspace.id)

    def test_google_invitation_rejects_a_second_subject(self):
        settings = self._google_settings(invitations=("tester@gmail.com",))
        with Session(self.engine) as db:
            _provision_google_workspace(
                db,
                GoogleIdentity("google-subject-one", "tester@gmail.com", True),
                settings,
            )
            with self.assertRaises(HTTPException) as rejected:
                _provision_google_workspace(
                    db,
                    GoogleIdentity("google-subject-two", "tester@gmail.com", True),
                    settings,
                )
            self.assertEqual(rejected.exception.status_code, 403)

    def test_google_invitation_rejects_non_authoritative_third_party_email(self):
        with Session(self.engine) as db:
            with self.assertRaises(HTTPException) as rejected:
                _provision_google_workspace(
                    db,
                    GoogleIdentity("google-subject-third-party", "tester@other-mail.example", False),
                    self._google_settings(invitations=("tester@other-mail.example",)),
                )
            self.assertEqual(rejected.exception.status_code, 403)
            self.assertIsNone(
                db.query(Account)
                .filter(Account.provider_subject == "google-subject-third-party")
                .first()
            )

    def test_explicit_subject_allowlist_remains_a_compatible_enrollment_path(self):
        with Session(self.engine) as db:
            account, _workspace, status = _provision_google_workspace(
                db,
                GoogleIdentity("known-subject", None, False),
                self._google_settings(subjects=("known-subject",)),
            )
            self.assertEqual(status, "enrolled")
            self.assertEqual(account.provider_subject, "known-subject")

    def test_google_invitation_settings_do_not_change_demo_credentials(self):
        password = "demo-password-for-test"
        with patch.dict(
            os.environ,
            {
                "DEMO_LOGIN_ENABLED": "1",
                "DEMO_LOGIN_EMAIL": "demo@example.test",
                "DEMO_LOGIN_PASSWORD_HASH": PasswordHash.recommended().hash(password),
                "GOOGLE_INVITED_EMAILS": "tester@gmail.com",
            },
        ):
            email, password_hash = demo_credentials()
        self.assertEqual(email, "demo@example.test")
        self.assertTrue(PasswordHash.recommended().verify(password, password_hash))

    def test_google_credential_endpoint_enforces_origin_and_enrollment(self):
        settings = self._google_settings(invitations=("invited@gmail.com",))
        origin = "http://127.0.0.1:5179"
        claims = {
            "iss": "https://accounts.google.com",
            "aud": settings.client_id,
            "exp": (datetime.now(timezone.utc) + timedelta(minutes=10)).timestamp(),
            "sub": "new-google-user",
            "email": "invited@gmail.com",
            "email_verified": True,
        }
        with patch("routers.auth._google_settings", return_value=settings), \
             patch("routers.auth.frontend_origin", return_value=origin), \
             patch("google.oauth2.id_token.verify_oauth2_token", return_value=claims) as verify:
            wrong_origin = self.client.post("/auth/google", headers={"Origin": "https://example.test"}, json={"credential": "test-token"})
            self.assertEqual(wrong_origin.status_code, 403)
            verify.assert_not_called()
            claims["email"] = "not-invited@gmail.com"
            denied = self.client.post("/auth/google", headers={"Origin": origin}, json={"credential": "test-token"})
            self.assertEqual(denied.status_code, 403)
            claims["email"] = "invited@gmail.com"
            allowed = self.client.post("/auth/google", headers={"Origin": origin}, json={"credential": "test-token"})
            self.assertEqual(allowed.status_code, 200, allowed.text)
            self.assertIn(SESSION_COOKIE, allowed.cookies)
            self.assertIn(CSRF_COOKIE, allowed.cookies)
            self.assertEqual(allowed.headers["X-SalesGenie-Enrollment"], "enrolled")
            repeat = self.client.post("/auth/google", headers={"Origin": origin}, json={"credential": "test-token"})
            self.assertEqual(repeat.status_code, 200, repeat.text)
            self.assertEqual(repeat.json()["workspace_id"], allowed.json()["workspace_id"])
            self.assertEqual(repeat.headers["X-SalesGenie-Enrollment"], "repeat")
