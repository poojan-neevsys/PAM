# 12 — Feature Inventory and Traceability

Every feature PAM has today, where it is required in this package, and where it was found. Sources: **AX** = Appian export (interfaces, rules, constants, process models, record types, site); **REG** = regression test scripts R13–R16 and R17–R20 additions; **UG** = User Guide; **AG** = Admin Guide; **JA** = MPA job aid (R20); **RN19/RN20** = release notes; **TS** = Jira test scripts (GC numbers); **SP** = sprint overviews; **KT** = knowledge-transfer and demo recordings; **SS** = screenshots / UI inventory; **DB** = database export.

Status: **Live** = in Production today; **Off** = built but switched off in Production; **Out** = out of scope this round.

| # | Feature | Status | Requirement | Sources |
|---|---|---|---|---|
| 1 | PIV / SSO sign-in | Live | FR-GEN-01 | UG, AG |
| 2 | Top navigation with Home and Reports menus, Management for OGM Tech | Live | FR-GEN-02 | AX site, SS |
| 3 | Same-tab internal links; new-tab external links | Live | FR-GEN-03 | RN20 |
| 4 | Alert tags with colors and display order | Live | FR-GEN-04, BR-ALR-01–03 | AX `PAM_RULE_sortAlerts`, `getAlertColors`; TS GC-2604, GC-2241 |
| 5 | Trend tiles "vs. 30 days ago" (80 for UEI) | Live | FR-GEN-05, BR-MET-01 | RN20, REG |
| 6 | Chart tooltips and click-to-filter | Live | FR-GEN-06 | REG |
| 7 | Grant Program / Program Office / Portfolio record pages | Live | FR-GEN-09 | REG (Depricated sheet), AX `GMPA_DASH_*_Summary` |
| 8 | Keyword search on every grid | Live | FR-GRID-01 | REG, UG |
| 9 | Multi-select filters with defaults; Clear Filters | Live | FR-GRID-02 | REG |
| 10 | Paging with total count and rows-per-page | Live | FR-GRID-03 | REG |
| 11 | Load More up to 500 rows | Live | FR-GRID-03 | REG |
| 12 | Sortable columns | Live | FR-GRID-04 | TS GC-2593 |
| 13 | Show/Select Grid Columns (Select All / Default) | Live | FR-GRID-05 | REG |
| 14 | Role columns GMS→GMO→PO→PAO→AO→PI/PD | Live | FR-GRID-07, BR-GEN-07 | TS GC-2747, GC-2786 |
| 15 | Saved filters: save, apply, default, star, delete | Live | FR-FLT-01–06 | REG, UG, KT demo |
| 16 | Export to Excel | Live | FR-EXP-01 | REG, SS, AX `PAM_RULE_ExportGrid_to_Excel` |
| 17 | Home: My Assigned Payment Requests | Live | FR-HOME-02 | REG MPA, JA, TS GC-2593 |
| 18 | Home: Grant Progress (Last 30 Days) | Live | FR-HOME-03 | REG |
| 19 | Home: alert cards | Live | FR-HOME-04 | REG, UG |
| 20 | Home: My Assigned Grants | Live | FR-HOME-05 | UG, SS |
| 21 | Home: Quick Links | Live | FR-HOME-06 | UG, AX |
| 22 | Home: My PAM Activity | Live | FR-HOME-07 | UG, AX `GMPA_SCT_My_PAM_Activity` |
| 23 | Grants tiles | Live | FR-GRT-01 | UG, SS |
| 24 | Grant Obligation Period chart | Live | FR-GRT-02 | UG, SS |
| 25 | Grants grid with default status filter | Live | FR-GRT-03 | REG, SS |
| 26 | Grant Detail summary card (12 fields) | Live | FR-GDP-03 | REG, KT demo |
| 27 | Grant Detail payment request alert cards | Live | FR-GDP-04 | REG |
| 28 | Grant Detail right rail (alerts, primary assignments, recipient, UEI, recent activity) | Live | FR-GDP-05 | REG, UG |
| 29 | Financial Summary Active/All + one line per grant | Live | FR-GDP-06 | REG, RN20, TS GC-2700 |
| 30 | Financial Reports (SF-425) | Live | FR-GDP-07 | REG, UG |
| 31 | PAA and NCC tables | Live | FR-GDP-08/09 | REG, KT demo |
| 32 | Grant Contacts tab (primary cards, upcoming/expired, associations) | Live | FR-GDP-10 | REG |
| 33 | Grant History tab with filters and View Email | Live | FR-GDP-11 | REG, UG |
| 34 | Recipients tiles, charts, Active/All | Live | FR-REC-01/02 | REG, UG, SS |
| 35 | Recipient Detail (summary, related grants, alerts, UEI, activity) | Live | FR-REC-03 | REG, UG |
| 36 | Recipient Contacts and History tabs | Live | FR-REC-04/05 | REG, UG |
| 37 | Contacts By Grant with Assignments pop-out and export | Live | FR-CON-01 | REG, SS, TS GC-2747 |
| 38 | Contacts By Recipient with expand | Live | FR-CON-02 | REG, RN19 |
| 39 | Contacts By Contact, Active/All, stats and source donut | Live | FR-CON-03 | REG, UG, SS |
| 40 | Contact Detail (recipient and grantor) | Live | FR-CON-04/04b | REG, UG |
| 41 | Add Recipient Contact (incl. Recipient Portal checkbox, roles) | Off | FR-CON-05 | RN19, SP 10.4/11.1, TS GC-2780 |
| 42 | Edit Recipient Contact (Comment-only for non-PAM) | Off | FR-CON-06 | REG, SP 11.1 |
| 43 | Assignment Alerts report | Live | FR-RPT-01 | UG, AX site |
| 44 | Carryover Alerts report | Live | FR-RPT-02 | SS, REG |
| 45 | Closeout Alerts report | Live | FR-RPT-03 | SS |
| 46 | Drawdown Alerts report (PO/PAO filters) | Live | FR-RPT-04 | SS, TS GC-2786 |
| 47 | Amendment (PAA) report ("Metrics") | Live | FR-RPT-05 | TS GC-2823, UG |
| 48 | NCC report | Live | FR-RPT-06 | TS GC-2823, SS |
| 49 | SF-425 report | Live | FR-RPT-07 | UG, SS |
| 50 | Payment Request Alerts report with Decision By/On filters | Live | FR-RPT-08 | TS GC-2698, SS |
| 51 | Recipient Alerts (UEI default + New Recipient) | Live | FR-RPT-09 | SP 10.4 GC-3089, TS GC-2647 |
| 52 | MPA intake from PMS email + parsing | Live | FR-MPA-01, BR-MPA-60–66 | AX PM + `PAM_RULE_parseDataFromEmailBody` |
| 53 | On-demand grant load from Upstream | Live | FR-MPA-01 AC6 | AX PM, SP 10.5 GC-3150 |
| 54 | Automatic routing (assignments + inboxes) | Live | FR-MPA-02, BR-MPA-10–14 | AX PM, JA, RN19 |
| 55 | Needs-routing email to dead-letter mailbox | Live | FR-MPA-02 AC3 | AX |
| 56 | Payment Requests queue with tabs and counts | Live | FR-MPA-03 | JA, REG, RN20 |
| 57 | Payment Request Detail (tracker, summary, owners, financials, original email, Emails, History) | Live | FR-MPA-04 | JA, REG |
| 58 | Actions by state; Cancel only when overdue | Live | FR-MPA-05 | RN20, JA |
| 59 | Update Request (Other 2–32) | Live | FR-MPA-06 | REG, TS GC-2177 |
| 60 | Update Routing (doc number or subaccount+payee, owners) | Live | FR-MPA-07 | REG, JA |
| 61 | Approve / Reject / Cancel with reasons | Live | FR-MPA-08–10 | JA, RN19, AX forms |
| 62 | Confirm Return of Funds (two options, Action Required) | Live | FR-MPA-11 | RN20, JA |
| 63 | Banners | Live | FR-MPA-12 | AX, RN20 |
| 64 | Decision by email reply; first decision wins | Live | FR-MPA-13 | REG, AX PM |
| 65 | Daily Pending Action and Overdue emails | Live | FR-MPA-14 | KT test session, AX PM, sample email |
| 66 | PmtReq alert tags | Live | FR-MPA-15 | AX record type |
| 67 | MPA test mode | Live (non-prod) | FR-MPA-16 | AX constants |
| 68 | Decision source recorded | Live | BR-MPA-29 | RN20 |
| 69 | Decision amount snapshot | Live | BR-MPA-06 | AX PM |
| 70 | Send Email with templates, To/CC pickers, BCC, signature | Live | FR-EML-01 | REG, UG, AX |
| 71 | Edit Grantor Assignment (Change/Keep/Remove) | Off | FR-ASG-01 | REG, UG, SP 11.1 |
| 72 | Nightly alert refresh and events | Live | FR-ALR-01, PF-09 | AX PM `UPV2 Refresh Alerts and Events` |
| 73 | Daily alert and MPA metrics | Live | FR-ALR-03, BR-MET-06 | AX, TS GC-2476 |
| 74 | Event history | Live | FR-HIS-01 | AX, DB |
| 75 | Management: Alert Metrics | Live | FR-MGT-01 | REG, AX site |
| 76 | Management: User Metrics + 4 grids | Live | FR-MGT-02–06 | REG, RN20 |
| 77 | Management: Combined Metrics | Live | FR-MGT-07 | AX site |
| 78 | Management: Payment Review Inboxes | Live | FR-MGT-08 | REG GC-2431, AX |
| 79 | Usage capture jobs | Live | FR-MET-01 | AG, schedule |
| 80 | Account inactivity emails | Off | FR-MET-02 | AG, AX |
| 81 | User and group administration | Live (Appian admin) | FR-ADM-01 | AG |
| 82 | Settings / feature switches | Live (constants) | FR-ADM-02 | AX |
| 83 | Data load monitor | Live (Appian admin) | FR-ADM-04 | AX `UPV2_LOG_DATASYNC` |
| 84 | Nightly Upstream load | Live | FR-JOB-01, TR-JOB-01 | schedule, AX |
| 85 | Notes (grant, recipient, payment request, Notes report, bulk add) | Out | — | AX, REG |
| 86 | Grant Restrictions | Out (new) | — | BRD |
| 87 | Tasks tab (old) | Retired | — | REG Depricated |
| 88 | Bulk email from Excel upload (one-time admin campaign) | Retired **[Confirm]** | — | AX PMs |
| 89 | Upstream writeback of contacts and assignments | Off | TR-INT-05 | SP 11.1/11.2 |
| 90 | Future: email templates for closeout/NCC, bulk send (GC-3028) | Not built | — | design notes |

## Coverage check against the regression script

| Regression sheet | Covered by |
|---|---|
| Home | FR-HOME, FR-GRID, FR-FLT |
| Alerts | FR-GEN-04, BR-ALR |
| Grants (list, detail, contacts, history, send email, edit assignment) | FR-GRT, FR-GDP, FR-EML, FR-ASG |
| Contacts (three views, contact detail, add/edit) | FR-CON |
| Reports | FR-RPT |
| Recipients | FR-REC |
| MPA (queue, detail, 7 workflows, R14–R16 additions) | FR-MPA, BR-MPA, PF-01–05, PF-08 |
| SysAdmins / Management | FR-MGT |
| Depricated | FR-GEN-09 (record pages); Tasks retired |
