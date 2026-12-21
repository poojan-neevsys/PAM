# 05 — Technical Requirements (v2)

Requirement IDs: **TR-[area]-[number]**. Target stack: **Java 21, Spring Boot 3, MySQL 8**.

---

## 1. Architecture

**TR-ARC-01 Layers.**

```
Browser (web UI)
   │  HTTPS, JSON
Spring Boot application
   ├─ REST controllers        (one per area: grants, recipients, contacts, reports, payment requests, admin)
   ├─ Services                (business rules: alerts, routing, due dates, decisions, email)
   ├─ Repositories            (Spring Data JPA over the existing MySQL tables)
   ├─ Scheduled jobs          (nightly sync, alert refresh, metrics, reminders, mailbox polling)
   └─ Integration clients     (Upstream API, mailbox, outgoing email, SSO)
MySQL 8  (schema: pam, 192 tables, unchanged structure)
```

**TR-ARC-02 Keep the database structure.** Use `3_Database/pam_mysql_schema.sql` as is, plus the small `3_Database/pam_mysql_schema_addendum.sql` (TR-DAT-07). Do not rename tables or columns. Map JPA entities to the existing names. New tables may be added only where a requirement needs one.

**TR-ARC-03 Read-mostly design.** Most screens are read-only queries over tables filled by the nightly sync. Use read-only transactions and paged queries for grids.

**TR-ARC-04 Front end.** A single-page web app (React suggested) calling the REST API. Shared components: data grid (search, filters, paging, sort, export), alert badge, metric tile with trend, donut chart, trend line chart, tabbed queue, side panel, confirmation pop-up.

**TR-ARC-05 Suggested Spring modules.** Spring Web, Spring Data JPA (Hibernate), Spring Security (SAML 2.0 or OIDC), Spring Scheduler (or Quartz) for jobs, Spring Mail (or Microsoft Graph client) for email, Flyway for schema versioning, Apache POI for Excel export, JUnit 5 for tests.

## 2. Data

**TR-DAT-01 Schema.** `pam_mysql_schema.sql` creates database `pam` with 194 tables (107 foreign keys, 18 unique keys), 2 views and 15 stored procedures. The stored procedures support the old sync; the rebuild should do that work in Java services and may leave the procedures unused.

**TR-DAT-02 Tables in scope.** About 70 tables are used by the in-scope features; they are listed by area in `Data_Dictionary.md`. The remaining tables are an older data model (`GMPA_…`), notes tables (next round) and sandbox tables; leave them in place and unused.

**TR-DAT-03 Key relationships.**

| From | To | Join |
|---|---|---|
| Grant (`UPV2_GRANT`) | PMS summary (`UPV2_PMS_GRANT_SUMMARY`) | `GRANT_PK` (one grant, many document numbers) |
| PMS summary | PMS line items (`UPV2_PMS_GRANT_FCO_LINE`) | `GRANT_DOCNUMBER` |
| Grant | SF-425 reports (`UPV2_PMS_AGENCY_STATUS_FFR`) | `GRANT_PK` |
| Grant | Applications (`UPV2_APPLICATION`) | `GRANT_PK` |
| Grant | Recipient registration (`UPV2_RECIPIENT_REGISTRATION`) | `UPV2_GRANT_UEI.UEI` |
| Grant | Assignments (`UPV2_SBR_GRANTASSIGNMENT`) | `GRANT_PK` |
| Assignment | Contact (`UPV2_SBR_GRANTCONTACT`) | `CONTACT_PK` |
| Grant | Grant program / office / portfolio | Name fields on `UPV2_GRANT` and link tables `UPV2_GRANT_GRANT_PROGRAM`, `UPV2_GRANT_ACF_PROGRAM_OFFICE`, `UPV2_GRANT_OGM_PORTFOLIO` |
| Grant program | Payment Review Inbox | `UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW` / `GMPA_GRANT_PROGRAM_PAYMENT_REVIEW` |
| Payment request (`PAM_WF_PAYMENT_REQUEST`) | Grant | `GRANT_PK`, `GRANT_DOCNUMBER` |
| Payment request | History, emails | `PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY`, `PAM_EMAIL_RECEIVED`, `PAM_EMAIL_SENT` |
| Alert (`GMPA_ALERT`) | Alert type (`GMPA_ALERT_TYPE`) | `ALERT_TYPE_ID` |

**TR-DAT-04 Calculated columns.** Columns named `CALC_…` hold values worked out during the sync (for example `CALC_PMS_STATUS_READABLE`, `CALC_TOTAL_REMAINING`, `CALC_IS_CURRENT_DOC_NUM`, `CALC_ALERT_…`). The rebuild fills them in the sync or alert job using the rules in `03_Business_Rules.md`.

**TR-DAT-05 Seed data.** `pam_mysql_seed_data.sql` loads reference tables (real values, emails masked) and made-up demo records: 40 recipients, 120 grants with PMS summaries and line items, SF-425s, applications, assignments, contacts, 60 payment requests and sample alerts. Also seeds test users (one per role and feature group), groups and settings with test mode on. Load order: schema, addendum, then seed.

**TR-DAT-06 Time zone.** Store timestamps in UTC. Apply business rules and display in US Eastern time.


**TR-DAT-07 Data model and additions.** Use the existing `UPV2_*` tables as the data model. In Appian, some screens read grant, recipient, PMS, SF-425, application and reference data from records Appian syncs straight from Upstream; the existing tables hold the same fields, mostly under the same names (mapping: `3_Database/Column_Mapping_and_Additions.md`). `pam_mysql_schema_addendum.sql` adds only `UPV2_GRANT.FUNDING_OPPORTUNITY_NUMBER`, `UPV2_PMS_GRANT_SUMMARY.GRANT_DELIMITED_COUNT`, and six tables for things Appian keeps internally: users, groups, user-group links, saved filters, grid column choices and settings. Calculated values (days since project start, first/last budget period, new grant, assignment status) are computed in views or services per `03_Business_Rules.md`.

**TR-DAT-08 Alerts storage.** Store active alerts in `GMPA_ALERT` (one row per alert, `ALERT_TYPE_ID` → `GMPA_ALERT_TYPE`). Appian also writes per-record alert tags to the `UPV2_SBR_*_Z` tables and `CALC_ALERT_*` columns; the rebuild may fill those too but screens can read `GMPA_ALERT` alone.

**TR-DAT-09 Live data later.** For the POC all data is masked or made up. For a production build, the nightly job must load these tables from Upstream (TR-JOB-01), since the older Appian database sync that filled them may no longer run.

## 3. Scheduled jobs

**TR-JOB-01 Nightly data sync from Upstream.** A chain of jobs pulls each object from the Upstream API and replaces the matching PAM table. Upstream sends a full refresh, so each job loads into a staging area, validates, then swaps, so a failed run never leaves a half-loaded table.

| Order | Time (ET) | Upstream object (API name) | PAM table |
|---|---|---|---|
| 1 | 11:00 PM | (PAM reference: states, regions, Payment Review Inboxes) | `UPV2_ADMIN_REF_STATE`, `UPV2_ADMIN_REF_REGION`, `UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW` |
| 2 | 12:00 AM | AdminAcfProgram | `UPV2_ADMIN_ACF_PROGRAM_OFFICE` (+ CFDA and portfolio links) |
| 2 | 12:00 AM | AdminGrantProgram | `UPV2_ADMIN_GRANT_PROGRAM` (+ CFDA links) |
| 2 | 12:00 AM | AdminOgmPortfolio | `UPV2_ADMIN_OGM_PORTFOLIO` |
| 2 | 12:00 AM | AuditCatalogueOfFederalDomesticAssistanceCfda | `UPV2_ADMIN_CFDA` |
| 2 | 12:00 AM | Grant | `UPV2_GRANT`, `UPV2_GRANT_UEI`, program/office/portfolio links |
| 3 | 12:30 AM | PmsGrantSummaryReport | `UPV2_PMS_GRANT_SUMMARY` (+ CAN and subaccount links) |
| 3 | 12:30 AM | PmsGrantFcoLine | `UPV2_PMS_GRANT_FCO_LINE` |
| 3 | 12:30 AM | PmsAgencyStatusReport | `UPV2_PMS_AGENCY_STATUS_FFR` |
| 3 | 12:30 AM | RecipientOrganization, RecipientDetail, grants entity registration | `UPV2_RECIPIENT_ORGANIZATION`, `UPV2_RECIPIENT_DETAIL`, `UPV2_RECIPIENT_REGISTRATION` |
| 4 | 12:45 AM | GrantAssignment, then GrantContact | `UPV2_SBR_GRANTASSIGNMENT`, `UPV2_SBR_GRANTCONTACT` (+ UEI and other-name links) |
| 5 | 1:00 AM | Application (and funding memo, award action) | `UPV2_APPLICATION` (+ review and workflow history) |
| 6 | 2:00 AM | (PAM) Refresh alerts and events | `GMPA_ALERT`, `UPV2_SBR_…_Z` tag tables, `UPV2_LOG_AUDIT` |
| 7 | 3:00 AM | (PAM) Write alert and event history | `…_Z_EVENT_HISTORY` tables, `PAM_EVENT_HISTORY` |

Each job writes a row to `UPV2_LOG_DATASYNC` with start time, end time, status and record counts. Assignments edited in PAM (`IS_MANUALLY_DEFINED = 1`) must survive the nightly refresh.

**TR-JOB-02 Alert refresh.** After the sync, recalculate every alert (BR-ALR-…), update active alerts, and record raised and cleared events.

**TR-JOB-03 Metrics snapshots.** About 6:15 AM ET: store daily counts per alert metric (`GMPA_METRIC`). 5:30 to 6:00 AM ET: capture logins, site and record usage, and user management events into `NEXUS_USER_LOGIN`, `NEXUS_USER_ACTIVITY`, `NEXUS_USER_MANAGEMENT`; refresh `NEXUS_USER_LICENSE` at midnight.

**TR-JOB-04 Account reminders.** 5:00 AM ET (45-day) and 5:15 AM ET (30-day): inactivity emails (FR-MET-02); switch off in Production.

**TR-JOB-05 Payment request notifications.** Daily at 8:00 AM ET: Pending Action and Overdue emails (FR-MPA-14, BR-MPA-50, PF-04).

**TR-JOB-06 Mailbox polling.** Every few minutes: read new PMS payment request emails (TR-INT-03).

**TR-JOB-07 Job control.** Every job can be turned on or off and re-run by an admin, is safe to run twice, and never overlaps itself.

## 4. Integrations

**TR-INT-01 Single sign-on.** HHS AMS SSO with PIV. Spring Security with SAML 2.0 or OIDC. Map the signed-in identity (email) to a PAM user and its groups.

**TR-INT-02 Upstream (Palantir Foundry) read API.** REST (OpenAPI) with OAuth 2.0 client credentials. Results are paged with a next-page token; the client must follow the token until all pages are read. Base URL, client ID and secret are configuration. For the prototype, the sync can read the same objects from files or from the seed data instead of the live API.

**TR-INT-03 Inbound PMS email.** PMS sends payment request emails to a PAM shared mailbox. PAM reads new messages (Microsoft Graph or IMAP), parses each into a payment request (FR-MPA-01), stores the original message, and marks it processed. PAM also accepts decision replies by email from reviewers ("decision via email"), recording the decision source as email. Parsing rules, patterns and lookups are in BR-MPA-60 to 66 (from `PAM_RULE_parseDataFromEmailBody`). Example PMS text: "[Recipient] has requested $27,565.36 from subaccount 02XX01234503 document number 02XX01234503. The funds have expired and approval to pay is required. Approval must be received within three (3) business days or the payment request will be rejected." Decision replies go to a separate decision mailbox and are parsed per BR-MPA-33.

**TR-INT-04 Outbound email.** SMTP or Microsoft Graph, sent from the PAM mailbox. Used for: payment request decisions to PMS, reminders to owners, emails to recipients from Send Email, and account reminders. Every message is logged before it is sent and retried on failure.

**TR-INT-05 Upstream writeback (switch off).** PAM can send contact and assignment changes to Upstream (objects WritebackGrantContact and WritebackGrantAssignment), with errors logged to `UPV2_ADMIN_WRITEBACK_ERROR_LOG`. In this build, save changes to the PAM database only, and keep the Upstream call behind a configuration switch that is **off**.

**TR-INT-06 Email test mode.** Settings `pam.mpa.testMode` / `pam.mpa.testRecipients` for MPA email and `pam.email.testMode` for user-sent email (`10`). When test mode is on, every outgoing email is sent only to the test recipients, with the intended recipients listed at the top of the body. Default **on**; production turns it off. (Appian: `PAM_BOOL_IS_MPA_TEST_MODE_EMAILING`, `PAM_TEXT_MPA_TEST_EMAILS`)

**TR-INT-07 External links.** Quick links and the USASpending link per grant (`UPV2_GRANT.USASPENDING_URL`) open in a new tab.

## 5. API outline

All endpoints return JSON, require a signed-in user, and page with `page` and `size` (default 20). List endpoints accept the filters named for their page in `02_Functional_Requirements.md`, plus `q` (keyword) and `sort`.

| Area | Method and route | Purpose |
|---|---|---|
| Home | `GET /api/home/summary` | Counts and alert cards for the user's grants |
| | `GET /api/home/grants`, `GET /api/home/payment-requests` | My Assigned Grants; My Assigned Payment Requests |
| Grants | `GET /api/grants`, `GET /api/grants/metrics` | Grants grid; tiles and obligation chart |
| | `GET /api/grants/{grantPk}` | Header, summary, recipient summary, alerts |
| | `GET /api/grants/{grantPk}/financial-summary?scope=active|all` | By document number |
| | `GET /api/grants/{grantPk}/sf425s`, `/applications`, `/contacts`, `/history` | Detail sections |
| Recipients | `GET /api/recipients`, `/api/recipients/metrics`, `/api/recipients/{uei}`, `/{uei}/grants`, `/{uei}/contacts`, `/{uei}/history` | List and detail |
| Contacts | `GET /api/contacts/by-grant`, `/by-recipient`, `/by-contact`, `/api/contacts/{contactPk}` | Three views and detail |
| | `POST /api/contacts`, `PUT /api/contacts/{contactPk}` | Add or edit a recipient contact |
| Assignments | `POST /api/assignments/bulk` | Edit grantor assignments for MGM grants |
| Reports | `GET /api/reports/{name}` and `/api/reports/{name}/metrics` | name = assignments, carryover, closeout, drawdown, paa, ncc, sf425, payment-requests, uei, new-recipient |
| Payment requests | `GET /api/payment-requests?tab=active|needs-routing|overdue|due-soon|archive`, `GET /api/payment-requests/counts` | Queue and tab counts |
| | `GET /api/payment-requests/{id}` | Detail with emails and history |
| | `POST /api/payment-requests/{id}/update` | Request reason and amount |
| | `POST /api/payment-requests/{id}/route` | Update routing |
| | `POST /api/payment-requests/{id}/decision` | `{ type: Approve | Reject | Cancel | ReturnOfFunds, reason, returnOption, note }` |
| | `POST /api/payment-requests/ingest` | Create from a parsed email (used by the mailbox job and for testing) |
| Email | `GET /api/email/templates?grantPk=…|uei=…`, `POST /api/email/send` | Templates for a record; send |
| Lookups | `GET /api/lookups/{name}` | Portfolios, regions, states, grant programs, program offices, alert types, request reasons, roles |
| Export | `GET /api/{list}/export` | Excel export of the current filter |
| Admin | `GET/POST/PUT /api/admin/payment-review-inboxes`, `GET /api/admin/sync-jobs`, `POST /api/admin/sync-jobs/{name}/run`, `GET /api/admin/metrics/users`, `GET/POST /api/admin/users` | Administration |

## 6. Reference implementation

A working Spring Boot slice of the payment approval workflow is included at `1_Requirements/Reference_Code/PAM_MPA_POC_Java.zip`. It shows the routing rule (including skipping inactive inboxes), the 8 PM ET due-date rule with unit tests, the four decision types with the exact Return of Funds wording, the event history, and a React queue and detail screen. It uses simplified tables; the full build should map to the real tables in this package.

## 7. Appian to Java map

| Appian object type | In the rebuild |
|---|---|
| Record types (`UPV2 …`, `PAM …`) | JPA entities and repositories |
| Expression rules (`UPV2_CALC_…`, `UPV2_FINALIZE_…`) | Service methods with unit tests |
| Process models (`PAM Payment Approval …`, `UPV2 DataSync …`) | Services and scheduled jobs |
| Interfaces (`PAM_DASH_…`, `PAM_FRM_…`, `PAM_SCT_…`) | Web pages, forms and components |
| Constants (`PAM_TEXT_…`, `PAM_ARRAY_…`, `PAM_BOOL_…`) | Configuration properties or reference tables |
| Connected systems and integrations (Upstream OpenAPI, OAuth 2.0) | Integration clients |
| Groups | Roles in Spring Security |


## 8. Appian process models covered

| Appian process model | Rebuild component | Requirement |
|---|---|---|
| PAM Payment Approval Request Email Receiver | Mail listener + intake service | FR-MPA-01, PF-01 |
| PAM Payment Approval Upstream Ingest Ad Hoc | On-demand grant loader | FR-MPA-01 AC6 |
| PAM Payment Approval Routing | Routing service | FR-MPA-02, PF-02 |
| PAM Update Payment Request / PAM_FRM_UpdateRoutingInfo | Update request / routing endpoints | FR-MPA-06/07 |
| PAM Payment Approval Decision (+ with Form) | Decision service | FR-MPA-08/09 |
| PAM Payment Approval Email Decision | Decision mail listener | FR-MPA-13, PF-03 |
| PAM Cancel Payment Request | Cancel endpoint | FR-MPA-10 |
| PAM Payment Approval Return of Funds | Return of Funds endpoint | FR-MPA-11 |
| PAM Payment Approval Trigger Daily Notifications, Send Reminder Emails, Send Overdue Emails | Daily notification job | FR-MPA-14, PF-04 |
| PAM Add / Update Payment Review Inbox | Inbox admin endpoints | FR-MGT-08, PF-07 |
| PAM Send Email | Send email endpoint | FR-EML-01 |
| PAM Add or Edit Assignments, UPV2 DataSync Writeback Grant Assignment | Assignment edit + writeback (off) | FR-ASG-01 |
| PAM Add Contact to Grant, PAM Associate Grants to Contact, PAM Add or Edit Recipient Contact Writeback | Contact endpoints (off) | FR-CON-05/06 |
| UPV2 Launch DataSync * / UPV2 DataSync * | Nightly load jobs | TR-JOB-01 |
| UPV2 Refresh Alerts and Events, UPV2 DataSync Finalize | Alert refresh job | FR-ALR-01, PF-09 |
| GMPA Capture Alerts Metrics; NEXUS Capture SysLog for Login Logout / Sites Usage / Records Usage / User Management | Metrics and usage jobs | FR-ALR-03, FR-MET-01 |
| GMPA Send Email Acct Disable Reminder 30 / 45 | Inactivity job (off) | FR-MET-02 |
| PAM notes process models (Add/Edit/Delete/Follow Up/Mark Complete, Add Notes to Selected Grants/Recipient) | Not built (Notes out of scope) | — |
| GMPA Send Bulk Emails From Excel Upload / DEI | Not built (retired one-time campaign) **[Confirm]** | — |
