# PAM - Non-functional, technical and acceptance requirements - requirements (Baseline v2, December 6, 2026)

## Background

PAM (Post-Award Manager) supports the Administration for Children and Families (ACF) Office of Grants Management (OGM). It consolidates grant data from GrantSolutions, PMS and SAM.gov, raises alerts, and lets staff decide payment requests, email recipients and update grant assignments. This pack is part of the requirements for rebuilding PAM without Appian, preserving its functional behavior, role permissions, data semantics and key interfaces. Target: Angular single-page UI, Java 21 / Spring Boot 3 services, MySQL 8, keeping the existing schema plus the documented additions.

In scope: Home, Grants, Grant Detail, Recipients, Contacts, reports, payment approvals (MPA), email, assignment and contact changes behind production-off switches, shared grids, alerts, metrics, Management, administration and the nightly data refresh.

Test boundary: synthetic or masked data only; test-mode email and stubs for SSO, Upstream and PMS; no live PMS decisions or agency writes. Items marked [Confirm], known defects and open decisions (D-0NN) stay visible for review; they are not approved answers.

Source: PAM source package, Baseline v2, December 6, 2026 (user_story folder). Requirement IDs are the source IDs. IDs assigned in this document: PERM-nn (rows of the 07 role and permission matrix) and TPL-nn (08 email template bodies). NFR-MNT-04.2 and NFR-MNT-05.2 stand for the RTM trace keys NFR-MNT-04#2 and NFR-MNT-05#2. Not supplied to nStory: 13_User_Stories.md (withheld fallback backlog).

Packs: PAM_01_Payment_Approvals.md (Manage Payment Approvals (MPA), 98 requirements); PAM_02_Shared_UI.md (Shared behavior, grids, saved filters and export, 41 requirements); PAM_03_Home_Grants_Recipients.md (Home, Grants, Grant Detail and Recipients, 46 requirements); PAM_04_Contacts_Assignments_Email.md (Contacts, assignments, email and history, 51 requirements); PAM_05_Reports_Alerts.md (Reports and alerts, 44 requirements); PAM_06_Management_Admin_Jobs.md (Management, metrics, administration and scheduled processing, 42 requirements); PAM_07_NonFunctional_Technical.md (Non-functional, technical and acceptance requirements, 81 requirements); PAM_00_All.md (all 403).

## Non-functional requirements: Security

- NFR-SEC-01: PAM shall meet this non-functional requirement: Authentication: Users sign in through HHS single sign-on (HHS AMS) with a PIV card. PAM does not store passwords. The build must support SAML 2.0 or OpenID Connect so it can connect to the HHS identity provider. For the prototype, a simple login with test users is acceptable behind a configuration switch.
- NFR-SEC-02: PAM shall meet this non-functional requirement: Authorization: Access is by group (role, portfolio, feature and system groups), checked on the server for every page and action. The full matrix is in 07_Roles_and_Permissions.md. Read-only pages are open to every signed-in user; the payment request queue, Management tab, inbox changes, user metrics and administration are limited to their groups.
- NFR-SEC-03: PAM shall meet this non-functional requirement: Sessions end after 15 minutes of inactivity [Confirm], with a warning before sign-out.
- NFR-SEC-04: PAM shall meet this non-functional requirement: Data in transit and at rest: HTTPS (TLS 1.2 or higher) for all traffic. Database and backups encrypted at rest. FIPS 140-validated encryption modules where the hosting platform offers them.
- NFR-SEC-05: PAM shall meet this non-functional requirement: Secrets: No passwords, API keys or tokens in source code or configuration files in the repository. Use environment variables or a secrets manager. The Upstream OAuth client secret and the mailbox credentials are secrets.
- NFR-SEC-06: PAM shall meet this non-functional requirement: Federal compliance: PAM currently holds an Authority to Operate (ATO, granted August 9, 2024) on the Appian platform. A rebuilt system needs its own ATO. Design to NIST SP 800-53 moderate baseline controls, and host on a FedRAMP-authorized cloud.
  - Open decision D-013 (High, Volume, ATO and environment): Masked 40k dataset and rebuilt-system authorization not supplied; current Appian ATO is not transferable. Raise a question; do not decide.
- NFR-SEC-07: PAM shall meet this non-functional requirement: Personal data: PAM stores names, work emails and phone numbers of ACF staff and recipient contacts. No Social Security numbers or bank details. Payment Request IDs are masked in any document or screenshot shared outside the team.
- NFR-SEC-08: PAM shall meet this non-functional requirement: Input safety: Protect against the OWASP Top 10: parameterized queries, output encoding, CSRF protection on state-changing requests, and sanitized rich-text email bodies.
- NFR-SEC-09: PAM shall meet this non-functional requirement: Non-production email safety: In every non-production environment, all outgoing email goes to a fixed test address list (TR-INT-06). Real recipient or government addresses must never receive email from a test system.

## Non-functional requirements: Audit and history

- NFR-AUD-01: PAM shall meet this non-functional requirement: Every user action that changes data writes a history event with user, time, record, old value and new value: payment request received, routed, updated, decided; email sent; assignment edited; contact added or edited; Payment Review Inbox changed.
- NFR-AUD-02: PAM shall meet this non-functional requirement: Every email sent or received by PAM is stored with its full content and linked to the record it concerns.
- NFR-AUD-03: PAM shall meet this non-functional requirement: Sign-ins, sign-outs and page visits are captured for user metrics:
- NFR-AUD-04: PAM shall meet this non-functional requirement: History and email logs cannot be edited or deleted by users:
- NFR-AUD-05: PAM shall meet this non-functional requirement: Retention: Keep payment request records, decisions, emails and history for at least 6 years [Confirm] against ACF's records schedule.

## Non-functional requirements: Performance and capacity

- NFR-PRF-01: PAM shall meet this non-functional requirement: List pages return the first page within 3 seconds at current volume: Detail pages load within 3 seconds.
- NFR-PRF-02: PAM shall meet this non-functional requirement: Volume: About 42,000 grants today, up to about 65,000; a few hundred thousand rows in the largest tables (PMS line items, applications, history). About 3,100 CFDA rows, 340 grant programs, 14 program offices, 5 portfolios.
- NFR-PRF-03: PAM shall meet this non-functional requirement: Users: A few hundred named users; tens of concurrent users.
- NFR-PRF-04: PAM shall meet this non-functional requirement: Nightly sync: The full nightly refresh from Upstream, including alert recalculation, finishes before 6:00 AM ET.
  - Open decision D-014 (High, Nightly job sequencing): Load runs until about 3 AM; alert job nominally about 2 AM but must follow load. Raise a question; do not decide.
- NFR-PRF-05: PAM shall meet this non-functional requirement: Paging: All grids page on the server and show an exact total count (FR-GRID-03). "Load More" lists stop at 500 rows.
- NFR-PRF-06: PAM shall meet this non-functional requirement: Exporting a filtered grid of up to 65,000 rows to Excel completes within 30 seconds.
  - Open decision D-001 (High, Export cap vs performance): FR says 10,000 (confirm), NFR tests 65,000 rows in 30 seconds. Raise a question; do not decide.

## Non-functional requirements: Availability and recovery

- NFR-AVL-01: PAM shall meet this non-functional requirement: Available during business hours, 7:00 AM to 8:00 PM ET, Monday to Friday, at 99.5% [Confirm]. The 8:00 PM ET payment request deadline means evening availability matters.
- NFR-AVL-02: PAM shall meet this non-functional requirement: Planned maintenance happens outside business hours and is announced:
- NFR-AVL-03: PAM shall meet this non-functional requirement: Backups: Daily database backups; restore tested. Recovery point 24 hours, recovery time 8 hours [Confirm].
- NFR-AVL-04: PAM shall meet this non-functional requirement: Sync failure: If a nightly sync job fails, PAM keeps showing the last good data, records the failure in the sync log, and alerts the support team. A job can be re-run without duplicating data.
- NFR-AVL-05: PAM shall meet this non-functional requirement: Email failure: If an email cannot be sent, the action is not lost: the decision is saved, the failed email is queued for retry, and the failure is logged.

## Non-functional requirements: Usability and accessibility

- NFR-USE-01: PAM shall meet this non-functional requirement: Section 508: Meet Section 508 and WCAG 2.1 AA: keyboard access, visible focus, labels on all inputs, color contrast, and no information carried by color alone (alert badges carry text as well as color).
- NFR-USE-02: PAM shall meet this non-functional requirement: Browsers: Current Microsoft Edge and Google Chrome on Windows. Usable on a laptop screen (1366 × 768) without horizontal scrolling on the main pages.
- NFR-USE-03: PAM shall meet this non-functional requirement: Look and feel: The first build matches the current PAM screens in 2_UI_Screens/: navy header, alert badge colors from GMPA_ALERT_TYPE, tiles and donut charts on report pages. Follow the U.S. Web Design System where a choice is open.
- NFR-USE-04: PAM shall meet this non-functional requirement: Consistency: The same grid, filter, badge and tile components are used on every page (FR-GEN-03 to 06).
- NFR-USE-05: PAM shall meet this non-functional requirement: Dates and money: Dates display as M/D/YYYY; date-times in US Eastern time with "ET". Money as US dollars with thousands separators and cents (for example $44,000.00).
- NFR-USE-06: PAM shall meet this non-functional requirement: Wording: Use "report" and "report views", not "dashboard", in user-facing text.

## Non-functional requirements: Maintainability and operations

- NFR-MNT-01: PAM shall meet this non-functional requirement: Environments: Development, Test and Production, with configuration (not code) deciding environment behavior.
- NFR-MNT-02: PAM shall meet this non-functional requirement: Configuration over code: Alert colors and order, email templates, request reasons, Payment Review Inboxes and reference lists are data in tables, not hard-coded.
- NFR-MNT-03: PAM shall meet this non-functional requirement: Logging and monitoring: Structured application logs; health check endpoint; alerts to the support team on sync failure, email failure and repeated errors.
- NFR-MNT-04: PAM shall meet this non-functional requirement: Automated tests: Unit tests for every business rule in 03_Business_Rules.md (especially alert thresholds and the payment request due-date rule, using the examples given), and end-to-end tests for the payment approval workflow.
  - Open decision D-006 (High, Duplicate NFR identifiers): Each ID appears twice for different topics. Raise a question; do not decide.
- NFR-MNT-05: PAM shall meet this non-functional requirement: Deployment: Automated build and deployment pipeline with a rollback path. Database changes are scripted and versioned (for example Flyway or Liquibase).
  - Open decision D-006 (High, Duplicate NFR identifiers): Each ID appears twice for different topics. Raise a question; do not decide.
- NFR-MNT-06: PAM shall meet this non-functional requirement: No vendor lock-in: Open-source frameworks and libraries only; no per-user licensing.
- NFR-MNT-04.2: PAM shall meet this non-functional requirement: Feature switches: Contact edit, assignment edit, Upstream writeback, inactivity emails, MPA processing and test modes are runtime settings (10_Pick_Lists_and_Settings.md), changeable by an administrator without a deployment, and every change is audited.
  - Target note: Duplicate source ID; suffix is a package trace key only.
  - Source ID NFR-MNT-04 is used twice in the source (decision D-006); RTM trace key NFR-MNT-04#2
  - Open decision D-006 (High, Duplicate NFR identifiers): Each ID appears twice for different topics. Raise a question; do not decide.
- NFR-MNT-05.2: PAM shall meet this non-functional requirement: Startup safety check: Outside Production the application refuses to start if MPA or email test mode is off.
  - Target note: Duplicate source ID; suffix is a package trace key only.
  - Source ID NFR-MNT-05 is used twice in the source (decision D-006); RTM trace key NFR-MNT-05#2
  - Open decision D-006 (High, Duplicate NFR identifiers): Each ID appears twice for different topics. Raise a question; do not decide.
- NFR-USE-07: PAM shall meet this non-functional requirement: Auto-refresh: The payment request queue refreshes its counts and rows about every 30 seconds after activity without losing filters or scroll position.

## Technical requirements: Architecture

- TR-ARC-01: PAM shall meet this technical requirement: Layers: Browser (web UI) │ HTTPS, JSON Spring Boot application ├─ REST controllers (one per area: grants, recipients, contacts, reports, payment requests, admin) ├─ Services (business rules: alerts, routing, due dates, decisions, email) ├─ Repositories (Spring Data JPA over the existing MySQL tables) ├─ Scheduled jobs (nightly sync, alert refresh, metrics, reminders, mailbox polling) └─ Integration clients (Upstream API, mailbox, outgoing email, SSO) MySQL 8 (schema: pam, 192 tables, unchanged structure)
  - Open decision D-010 (Medium, Schema count and procedure compatibility): Architecture diagram says 192 tables; data section says 194. SQL originated in MariaDB and procedures need review. Raise a question; do not decide.
- TR-ARC-02: PAM shall meet this technical requirement: Keep the database structure: Use 3_Database/pam_mysql_schema.sql as is, plus the small 3_Database/pam_mysql_schema_addendum.sql (TR-DAT-07). Do not rename tables or columns. Map JPA entities to the existing names. New tables may be added only where a requirement needs one.
- TR-ARC-03: PAM shall meet this technical requirement: Read-mostly design: Most screens are read-only queries over tables filled by the nightly sync. Use read-only transactions and paged queries for grids.
- TR-ARC-04: PAM shall meet this technical requirement: Front end: A single-page web app (React suggested) calling the REST API. Shared components: data grid (search, filters, paging, sort, export), alert badge, metric tile with trend, donut chart, trend line chart, tabbed queue, side panel, confirmation pop-up.
  - Target note: Angular SPA; source React suggestion superseded by requested target.
  - Open decision D-008 (High, Angular vs source UI suggestion): Source suggests React; target is Angular. Raise a question; do not decide.
- TR-ARC-05: PAM shall meet this technical requirement: Suggested Spring modules: Spring Web, Spring Data JPA (Hibernate), Spring Security (SAML 2.0 or OIDC), Spring Scheduler (or Quartz) for jobs, Spring Mail (or Microsoft Graph client) for email, Flyway for schema versioning, Apache POI for Excel export, JUnit 5 for tests.

## Technical requirements: Data

- TR-DAT-01: PAM shall meet this technical requirement: Schema: pam_mysql_schema.sql creates database pam with 194 tables (107 foreign keys, 18 unique keys), 2 views and 15 stored procedures. The stored procedures support the old sync; the rebuild should do that work in Java services and may leave the procedures unused.
  - Open decision D-010 (Medium, Schema count and procedure compatibility): Architecture diagram says 192 tables; data section says 194. SQL originated in MariaDB and procedures need review. Raise a question; do not decide.
- TR-DAT-02: PAM shall meet this technical requirement: Tables in scope: About 70 tables are used by the in-scope features; they are listed by area in Data_Dictionary.md. The remaining tables are an older data model (GMPA_…), notes tables (next round) and sandbox tables; leave them in place and unused.
- TR-DAT-03: PAM shall meet this technical requirement: Key relationships:
  - From: Grant (UPV2_GRANT); To: PMS summary (UPV2_PMS_GRANT_SUMMARY); Join: GRANT_PK (one grant, many document numbers)
  - From: PMS summary; To: PMS line items (UPV2_PMS_GRANT_FCO_LINE); Join: GRANT_DOCNUMBER
  - From: Grant; To: SF-425 reports (UPV2_PMS_AGENCY_STATUS_FFR); Join: GRANT_PK
  - From: Grant; To: Applications (UPV2_APPLICATION); Join: GRANT_PK
  - From: Grant; To: Recipient registration (UPV2_RECIPIENT_REGISTRATION); Join: UPV2_GRANT_UEI.UEI
  - From: Grant; To: Assignments (UPV2_SBR_GRANTASSIGNMENT); Join: GRANT_PK
  - From: Assignment; To: Contact (UPV2_SBR_GRANTCONTACT); Join: CONTACT_PK
  - From: Grant; To: Grant program / office / portfolio; Join: Name fields on UPV2_GRANT and link tables UPV2_GRANT_GRANT_PROGRAM, UPV2_GRANT_ACF_PROGRAM_OFFICE, UPV2_GRANT_OGM_PORTFOLIO
  - From: Grant program; To: Payment Review Inbox; Join: UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW / GMPA_GRANT_PROGRAM_PAYMENT_REVIEW
  - From: Payment request (PAM_WF_PAYMENT_REQUEST); To: Grant; Join: GRANT_PK, GRANT_DOCNUMBER
  - From: Payment request; To: History, emails; Join: PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY, PAM_EMAIL_RECEIVED, PAM_EMAIL_SENT
  - From: Alert (GMPA_ALERT); To: Alert type (GMPA_ALERT_TYPE); Join: ALERT_TYPE_ID
- TR-DAT-04: PAM shall meet this technical requirement: Calculated columns: Columns named CALC_… hold values worked out during the sync (for example CALC_PMS_STATUS_READABLE, CALC_TOTAL_REMAINING, CALC_IS_CURRENT_DOC_NUM, CALC_ALERT_…). The rebuild fills them in the sync or alert job using the rules in 03_Business_Rules.md.
- TR-DAT-05: PAM shall meet this technical requirement: Seed data: pam_mysql_seed_data.sql loads reference tables (real values, emails masked) and made-up demo records: 40 recipients, 120 grants with PMS summaries and line items, SF-425s, applications, assignments, contacts, 60 payment requests and sample alerts. Also seeds test users (one per role and feature group), groups and settings with test mode on. Load order: schema, addendum, then seed.
- TR-DAT-06: PAM shall meet this technical requirement: Time zone: Store timestamps in UTC. Apply business rules and display in US Eastern time.
- TR-DAT-07: PAM shall meet this technical requirement: Data model and additions: Use the existing UPV2_* tables as the data model. In Appian, some screens read grant, recipient, PMS, SF-425, application and reference data from records Appian syncs straight from Upstream; the existing tables hold the same fields, mostly under the same names (mapping: 3_Database/Column_Mapping_and_Additions.md). pam_mysql_schema_addendum.sql adds only UPV2_GRANT.FUNDING_OPPORTUNITY_NUMBER, UPV2_PMS_GRANT_SUMMARY.GRANT_DELIMITED_COUNT, and six tables for things Appian keeps internally: users, groups, user-group links, saved filters, grid column choices and settings. Calculated values (days since project start, first/last budget period, new grant, assignment status) are computed in views or services per 03_Business_Rules.md.
- TR-DAT-08: PAM shall meet this technical requirement: Alerts storage: Store active alerts in GMPA_ALERT (one row per alert, ALERT_TYPE_ID → GMPA_ALERT_TYPE). Appian also writes per-record alert tags to the UPV2_SBR_*_Z tables and CALC_ALERT_* columns; the rebuild may fill those too but screens can read GMPA_ALERT alone.
- TR-DAT-09: PAM shall meet this technical requirement: Live data later: For the POC all data is masked or made up. For a production build, the nightly job must load these tables from Upstream (TR-JOB-01), since the older Appian database sync that filled them may no longer run.

## Technical requirements: Scheduled jobs

- TR-JOB-01: PAM shall meet this technical requirement: Nightly data sync from Upstream: A chain of jobs pulls each object from the Upstream API and replaces the matching PAM table. Upstream sends a full refresh, so each job loads into a staging area, validates, then swaps, so a failed run never leaves a half-loaded table.
  - Order: 1; Time (ET): 11:00 PM; Upstream object (API name): (PAM reference: states, regions, Payment Review Inboxes); PAM table: UPV2_ADMIN_REF_STATE, UPV2_ADMIN_REF_REGION, UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW
  - Order: 2; Time (ET): 12:00 AM; Upstream object (API name): AdminAcfProgram; PAM table: UPV2_ADMIN_ACF_PROGRAM_OFFICE (+ CFDA and portfolio links)
  - Order: 2; Time (ET): 12:00 AM; Upstream object (API name): AdminGrantProgram; PAM table: UPV2_ADMIN_GRANT_PROGRAM (+ CFDA links)
  - Order: 2; Time (ET): 12:00 AM; Upstream object (API name): AdminOgmPortfolio; PAM table: UPV2_ADMIN_OGM_PORTFOLIO
  - Order: 2; Time (ET): 12:00 AM; Upstream object (API name): AuditCatalogueOfFederalDomesticAssistanceCfda; PAM table: UPV2_ADMIN_CFDA
  - Order: 2; Time (ET): 12:00 AM; Upstream object (API name): Grant; PAM table: UPV2_GRANT, UPV2_GRANT_UEI, program/office/portfolio links
  - Order: 3; Time (ET): 12:30 AM; Upstream object (API name): PmsGrantSummaryReport; PAM table: UPV2_PMS_GRANT_SUMMARY (+ CAN and subaccount links)
  - Order: 3; Time (ET): 12:30 AM; Upstream object (API name): PmsGrantFcoLine; PAM table: UPV2_PMS_GRANT_FCO_LINE
  - Order: 3; Time (ET): 12:30 AM; Upstream object (API name): PmsAgencyStatusReport; PAM table: UPV2_PMS_AGENCY_STATUS_FFR
  - Order: 3; Time (ET): 12:30 AM; Upstream object (API name): RecipientOrganization, RecipientDetail, grants entity registration; PAM table: UPV2_RECIPIENT_ORGANIZATION, UPV2_RECIPIENT_DETAIL, UPV2_RECIPIENT_REGISTRATION
  - Order: 4; Time (ET): 12:45 AM; Upstream object (API name): GrantAssignment, then GrantContact; PAM table: UPV2_SBR_GRANTASSIGNMENT, UPV2_SBR_GRANTCONTACT (+ UEI and other-name links)
  - Order: 5; Time (ET): 1:00 AM; Upstream object (API name): Application (and funding memo, award action); PAM table: UPV2_APPLICATION (+ review and workflow history)
  - Order: 6; Time (ET): 2:00 AM; Upstream object (API name): (PAM) Refresh alerts and events; PAM table: GMPA_ALERT, UPV2_SBR_…_Z tag tables, UPV2_LOG_AUDIT
  - Order: 7; Time (ET): 3:00 AM; Upstream object (API name): (PAM) Write alert and event history; PAM table: …_Z_EVENT_HISTORY tables, PAM_EVENT_HISTORY
  - Each job writes a row to UPV2_LOG_DATASYNC with start time, end time, status and record counts. Assignments edited in PAM (IS_MANUALLY_DEFINED = 1) must survive the nightly refresh.
  - Open decision D-014 (High, Nightly job sequencing): Load runs until about 3 AM; alert job nominally about 2 AM but must follow load. Raise a question; do not decide.
- TR-JOB-02: PAM shall meet this technical requirement: Alert refresh: After the sync, recalculate every alert (BR-ALR-…), update active alerts, and record raised and cleared events.
  - Open decision D-014 (High, Nightly job sequencing): Load runs until about 3 AM; alert job nominally about 2 AM but must follow load. Raise a question; do not decide.
- TR-JOB-03: PAM shall meet this technical requirement: Metrics snapshots: About 6:15 AM ET: store daily counts per alert metric (GMPA_METRIC). 5:30 to 6:00 AM ET: capture logins, site and record usage, and user management events into NEXUS_USER_LOGIN, NEXUS_USER_ACTIVITY, NEXUS_USER_MANAGEMENT; refresh NEXUS_USER_LICENSE at midnight.
- TR-JOB-04: PAM shall meet this technical requirement: Account reminders: 5:00 AM ET (45-day) and 5:15 AM ET (30-day): inactivity emails (FR-MET-02); switch off in Production.
- TR-JOB-05: PAM shall meet this technical requirement: Payment request notifications: Daily at 8:00 AM ET: Pending Action and Overdue emails (FR-MPA-14, BR-MPA-50, PF-04).
- TR-JOB-06: PAM shall meet this technical requirement: Mailbox polling: Every few minutes: read new PMS payment request emails (TR-INT-03).
- TR-JOB-07: PAM shall meet this technical requirement: Job control: Every job can be turned on or off and re-run by an admin, is safe to run twice, and never overlaps itself.

## Technical requirements: Integrations

- TR-INT-01: PAM shall meet this technical requirement: Single sign-on: HHS AMS SSO with PIV. Spring Security with SAML 2.0 or OIDC. Map the signed-in identity (email) to a PAM user and its groups.
- TR-INT-02: PAM shall meet this technical requirement: Upstream (Palantir Foundry) read API: REST (OpenAPI) with OAuth 2.0 client credentials. Results are paged with a next-page token; the client must follow the token until all pages are read. Base URL, client ID and secret are configuration. For the prototype, the sync can read the same objects from files or from the seed data instead of the live API.
- TR-INT-03: PAM shall meet this technical requirement: Inbound PMS email: PMS sends payment request emails to a PAM shared mailbox. PAM reads new messages (Microsoft Graph or IMAP), parses each into a payment request (FR-MPA-01), stores the original message, and marks it processed. PAM also accepts decision replies by email from reviewers ("decision via email"), recording the decision source as email. Parsing rules, patterns and lookups are in BR-MPA-60 to 66 (from PAM_RULE_parseDataFromEmailBody). Example PMS text: "[Recipient] has requested $27,565.36 from subaccount 02XX01234503 document number 02XX01234503. The funds have expired and approval to pay is required. Approval must be received within three (3) business days or the payment request will be rejected." Decision replies go to a separate decision mailbox and are parsed per BR-MPA-33.
- TR-INT-04: PAM shall meet this technical requirement: Outbound email: SMTP or Microsoft Graph, sent from the PAM mailbox. Used for: payment request decisions to PMS, reminders to owners, emails to recipients from Send Email, and account reminders. Every message is logged before it is sent and retried on failure.
- TR-INT-05: PAM shall meet this technical requirement: Upstream writeback (switch off): PAM can send contact and assignment changes to Upstream (objects WritebackGrantContact and WritebackGrantAssignment), with errors logged to UPV2_ADMIN_WRITEBACK_ERROR_LOG. In this build, save changes to the PAM database only, and keep the Upstream call behind a configuration switch that is off.
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.
- TR-INT-06: PAM shall meet this technical requirement: Email test mode: Settings pam.mpa.testMode / pam.mpa.testRecipients for MPA email and pam.email.testMode for user-sent email (10). When test mode is on, every outgoing email is sent only to the test recipients, with the intended recipients listed at the top of the body. Default on; production turns it off. (Appian: PAM_BOOL_IS_MPA_TEST_MODE_EMAILING, PAM_TEXT_MPA_TEST_EMAILS)
- TR-INT-07: PAM shall meet this technical requirement: External links: Quick links and the USASpending link per grant (UPV2_GRANT.USASPENDING_URL) open in a new tab.

## User acceptance checks

- UAT-01: PAM shall pass the user acceptance check Every FR acceptance criterion. Pass condition: Passes, with evidence (screenshot or log).
- UAT-02: PAM shall pass the user acceptance check Side-by-side with Appian. Pass condition: For 50 sample grants, every field on Grant Detail matches Appian Test.
- UAT-03: PAM shall pass the user acceptance check Alert counts. Pass condition: Each alert tile count is within 0.5% of Appian Test on the same day's data; any difference explained.
- UAT-04: PAM shall pass the user acceptance check MPA end-to-end. Pass condition: The 7 regression scenarios pass: insufficient info → routed by document number → approved in app; by subaccount + payee → rejected in app; complete info → rejected by email; approved by email after edit; cancelled by email; note-less cancel in app; second decision gets "already submitted".
- UAT-05: PAM shall pass the user acceptance check Due time. Pass condition: 20 test cases across weekdays, weekends, 8 PM boundary and DST changes match BR-MPA-01/02.
- UAT-06: PAM shall pass the user acceptance check Daily notifications. Pass condition: Pending (Friday → "Monday") and Overdue emails list the right requests and recipients.
- UAT-07: PAM shall pass the user acceptance check Return of Funds. Pass condition: Both options, pop-up, banner and PMS email wording exact.
- UAT-08: PAM shall pass the user acceptance check Permissions. Pass condition: Each row of 07 tested with a user in and out of the group.
- UAT-09: PAM shall pass the user acceptance check Saved filters and export. Pass condition: Save, default, star, delete, apply; export matches the grid.
- UAT-10: PAM shall pass the user acceptance check Test mode. Pass condition: No email leaves to a non-test address in Test.
- UAT-11: PAM shall pass the user acceptance check Performance. Pass condition: NFR targets in 04 met with the 40,000-record set.
  - Open decision D-013 (High, Volume, ATO and environment): Masked 40k dataset and rebuilt-system authorization not supplied; current Appian ATO is not transferable. Raise a question; do not decide.
- UAT-12: PAM shall pass the user acceptance check Accessibility. Pass condition: WCAG 2.1 AA / Section 508 checks pass on every page.
- UAT-13: PAM shall pass the user acceptance check Nightly load. Pass condition: Full load completes inside the window; a failed object leaves the previous data in place.

## Product criteria

- Every use case cites the source requirement IDs it implements (FR, BR, PF, VAL, BAN, POP, MSG, N, PERM, NFR, TR, UAT), exactly as written in this pack.
- Every UI use case names the PAM screen it happens on (for example Payment Requests Queue or Payment Request Detail).
- Acceptance criteria cover the main path and every negative, validation, state, boundary, permission and audit path that the requirement defines.
- Every acceptance criterion has an observable outcome, and on-screen text, messages and email wording are quoted exactly as in the requirement.
- No use case adds business fields, role restrictions, thresholds, screens or API contracts that are not in its requirements.
- A requirement marked [Confirm] or linked to an open decision (D-0NN) is raised as a question, not settled by an assumption.
- Features that are switched off in Production stay behind their switch with the documented default; no use case turns them on.
- Functional use cases are separate from technical enabler and non-functional use cases.
- No two use cases describe the same behavior.

## Out of scope

- Notes (grant, recipient, payment request, Notes report, bulk add) (Out)
- Grant Restrictions (Out (new))
- Tasks tab (old) (Retired)
- Bulk email from Excel upload (one-time admin campaign) (Retired [Confirm])
- Future: email templates for closeout/NCC, bulk send (GC-3028) (Not built)
- Live Upstream writeback of contacts and assignments (stays switched off; feature 89)
