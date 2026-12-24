"""Offline webhook regressions. No external calls or existing database."""
import base64
import hashlib
import hmac
import json
import os
import secrets
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from pwdlib import PasswordHash
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session
from sqlalchemy.pool import StaticPool

os.environ["DATABASE_URL"] = "sqlite://"
os.environ["PYTHON_DOTENV_DISABLED"] = "1"

from database import get_db
from main import app
from models import Base, CRMWebhookEvent

URL = "https://staging.example.invalid/crm/webhook"


def event(object_id, event_id, **extras):
    return dict(appId=10, portalId=20, subscriptionId=1, eventId=event_id,
                objectId=object_id, occurredAt=1796930000000,
                subscriptionType="contact.creation", **extras)


class WebhookBatchTest(unittest.TestCase):
    def setUp(self):
        self.secret = secrets.token_urlsafe(32)
        self.password = secrets.token_urlsafe(20)
        config = patch.dict(os.environ, dict(
            HUBSPOT_WEBHOOK_CLIENT_SECRET=self.secret,
            HUBSPOT_WEBHOOK_SIGNATURE_VERSION="v3",
            HUBSPOT_WEBHOOK_APP_ID="10", HUBSPOT_WEBHOOK_PORTAL_ID="20",
            HUBSPOT_WEBHOOK_PUBLIC_URL=URL, DEMO_LOGIN_EMAIL="demo@example.com",
            DEMO_LOGIN_PASSWORD_HASH=PasswordHash.recommended().hash(self.password),
            JWT_SECRET_KEY=secrets.token_urlsafe(48), SALESGENIE_LOCAL_PREVIEW="0",
        ))
        config.start()
        self.addCleanup(config.stop)
        self.engine = create_engine("sqlite://", poolclass=StaticPool,
                                    connect_args={"check_same_thread": False})
        self.addCleanup(self.engine.dispose)
        Base.metadata.create_all(self.engine)
        def test_db():
            with Session(self.engine) as db:
                yield db
        app.dependency_overrides[get_db] = test_db
        self.addCleanup(app.dependency_overrides.pop, get_db)
        self.client = TestClient(app, base_url="https://staging.example.invalid")
        self.addCleanup(self.client.close)

    def deliver(self, value, version="v3", age_ms=0):
        body = json.dumps(value, separators=(",", ":")).encode()
        headers = {"content-type": "application/json"}
        if version == "v3":
            stamp = str(time.time_ns() // 1_000_000 - age_ms)
            msg = ("POST" + URL).encode() + body + stamp.encode()
            headers["X-HubSpot-Signature-v3"] = base64.b64encode(
                hmac.digest(self.secret.encode(), msg, "sha256")).decode()
            headers["X-HubSpot-Request-Timestamp"] = stamp
        elif version == "v1":
            headers["X-HubSpot-Signature-Version"] = "v1"
            headers["X-HubSpot-Signature"] = hashlib.sha256(
                self.secret.encode() + body).hexdigest()
        return self.client.post("/crm/webhook", content=body, headers=headers)

    def rows(self):
        with Session(self.engine) as db:
            return list(db.scalars(select(CRMWebhookEvent)))

    @unittest.skip("Global webhook delivery is intentionally unmounted until it can be workspace scoped.")
    def test_two_events_and_retry(self):
        events = [event(111, 50), event(222, 50)]
        response = self.deliver(events)
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json(), {"received": 2, "recorded": 2, "duplicates": 0})
        retries = [{**item, "attemptNumber": 1} for item in reversed(events)]
        self.assertEqual(self.deliver(retries).json(),
                         {"received": 2, "recorded": 0, "duplicates": 2})
        self.assertEqual({row.external_object_id for row in self.rows()}, {"111", "222"})
        self.assertTrue(all(row.lead_id is None and row.payload is None for row in self.rows()))

    @unittest.skip("Global webhook delivery is intentionally unmounted until it can be workspace scoped.")
    def test_rejections_have_no_side_effects(self):
        batch = [event(111, 50)]
        self.assertEqual(self.deliver(batch, version=None).status_code, 401)
        self.assertEqual(self.deliver(batch, age_ms=600_000).status_code, 401)
        self.assertEqual(self.deliver([batch[0], {**batch[0], "portalId": 99}]).status_code, 403)
        self.assertEqual(self.deliver(batch[0]).status_code, 422)
        self.assertEqual(self.rows(), [])
        with patch.dict(os.environ, {"HUBSPOT_WEBHOOK_CLIENT_SECRET": ""}):
            self.assertEqual(self.deliver(batch).status_code, 503)

    @unittest.skip("Global webhook delivery is intentionally unmounted until it can be workspace scoped.")
    def test_legacy_version_requires_explicit_configuration(self):
        batch = [event(111, 50)]
        self.assertEqual(self.deliver(batch, version="v1").status_code, 401)
        with patch.dict(os.environ, {"HUBSPOT_WEBHOOK_SIGNATURE_VERSION": "v1"}):
            self.assertEqual(self.deliver(batch, version="v1").status_code, 200)

    @unittest.skip("Replaced by workspace-scoped feed coverage below.")
    def test_feed_uses_existing_session(self):
        url = "/auth/crm/webhook/events"
        self.assertEqual(self.client.get(url).status_code, 401)
        self.assertEqual(self.deliver([event(111, 50)]).status_code, 200)
        response = self.client.post("/auth/login", json={
            "email": "demo@example.com", "password": self.password})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(self.client.get(url).json()), 1)
        self.assertEqual(self.client.post("/auth/logout").status_code, 204)
        self.assertEqual(self.client.get(url).status_code, 401)

    def test_global_receiver_is_unmounted_and_feed_hides_legacy_events(self):
        self.assertEqual(self.deliver([event(111, 50)]).status_code, 404)
        with Session(self.engine) as db:
            db.add(CRMWebhookEvent(provider="hubspot", event_type="contact.creation", external_object_id="111"))
            db.commit()
        response = self.client.post("/auth/login", json={
            "email": "demo@example.com", "password": self.password})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get("/auth/crm/webhook/events").json(), [])
        csrf = self.client.cookies.get("sales_csrf")
        self.assertEqual(self.client.post("/auth/logout", headers={"X-CSRF-Token": csrf}).status_code, 204)
