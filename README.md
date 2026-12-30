# AI-Powered Intelligent Sales Forecasting Platform using Predictive Analytics

**SalesGenie** is a sales forecasting and lead intelligence workspace developed as part of the Infosys Springboard Virtual Internship (Team C, 2026). It brings pipeline visibility, lead prioritization, AI-assisted outreach, meeting intelligence and CRM workflows together in one application.

[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

## Features

| Area | What the platform does |
| --- | --- |
| Dashboard & Deals | Track open and converted deal value, filter by quarter, view deal stages and highlight overdue and on-schedule opportunities. |
| Forecast | Project unit sales from a historical CSV; estimate weighted pipeline value and explore what-if deal delays without modifying original records. |
| Insights | Compare monthly unit projections with capacity plans and flag potential shortfalls. |
| Leads | Add and manage workspace leads with an explainable, rule-based priority score and a breakdown of the contributing factors. |
| Outreach | Request stage-aware next actions and personalized, editable email drafts from Gemini; use a labeled local fallback if AI is unavailable. Emails are never sent automatically. |
| Conversations | Summarize meeting transcripts with Gemini, including the outcome, needs, concerns, timeline, budget, action items and next step. |
| CRM & HubSpot | Preview and import HubSpot contacts with duplicate handling; view activity records and run clearly labeled local CRM simulations. |
| Authentication | Cookie-based JWT sessions, CSRF protection, workspace-scoped access and optional invitation-gated Google sign-in configuration. |

The current interface is responsive and supports desktop and mobile layouts.

## Architecture

```text
React + Vite frontend
          |
          | HTTP / JSON (authenticated API)
          v
FastAPI  ── Business logic, authorization and validation
          |
          +── SQLAlchemy ── SQLite (local) / PostgreSQL
          +── Google Gemini ── AI-assisted outreach and summaries
          +── HubSpot API ── Contact integration
          +── Google OIDC ── Optional invitation-gated sign-in
```

**Frontend:** React, Vite, Tailwind CSS, React Router, Axios, Lucide icons.  
**Backend:** Python, FastAPI, SQLAlchemy, Pydantic, PyJWT, pwdlib, Authlib.  
**Database:** SQLite for isolated local development; PostgreSQL supported for configured environments.

## Quick start — local preview

The recommended first run uses a fresh local SQLite database, with external integrations disabled. No Gemini or HubSpot credentials are needed. Have Git, Python 3.11+ and a Node.js version compatible with the frontend's Vite dependency installed (Node 22.12+ is a suitable starting point).

### 1. Clone and install

In Windows Command Prompt, run:

```cmd
git clone https://github.com/Aarav2303/Sales-forecasting-platform.git
cd Sales-forecasting-platform
python -m venv venv
venv\Scripts\python.exe -m pip install -r requirements.txt
copy .env.example .env
```

On macOS or Linux, use `python3 -m venv venv`, `venv/bin/python` and `cp .env.example .env` instead.

### 2. Configure the local preview

Edit the new root-level `.env` file. Set these values, replacing the password placeholder with your own local-only password:

```dotenv
APP_ENV=development
SALESGENIE_LOCAL_PREVIEW=1
SALESGENIE_PREVIEW_LIVE_INTEGRATIONS=0
DATABASE_URL=sqlite:///./.local/salesgenie-preview.db
SALESGENIE_PREVIEW_EMAIL=demo@salesgenie.local
SALESGENIE_PREVIEW_PASSWORD=replace-with-your-local-password
FRONTEND_ORIGIN=http://127.0.0.1:5179
SESSION_COOKIE_SECURE=0
GEMINI_OUTREACH_ENABLED=0
HUBSPOT_CONTACT_WRITES_ENABLED=0
```

Keep `.env` private. Leave any optional API keys blank for the first run. The backend creates the schema for a fresh database on startup. Existing databases need a separate, reviewed migration plan; do not point this preview at production or shared data.

### 3. Start the backend

From the repository root:

```cmd
venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

### 4. Start the frontend

In a second terminal, from the repository root:

```cmd
cd frontend
npm ci
npm run dev
```

| Interface | URL |
| --- | --- |
| Web application | [http://127.0.0.1:5179](http://127.0.0.1:5179) |
| FastAPI interactive documentation | [http://127.0.0.1:8000/docs](http://127.0.0.1:8000/docs) |

Sign in with the preview email and password you chose above. Keep both terminals open. Use the same localhost host spelling throughout to avoid cookie/origin mismatches. Vite uses strict port 5179. If a port is occupied, check whether the correct service is already running before stopping anything.

### 5. Optional: populate the demo dashboard

A new personal workspace is empty until you add leads and deals. To explore a larger, standardized practice pipeline:

1. Download **CRM and Sales Pipelines, Challenge 17** from [FP20 Analytics](https://fp20analytics.com/datasets/).
2. Save the archive as `.local/fp20-challenge17.zip` in the repository root.
3. From the repository root, run:

   ```cmd
   venv\Scripts\python.exe scripts\prepare_fp20_demo.py
   ```

4. Open the dashboard and select **Demo data**, or visit `/dashboard/demo` or `/deals/demo`.

The source archive and generated demo JSON are deliberately not committed. See the [dataset notes](docs/fp20-demo-dataset.md) for documented mappings, reference date, license considerations and exclusions.

## How forecasting works

- **Unit sales trend:** a simple historical trend baseline extrapolates future monthly units. It is not a trained machine-learning model.
- **Pipeline forecast:** weighted open deal value is the sum of deal amount × the assumed stage probability. The dashboard combines converted potential value for the selected period with weighted non-overdue open opportunities, showing overdue risk separately.
- **What-if analysis:** shifts expected close dates in a scenario without modifying the original deals. The revised forecast and baseline can be compared for the selected period.
- **Lead scoring:** transparent rules rank leads by priority, not calibrated probability of conversion.

In the demonstration pipeline, example stage weights are Prospecting 10%, Qualified 25%, and Proposal 50%. These are editable assumptions in the pipeline forecasting tools, not empirically trained probabilities. Actual win/loss histories are needed for calibration and validation.

### Data sources

- [FP20 Analytics Challenge 17](https://fp20analytics.com/datasets/) — 3,000 historical practice records, of which 1,071 map into the demo pipeline under documented criteria. Deal values represent potential value, not invoiced revenue.
- User-provided sales-history CSVs and deal CSVs — separate inputs for unit trends and pipeline scenarios.
- Workspace leads and optional authorized HubSpot contacts — stored separately from the static demonstration data.
- Olist marketing funnel — investigated for lead-scoring feasibility, **not** used to train a conversion model in this release. [Feasibility notes](docs/olist-lead-scoring-feasibility.md).

## Optional integrations and security

Configure integrations only after the offline preview works. Use your own authorized credentials, not a teammate's keys.

| Integration | Configuration / status |
| --- | --- |
| Gemini | Set a private `GEMINI_API_KEY`, a model enabled for your account, and `GEMINI_OUTREACH_ENABLED=1`. Local preview requires explicit live-integration opt-in; outputs are labeled and editable, with fallbacks. |
| HubSpot | Configure a private `HUBSPOT_ACCESS_TOKEN` and explicitly authorize the intended demo workspace for live preview. Contact import is distinct from CRM-sync simulation. Contact writes are disabled by default and require confirmation when enabled. |
| Google sign-in | Optional, requires correctly configured Google client credentials, exact callback URI, secret and invited users. The browser button uses the same public client ID in `frontend/.env.local` (`VITE_GOOGLE_CLIENT_ID`); omit it to use the redirect flow. External signup remains off. Complete two-account isolation checks before wider rollout. |

Read the [integration demo checklist](docs/demo-conversation-check.md) and [Google sign-in and workspace isolation guide](docs/google-workspace-local-check.md) before enabling external services. The global HubSpot webhook receiver is deliberately not mounted in the current workspace-scoped version; the activity feed is not proof of live webhook ingestion.

**Release status:** a working internship prototype demonstrated on December 24, 2026, not a production-certified CRM. Integrations may require API access and incur provider costs. Production readiness, forecasting accuracy, full Google sign-in validation and per-workspace live webhook integration remain follow-up work.

## Project layout

```text
Sales-forecasting-platform/
├── frontend/        # React application and frontend tests
├── routers/         # FastAPI feature endpoints
├── migrations/      # Database schema migration scripts
├── scripts/         # Local migration and dataset preparation tools
├── tests/           # Backend regression tests
├── docs/            # Dataset and integration guides
├── main.py          # FastAPI entry point
├── database.py      # Database configuration
├── models.py        # SQLAlchemy models
├── requirements.txt
└── .env.example     # Configuration template (no real credentials)
```

## Development checks

Use a disposable local database and keep external integration calls disabled. From the repo root, run the following before proposing further releases:

```cmd
venv\Scripts\python.exe -m unittest tests.test_workspace_isolation tests.test_hubspot_webhooks
cd frontend
node --test tests/dealMetrics.test.js
npm run build
```

Review the documented manual demo and security checks as well; passing these commands alone does not establish production readiness.

## Contributors & license

Developed by the Team A contributors during the Infosys Springboard Virtual Internship. See the repository's [contributor history](https://github.com/Aarav2303/Sales-forecasting-platform/graphs/contributors).

The source code is distributed under the [MIT License](LICENSE). Third-party datasets and APIs are governed by their respective providers' terms.
