from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.sessions import SessionMiddleware
import models
import conversation_models
from database import engine
from routers import leads, company_analysis, crm, hubspot, conversations, followups, crm_activity, auth, outreach

from routers import deals, hubspot_webhooks

# Create tables in PostgreSQL automatically on startup
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="AI-Powered Sales Forecasting Platform - Milestone 2",
    version="0.2.0",)

# Allow frontend apps to communicate with this API
allowed_origins = [
    "http://localhost:5173", "https://localhost:5174", "http://localhost:5174",
    "http://127.0.0.1:5173", "http://127.0.0.1:5174", "http://localhost:5179",
    "http://127.0.0.1:5179", "http://localhost:5183", "http://127.0.0.1:5183",
    auth.frontend_origin(),
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["Content-Type", "X-CSRF-Token", "X-Sales-Workspace-Action"],
)

# OIDC's short-lived state/nonce/PKCE data is server-side signed session data,
# separate from the application JWT. It is enabled only when all Google values
# are configured; ordinary demo login has no dependency on it.
if auth.google_oidc_enabled():
    app.add_middleware(
        SessionMiddleware,
        secret_key=auth.google_oidc_session_secret(),
        session_cookie="sales_oidc_state",
        same_site="lax",
        https_only=auth.is_production(),
    )

app.include_router(leads.router)
app.include_router(deals.router)
app.include_router(company_analysis.router)
app.include_router(hubspot.router)
app.include_router(hubspot.write_router)
app.include_router(crm.router)
app.include_router(conversations.router)
app.include_router(followups.router)
app.include_router(auth.router)
app.include_router(outreach.router)
app.include_router(outreach.draft_router)
app.include_router(crm_activity.router)
# A global HubSpot webhook cannot identify a workspace safely. It remains
# deliberately unmounted until per-workspace integrations are designed.
app.include_router(hubspot_webhooks.feed)

@app.get("/")
def root():
    return {"status": "running", "milestone": 1}
