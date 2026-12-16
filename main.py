from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import models
import conversation_models
from database import engine
from local_preview import local_preview_enabled
from routers import leads, company_analysis, crm, hubspot, conversations, followups, crm_activity, auth, outreach

from routers import hubspot_webhooks

# Create tables in PostgreSQL automatically on startup
models.Base.metadata.create_all(bind=engine)

app = FastAPI(title="AI-Powered Sales Forecasting Platform - Milestone 2",
    version="0.2.0",)

# Allow frontend apps to communicate with this API
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173","https://localhost:5174","http://localhost:5174","http://127.0.0.1:5173","http://127.0.0.1:5174","http://localhost:5179","http://127.0.0.1:5179"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(leads.router)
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
if not local_preview_enabled():
    app.include_router(hubspot_webhooks.receiver)
app.include_router(hubspot_webhooks.feed)

@app.get("/")
def root():
    return {"status": "running", "milestone": 1}
