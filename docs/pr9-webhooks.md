# HubSpot contact event intake

Disabled unless the app secret, expected app ID, expected portal ID and signature version are set:
- `HUBSPOT_WEBHOOK_CLIENT_SECRET` (the app client secret, not the contacts access token)
- `HUBSPOT_WEBHOOK_APP_ID`, `HUBSPOT_WEBHOOK_PORTAL_ID`
- `HUBSPOT_WEBHOOK_SIGNATURE_VERSION` (explicitly `v3` or `v1` for confirmed legacy CRM subscriptions; no fallback)
- `HUBSPOT_WEBHOOK_PUBLIC_URL` for v3: the exact HTTPS URL ending in `/crm/webhook`, with no query or percent escapes.

Apply the lead-column migration to existing PostgreSQL databases first, on a staging copy before deployment. Startup creates the webhook event and deduplication tables. For an existing SQLite demo, make a disposable database copy and run `python migrations/migrate_pr9_sqlite.py path/to/copy.db` to check the columns. Add `--apply` to add missing columns. Never run this against a live database without a backup.

Subscribe only to contact creation or contact property change. This receiver records verified metadata and deduplicates retries; it does not mutate or match leads and does not retain property values. The event feed is at `/auth/crm/webhook/events` and uses the existing session cookie. Update PR #10 before relying on its polling UI.

Validate with a HubSpot test account before enabling live deliveries. Do not place secrets in source control.

- [HubSpot signature documentation](https://developers.hubspot.com/docs/apps/developer-platform/build-apps/authentication/request-validation)
- [HubSpot event and batching documentation](https://developers.hubspot.com/docs/api-reference/legacy/webhooks/guide)

Run regressions with `python -m unittest discover -s tests -p test_hubspot_webhooks.py -v`.
