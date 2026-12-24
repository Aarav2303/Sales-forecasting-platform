# FP20 Challenge 17 local demonstration

Source: FP20 Analytics, CRM and Sales Pipelines, Challenge 17.
https://fp20analytics.com/datasets/
Organizer partner download: https://zoomchartswebstorage.blob.core.windows.net/contest/files/CRM%20and%20Sales%20Pipelines.zip

Place the archive in .local/fp20-challenge17.zip and run:
    python scripts/prepare_fp20_demo.py

The input archive and generated frontend/public/fp20-demo.local.json are ignored by Git. Do not redistribute the dataset without checking the publisher's terms. The demo uses read-only static data and never calls deal creation, modification or CRM synchronization. Open /dashboard/demo or /deals/demo.

Mapping (1,071 of 3,000 rows):
- 363 Opportunity / Opened or Initial contact -> Prospecting
- 220 Opportunity / Nurturing -> Qualified
- 140 Opportunity / Proposal sent -> Proposal
- 348 Customer or Churned Customer with an actual close date -> Converted (internal Won)

Unmapped 1,929 rows: New (513), Qualified leads (567), Sales Accepted leads (528), Disqualified (177), Opportunity / Lost (61), Opportunity / Won (83). The dictionary says a won opportunity is not necessarily a converted customer and actual closing date is supplied for conversion. No dates are imputed; dated loss outcomes and targets are unavailable. Source values represent potential value, not invoiced revenue; USD is an explicit assumption from the dollar label. Forecast uses the app's stage weights, not the source probability or a calibrated model. Reference date 2024-09-21 is the latest observed acquisition or conversion date, not a certified export date. Historical overdue flags are illustrative relative to that reference date.

## Dashboard reporting
The workbook Dictionary defines Customer as converted and Churned Customer as a customer who stopped using the product. Actual close date is populated on conversion. Thus both qualify for historical converted potential value, not active customer status or invoiced revenue, and the board labels them separately. Overall: 171 Customer and 177 Churned Customer. Q3 2024: 30 Customer ($57,917) and 46 Churned Customer ($122,708), total $180,625. 
As of the inferred reference date, Q3 has 188 open opportunities, including 168 past expected close. The $93,510.15 weighted overdue value is explicitly flagged at risk and excluded from the indicative forecast. Non-overdue weighted value $6,742.25 plus converted value $180,625 produces $187,367.25. Gross open potential value includes overdue deals. No source target is supplied; user-entered targets are browser-session practice assumptions, never CRM writes. The overdue panel and board share quarter and stage filters.

Q3 2024 gross overdue potential is $434,435 (part of the $476,151 gross open pipeline), distinct from its $93,510.15 weighted at-risk value. The monthly at-risk series is plotted separately from each forecast stack, on the same dollar scale.

The 20 non-overdue Q3 open opportunities total $41,716 gross ($6,742.25 weighted); the on-schedule dashboard panel links to exactly this filtered subset. Since the FP20 source has no dated lost outcomes and the reference date is inferred, stale open records may include deals that were lost but never closed out. Do not characterize all overdue records as definitely lost.
