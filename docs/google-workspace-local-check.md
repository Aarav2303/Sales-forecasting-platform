# Google sign-in and workspace isolation: local check

This guide uses an isolated local database copy. It does not migrate shared data or contact HubSpot or Gemini. The live Google login check contacts Google; offline tests mock verification.

## Required private configuration

Put real values only in your private `.env` (it is ignored by Git):

```ini
DATABASE_URL=sqlite:///./.local/salesgenie-workspace-isolation.db
APP_ENV=development
SESSION_COOKIE_SECURE=0
FRONTEND_ORIGIN=http://127.0.0.1:5179
DEMO_LOGIN_ENABLED=1
DEMO_LOGIN_EMAIL=your-private-demo-email
DEMO_LOGIN_PASSWORD_HASH=your-argon2-hash
JWT_SECRET_KEY=at-least-32-random-bytes

GOOGLE_OAUTH_CLIENT_ID=your-google-client-id
GOOGLE_OAUTH_CLIENT_SECRET=your-google-client-secret
GOOGLE_OAUTH_REDIRECT_URI=http://127.0.0.1:8000/auth/google/callback
GOOGLE_OIDC_SESSION_SECRET=a-separate-random-secret
GOOGLE_ALLOWED_SUBJECTS=
GOOGLE_INVITED_EMAILS=tester.one@gmail.com,tester.two@your-workspace.example
GOOGLE_EXTERNAL_SIGNUP_ENABLED=0
```

The Google Console's **authorized redirect URI** must be exactly:

```text
http://127.0.0.1:8000/auth/google/callback
```

The application only requests `openid email`. It identifies an account by the
immutable Google `sub`, not by email. `GOOGLE_INVITED_EMAILS` is a first-login
enrollment gate, not an identity key: the first accepted login atomically binds
that email invitation to the Google subject and creates a fresh empty
workspace. A different subject cannot redeem the same invitation.

Enrollment precedence is deliberately fail-closed:

1. An existing Google subject signs in again, even if its invitation was later
   removed.
2. A new subject in `GOOGLE_ALLOWED_SUBJECTS` may enroll as a compatibility
   path for already-known testers.
3. Otherwise, a new subject needs an exact entry in `GOOGLE_INVITED_EMAILS`,
   an `email_verified: true` claim, and a Google-authoritative address: Gmail
   (`@gmail.com`) or a token with a Google Workspace `hd` claim.
4. `GOOGLE_EXTERNAL_SIGNUP_ENABLED=0` denies everyone else. Keep it at `0`.

Do not invite a third-party address such as `person@other-mail.example` based
only on `email_verified`; Google does not prove that the person still controls
that external mailbox. Invite a Gmail account or a managed Google Workspace
account instead. Removing an invitation stops *new* enrollment only; it does
not revoke an already provisioned subject. Revoke access by removing its
workspace membership in a reviewed administrative process (no UI exists yet).

## Google Cloud setup

1. In Google Cloud Console, create/select a project and configure the OAuth
   consent screen/branding.
2. Create an OAuth **Client ID** with application type **Web application**.
3. Add `http://127.0.0.1:5179` as the only local authorized JavaScript origin.
4. Add this exact authorized redirect URI (scheme, host, port, path, and no
   trailing slash): `http://127.0.0.1:8000/auth/google/callback`.
5. If the consent screen is in Testing, add each tester's Google account as a
   Google test user. This Google setting is separate from
   `GOOGLE_INVITED_EMAILS`; both must allow the tester.
6. Copy the client ID and client secret into the private root `.env`. For the Google browser button, copy `frontend/.env.example` to `frontend/.env.local` and set `VITE_GOOGLE_CLIENT_ID` to the exact same **public** client ID as `GOOGLE_OAUTH_CLIENT_ID`. Set `VITE_API_URL=http://127.0.0.1:8000`. Never put a client secret, database credential or API key in any Vite variable or Git. Restart Vite after changing its environment. If the public Vite ID is omitted, the original redirect sign-in is shown instead (only one button). Keep the frontend origin exact, including port.

## Isolated local database only

For a fresh review checkout, create `.local` and use a new SQLite file (for example `.local/salesgenie-workspace-isolation.db`) with `SALESGENIE_LOCAL_PREVIEW=0`. Startup creates the tables. Do not copy the shared Neon URL or integration credentials. Old rows are not needed for the two-account check.

If you specifically need to verify old rows on a copy, from `C:\workspace\sales-forecasting-presentation`, make a second copy of the
already ignored local database before applying the migration once:

```cmd
copy /y .local\salesgenie-integrated-20261216-845b3faa.db .local\salesgenie-workspace-isolation.db
C:\workspace\sales-forecasting-jwt-venv\Scripts\python.exe scripts\apply_sqlite_workspace_migration.py .local\salesgenie-workspace-isolation.db
C:\workspace\sales-forecasting-jwt-venv\Scripts\python.exe scripts\apply_sqlite_google_invitation_migration.py .local\salesgenie-workspace-isolation.db
```

Do not run that migration on Neon, a shared database, or an already-migrated
file. Existing rows intentionally remain unassigned (`workspace_id` is NULL),
so Google workspaces cannot read them.

## Local launch pair

In one CMD window from the review checkout root, after adding the private `.env` values:

```cmd
C:\workspace\sales-forecasting-jwt-venv\Scripts\python.exe -m pip install -r requirements.txt
C:\workspace\sales-forecasting-jwt-venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

In a second CMD window:

```cmd
cd frontend
npm ci
npm run dev -- --host 127.0.0.1 --port 5179 --strictPort
```

Open [http://127.0.0.1:5179/login](http://127.0.0.1:5179/login). The API is
[http://127.0.0.1:8000](http://127.0.0.1:8000). Vite is strict on port 5179;
if it is occupied, it fails rather than silently choosing another port.

## Two-account manual isolation check

1. Use two browser profiles (or a normal window and an incognito window) and
   two Google test users. Add their Gmail addresses or verified Google
   Workspace addresses to `GOOGLE_INVITED_EMAILS`; no subject lookup is needed.
2. Sign in as user A. The new workspace should be empty. Add a lead named
   `A-only`.
3. Sign in as user B. The workspace should be empty: it must not show
   `A-only`, the legacy demo rows, CRM activity, summaries, outreach, or the
   webhook feed from user A.
4. In user B's browser developer tools, request A's lead ID at
   `/leads/{id}`. The expected result is `404`, not another lead's data.
5. Add a lead as user B, then return to user A and confirm only `A-only` is
   present. Test an outreach draft, meeting summary, CRM status, and follow-up
   list in each profile; each should only reference that profile's workspace.
6. Confirm HubSpot connection/import/create endpoints return the clear
   per-workspace-integration-unavailable response. No global CRM credential is
   used by either workspace.
7. For a production configuration, set `APP_ENV=production`, HTTPS origins,
   and `SESSION_COOKIE_SECURE=1`; confirm `/auth/login` is unavailable and use
   Google sign-in only.
8. Sign out of each browser profile, confirm `/auth/me` now returns 401, and sign in again. Repeat sign-in must return the same workspace ID. An uninvited third test account should receive 403 with external signup off.
9. Remove user A from `GOOGLE_INVITED_EMAILS`, restart only when you are ready,
   and confirm A can still repeat sign-in while a never-seen user cannot enroll.
   Do not use this as revocation; current membership remains authoritative.

Run the offline regression suite only when you are ready for final checks:

```cmd
C:\workspace\sales-forecasting-jwt-venv\Scripts\python.exe -m unittest tests.test_workspace_isolation tests.test_hubspot_webhooks
```
