# Conversation demo checklist

The Conversations page requires a selected workspace lead. Run all CRM simulations records CrmSyncLog and ActivityLog rows in the workspace database without any external CRM write. Real HubSpot contact import is separate. The explicit Create lead contact in HubSpot action performs a real, confirmed remote write; do not use it casually during a demo.

Select Taylor Demo, then Load fictional transcript for Gemini. This fictional transcript is saved only when Generate summary is clicked. Practice mode is unsaved and does not call Gemini.

Title: Fictional five-user pilot discussion
Participants: Taylor, Jordan
Our rep: Jordan

```text
Jordan: What's slowing your team down?
Taylor: Our five reps track leads in spreadsheets, so we miss follow-ups.
Jordan: Would a pilot help?
Taylor: Yes, five users next month. We use HubSpot, and I don't want double entry.
Jordan: I'll send pricing and HubSpot details by 2027-01-08.
Taylor: Budget isn't approved. Our sales head decides.
Jordan: Could they join our next call?
Taylor: I'll ask. I'll confirm the pilot users by 2027-01-11.
```

Expected outcome: interested in a five-user pilot, but budget is not approved. Action items: Jordan sends pricing and HubSpot details by January 8; Taylor asks whether the sales head can attend (date unspecified); Taylor confirms pilot users by January 11. The next step belongs to Jordan. A saved Gemini-generated review can be shown if the provider is temporarily unavailable, provided it is identified as an earlier run. The local fallback is explicitly labeled and cannot claim a Gemini result.

Outreach drafts are stage-aware and editable, and only generated on explicit opt-in. The internal recommendation is separate from customer-facing text. Copy Email writes HTML and plain text where supported; it does not send an email. Saved drafts are preserved.

## Local integrated demo

Keep keys and the SQLite demo database private. In an explicitly isolated localhost preview, the owner can enable live integrations for a specific demo workspace using SALESGENIE_PREVIEW_LIVE_INTEGRATIONS=1, HUBSPOT_DEMO_WORKSPACE_ID, SALESGENIE_PREVIEW_EMAIL, SALESGENIE_PREVIEW_PASSWORD_HASH and SALESGENIE_PREVIEW_SESSION_SECRET. Configure GEMINI_API_KEY and HUBSPOT_ACCESS_TOKEN in a private environment; keep writes disabled unless intending a real contact creation. Bind the API to 127.0.0.1 and use a copied database. Default preview remains offline. Never commit private launchers, credentials, contacts or downloaded datasets.
