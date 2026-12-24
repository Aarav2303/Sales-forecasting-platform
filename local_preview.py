"""Safety boundaries for the isolated, localhost-only presentation preview."""

import os

LOCAL_PREVIEW_ENV = "SALESGENIE_LOCAL_PREVIEW"
LOCAL_PREVIEW_DATABASE_URL = "sqlite:///./.local/salesgenie-preview.db"
LOCAL_PREVIEW_DEFAULT_EMAIL = "demo@salesgenie.local"


def local_preview_enabled() -> bool:
    return os.getenv(LOCAL_PREVIEW_ENV, "").strip().lower() in {"1", "true", "yes"}


def preview_live_integrations_enabled() -> bool:
    # A deliberate localhost launcher opt-in, never enabled just by a key.
    return local_preview_enabled() and os.getenv("SALESGENIE_PREVIEW_LIVE_INTEGRATIONS", "") == "1"


def local_preview_database_url() -> str:
    """Accept only an explicit local SQLite path while preview safety mode is on."""
    configured = os.getenv("DATABASE_URL", "").strip()
    return configured if configured.startswith("sqlite:///") else LOCAL_PREVIEW_DATABASE_URL
