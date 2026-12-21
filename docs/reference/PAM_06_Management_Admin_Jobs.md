# PAM - Management, metrics, administration and scheduled processing - requirements (Baseline v2, December 6, 2026)

## Background

PAM (Post-Award Manager) supports the Administration for Children and Families (ACF) Office of Grants Management (OGM). It consolidates grant data from GrantSolutions, PMS and SAM.gov, raises alerts, and lets staff decide payment requests, email recipients and update grant assignments. This pack is part of the requirements for rebuilding PAM without Appian, preserving its functional behavior, role permissions, data semantics and key interfaces. Target: Angular single-page UI, Java 21 / Spring Boot 3 services, MySQL 8, keeping the existing schema plus the documented additions.

In scope: Home, Grants, Grant Detail, Recipients, Contacts, reports, payment approvals (MPA), email, assignment and contact changes behind production-off switches, shared grids, alerts, metrics, Management, administration and the nightly data refresh.

Test boundary: synthetic or masked data only; test-mode email and stubs for SSO, Upstream and PMS; no live PMS decisions or agency writes. Items marked [Confirm], known defects and open decisions (D-0NN) stay visible for review; they are not approved answers.

Source: PAM source package, Baseline v2, December 6, 2026 (user_story folder). Requirement IDs are the source IDs. IDs assigned in this document: PERM-nn (rows of the 07 role and permission matrix) and TPL-nn (08 email template bodies). NFR-MNT-04.2 and NFR-MNT-05.2 stand for the RTM trace keys NFR-MNT-04#2 and NFR-MNT-05#2. Not supplied to nStory: 13_User_Stories.md (withheld fallback backlog).

Packs: PAM_01_Payment_Approvals.md (Manage Payment Approvals (MPA), 98 requirements); PAM_02_Shared_UI.md (Shared behavior, grids, saved filters and export, 41 requirements); PAM_03_Home_Grants_Recipients.md (Home, Grants, Grant Detail and Recipients, 46 requirements); PAM_04_Contacts_Assignments_Email.md (Contacts, assignments, email and history, 51 requirements); PAM_05_Reports_Alerts.md (Reports and alerts, 44 requirements); PAM_06_Management_Admin_Jobs.md (Management, metrics, administration and scheduled processing, 42 requirements); PAM_07_NonFunctional_Technical.md (Non-functional, technical and acceptance requirements, 81 requirements); PAM_00_All.md (all 403).

## Management tab (MGT)

- FR-MGT-01: PAM shall provide Alert Metrics (Post-Award Alerts Metrics view). Every alert type with its daily count and a 6-month trend chart. Grid: Date, Category, Sub-Category, Count. Filters: Date, Category, Sub-Category. Searchable: Category, Sub-Category.
  - Applies to every FR-MGT requirement: Shown in navigation only to OGM Tech users (07). Pages: Alert Metrics, User Metrics, Combined Metrics, Payment Review Inboxes.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): OGM_TECH_USERS / ADMINISTRATORS / feature groups; see roles matrix
  - Data (RTM; verify against 09): GMPA_METRIC; NEXUS_USER_LOGIN; NEXUS_USER_ACTIVITY; UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW
- FR-MGT-02: PAM shall provide User Metrics (administrators only). Shows licenses, account status, activity and a 6-month trend:
  - User Account Status stacked bar per license group (Active over Inactive; total = all accounts) (BR-MET-02).
  - Logins per day, distinct users per day, page and record visits, interactions per month.
  - Tabs/grids FR-MGT-03 to 06.
  - Business rules: BR-MET-02
  - Related requirements: FR-MGT-03, FR-MGT-04, FR-MGT-05, FR-MGT-06
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): OGM_TECH_USERS / ADMINISTRATORS / feature groups; see roles matrix
  - Data (RTM; verify against 09): GMPA_METRIC; NEXUS_USER_LOGIN; NEXUS_USER_ACTIVITY; UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW
- FR-MGT-03: PAM shall provide User Accounts grid. Columns: Username, Status, Portfolio Groups, Role Groups, All Groups. Filter: Status (default Active). Searchable: Username.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): OGM_TECH_USERS / ADMINISTRATORS / feature groups; see roles matrix
  - Data (RTM; verify against 09): GMPA_METRIC; NEXUS_USER_LOGIN; NEXUS_USER_ACTIVITY; UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW
- FR-MGT-04: PAM shall provide User Account metrics grid. Columns: Date, Category, Sub-Category, Count. Filters: Date, Category, Sub-Category.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): OGM_TECH_USERS / ADMINISTRATORS / feature groups; see roles matrix
  - Data (RTM; verify against 09): GMPA_METRIC; NEXUS_USER_LOGIN; NEXUS_USER_ACTIVITY; UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW
- FR-MGT-05: PAM shall provide User Activity grid. Columns: Timestamp, Username, Type, Record Type Name, Record Type URL Stub, Identifier, View, Filter, Environment, Site URL Stub. Filters: Timestamp, Username, Environment, Site URL Stub, Record Type Name. Searchable: Username, Type, Record Type Name, Record Type URL Stub, Identifier, View, Environment, Site URL Stub.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): OGM_TECH_USERS / ADMINISTRATORS / feature groups; see roles matrix
  - Data (RTM; verify against 09): GMPA_METRIC; NEXUS_USER_LOGIN; NEXUS_USER_ACTIVITY; UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW
- FR-MGT-06: PAM shall provide User Logins grid. Columns: Username, Login Date & Time, Last Activity Date Time, Logout Date & Time, User Activity Duration, Session Duration, Logout Reason, Status, Source IP, Location, Browser Info, User UUID, Session UUID. Filters: Timestamp, Username, Status (default Succeeded).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): OGM_TECH_USERS / ADMINISTRATORS / feature groups; see roles matrix
  - Data (RTM; verify against 09): GMPA_METRIC; NEXUS_USER_LOGIN; NEXUS_USER_ACTIVITY; UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW
- FR-MGT-07: PAM shall provide Combined Metrics. Combined Metrics (the Appian page has a different label today; OGM can choose the final label). For users in the metrics feature groups: combined Alert Metrics and User Metrics views (the user metrics part only for the user-metrics group).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): OGM_TECH_USERS / ADMINISTRATORS / feature groups; see roles matrix
  - Data (RTM; verify against 09): GMPA_METRIC; NEXUS_USER_LOGIN; NEXUS_USER_ACTIVITY; UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW
- FR-MGT-08: PAM shall provide Payment Review Inboxes (MPA Routing Management). (PF-07)
  - Grid "All Payment Review Inboxes" grouped by grant program: Grant Program, inbox email(s), Last Updated By, Last Updated On.
  - Add Grant Program Routing (button "Add Inbox"): Grant Program dropdown listing only programs with no active inbox (required); one or more Email rows ("Add New Email"; delete icon when more than one row); Save / Cancel.
  - Pencil icon per program (tooltip "Update this Grant Program Routing") to edit or delete addresses.
  - AC1: Each email must be valid and in the ACF agency domain ("Email must be a valid email address and have an "acf.hhs.gov" domain").
  - AC2: Each address is one row; ID = grant program key + "###" + email. Re-adding a previously removed address re-activates that row instead of creating a duplicate.
  - AC3: Removing an address sets it inactive; it is no longer used for routing from that moment (BR-MPA-12).
  - AC4: Created and modified events are written to the grant program event history (who, when, what changed).
  - AC5: Only permitted users can open the page and change inboxes (07).
  - Business rules: BR-MPA-12
  - Process flow: PF-07
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): OGM_TECH_USERS / ADMINISTRATORS / feature groups; see roles matrix
  - Data (RTM; verify against 09): GMPA_METRIC; NEXUS_USER_LOGIN; NEXUS_USER_ACTIVITY; UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW

## Metrics and accounts (MET)

- FR-MET-01: PAM shall provide Usage capture. Daily jobs (JOB section) capture logins and logouts, site page usage, record usage and user-management changes into NEXUS_USER_LOGIN, NEXUS_USER_ACTIVITY, NEXUS_USER_MANAGEMENT, and refresh NEXUS_USER_LICENSE.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System / administrator
  - Data (RTM; verify against 09): NEXUS_USER_LOGIN; NEXUS_USER_ACTIVITY; NEXUS_USER_MANAGEMENT; NEXUS_USER_LICENSE
- FR-MET-02: PAM shall provide Account inactivity emails. (Switch pam.feature.inactivityEmails, off in Production today.)
  - At 30 days without sign-in: "Post-Award Manager (PAM) Account Deactivation in 15 Days".
  - At 45 days without sign-in: account deactivated and "Post-Award Manager (PAM) Account Deactivated".
  - Both BCC the PAM shared mailbox; addressed by the user's full name.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System / administrator
  - Data (RTM; verify against 09): NEXUS_USER_LOGIN; NEXUS_USER_ACTIVITY; NEXUS_USER_MANAGEMENT; NEXUS_USER_LICENSE
  - Current status: Off
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.

## Administration (ADM)

- FR-ADM-01: PAM shall provide Users and groups. Admins create users (username = lowercase email; first and last name in proper case; type Basic or Administrator; no password, PIV only), deactivate and reactivate them, and add them to one role group and one portfolio group (plus feature groups as needed). Changes are recorded (FR-MET-01). In the rebuild this is a simple admin screen over PAM_APP_USER, PAM_APP_GROUP, PAM_APP_USER_GROUP.
  - Related requirements: FR-MET-01
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ADMINISTRATORS / USER_MANAGEMENT per action
  - Data (RTM; verify against 09): PAM_APP_USER; PAM_APP_GROUP; PAM_APP_USER_GROUP; UPV2_LOG_DATASYNC
  - Current status: Live (Appian admin)
- FR-ADM-02: PAM shall provide Settings. Admins can view and change settings (switches, mailbox addresses, test lists, thresholds) listed in 10_Pick_Lists_and_Settings.md. Changes are audited.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ADMINISTRATORS / USER_MANAGEMENT per action
  - Data (RTM; verify against 09): PAM_APP_USER; PAM_APP_GROUP; PAM_APP_USER_GROUP; UPV2_LOG_DATASYNC
  - Current status: Live (constants)
- FR-ADM-03: PAM shall provide Email templates. Admins can view templates and turn them on or off. [Confirm] whether template text editing is needed for the first build.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ADMINISTRATORS / USER_MANAGEMENT per action
  - Data (RTM; verify against 09): PAM_APP_USER; PAM_APP_GROUP; PAM_APP_USER_GROUP; UPV2_LOG_DATASYNC
  - Current status: Documented; feature inventory not explicit
- FR-ADM-04: PAM shall provide Data load monitor. Admins can see each nightly job's last run, success flag, records written and run time (UPV2_LOG_DATASYNC), and re-run a job.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ADMINISTRATORS / USER_MANAGEMENT per action
  - Data (RTM; verify against 09): PAM_APP_USER; PAM_APP_GROUP; PAM_APP_USER_GROUP; UPV2_LOG_DATASYNC
  - Current status: Live (Appian admin)

## Scheduled processing (JOB)

- FR-JOB-01: PAM shall provide Nightly Upstream load, 11. Nightly Upstream load, 11:00 PM to about 3:00 AM ET (details and order in 05, TR-JOB-01).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System; ADMINISTRATORS for rerun
  - Data (RTM; verify against 09): UPV2_*; GMPA_ALERT; GMPA_METRIC; UPV2_LOG_DATASYNC
  - Open decision D-014 (High, Nightly job sequencing): Load runs until about 3 AM; alert job nominally about 2 AM but must follow load. Raise a question; do not decide.
- FR-JOB-02: PAM shall provide Alert and event refresh about 2. Alert and event refresh about 2:00 AM ET, after the load (FR-ALR-01).
  - Related requirements: FR-ALR-01
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System; ADMINISTRATORS for rerun
  - Data (RTM; verify against 09): UPV2_*; GMPA_ALERT; GMPA_METRIC; UPV2_LOG_DATASYNC
  - Current status: Documented; feature inventory not explicit
  - Open decision D-014 (High, Nightly job sequencing): Load runs until about 3 AM; alert job nominally about 2 AM but must follow load. Raise a question; do not decide.
- FR-JOB-03: PAM shall provide Usage capture 5. Usage capture 5:30–6:00 AM ET; alert metrics 6:15 AM ET.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System; ADMINISTRATORS for rerun
  - Data (RTM; verify against 09): UPV2_*; GMPA_ALERT; GMPA_METRIC; UPV2_LOG_DATASYNC
  - Current status: Documented; feature inventory not explicit
- FR-JOB-04: PAM shall provide MPA daily notifications 8. MPA daily notifications 8:00 AM ET (FR-MPA-14).
  - Related requirements: FR-MPA-14
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System; ADMINISTRATORS for rerun
  - Data (RTM; verify against 09): UPV2_*; GMPA_ALERT; GMPA_METRIC; UPV2_LOG_DATASYNC
  - Current status: Documented; feature inventory not explicit
- FR-JOB-05: PAM shall provide Account inactivity emails 5. Account inactivity emails 5:00 and 5:15 AM ET (when switched on).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System; ADMINISTRATORS for rerun
  - Data (RTM; verify against 09): UPV2_*; GMPA_ALERT; GMPA_METRIC; UPV2_LOG_DATASYNC
  - Current status: Documented; feature inventory not explicit
- FR-JOB-06: PAM shall provide MPA mailbox listener runs continuously (or polls at least every 2 minutes). MPA mailbox listener runs continuously (or polls at least every 2 minutes).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System; ADMINISTRATORS for rerun
  - Data (RTM; verify against 09): UPV2_*; GMPA_ALERT; GMPA_METRIC; UPV2_LOG_DATASYNC
  - Current status: Documented; feature inventory not explicit
- FR-JOB-07: PAM shall provide Every job has an on/off switch, can be re-run by an admin, is safe to run twice and never overlaps i. Every job has an on/off switch, can be re-run by an admin, is safe to run twice and never overlaps itself; each run writes a log row.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System; ADMINISTRATORS for rerun
  - Data (RTM; verify against 09): UPV2_*; GMPA_ALERT; GMPA_METRIC; UPV2_LOG_DATASYNC
  - Current status: Documented; feature inventory not explicit

## Roles and permissions

- PERM-05: PAM shall enforce this role permission: Page access. Management tab: visible to OGM_TECH_USERS.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-06: PAM shall enforce this role permission: Page access. Management → Alert Metrics: visible to OGM_TECH_USERS.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-07: PAM shall enforce this role permission: Page access. Management → User Metrics: visible to ADMINISTRATORS.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-08: PAM shall enforce this role permission: Page access. Management → Combined Metrics: visible to FEATURE_METRICS_ALERTS or FEATURE_METRICS_USERS (user part only for FEATURE_METRICS_USERS).
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-09: PAM shall enforce this role permission: Page access. Management → Payment Review Inboxes: visible to OGM_TECH_USERS to view; FEATURE_MPA_ROUTING to change.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-10: PAM shall enforce this role permission: Page access. User management, settings, job monitor: visible to ADMINISTRATORS / USER_MANAGEMENT.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-21: PAM shall enforce this role permission: Action permission. Add / update / remove Payment Review Inbox (Management): allowed for FEATURE_MPA_ROUTING; Agency domain emails only.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-22: PAM shall enforce this role permission: Action permission. View User Metrics grids (Management): allowed for ADMINISTRATORS.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-23: PAM shall enforce this role permission: Action permission. Create / deactivate / reactivate users, change groups (Admin): allowed for USER_MANAGEMENT / ADMINISTRATORS; Recorded in user management log.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-24: PAM shall enforce this role permission: Action permission. Change settings, re-run jobs (Admin): allowed for ADMINISTRATORS; Audited.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).

## Process flows

- PF-07: PAM shall support the process flow 'Payment Review Inbox management'. Authorize the management group before showing the inbox editor. Add a program without an active inbox or edit an existing program. Validate one or more email addresses against the allowed agency domain. Correct errors before saving. Save one active row per address; reactivate a previously removed address when re-added and mark removed addresses inactive. Record the audit event; routing uses the updated active inboxes.
  - Linked requirements: FR-MGT-08
- PF-12: PAM shall support the process flow 'Account inactivity (switch off in Production)'. Run the inactivity warning and deactivation checks daily: warn at 30 days and deactivate at 45 days, subject to the switch and source rules. The job schedule lists 5:00 AM and 5:15 AM; production switch is off in the documented baseline.

## Business rules: Metrics

- BR-MET-02: PAM shall enforce this business rule: User Account Status: For each license group, Active stacked over Inactive; total = all accounts in the group.
  - Used by: FR-MGT-02

## Business rules: Accounts

- BR-ACC-01: PAM shall enforce this business rule: 30 days without sign-in → warning email (deactivation in 15 days): 45 days → account deactivated and email sent. Feature switched off in Production today.
- BR-ACC-02: PAM shall enforce this business rule: Usernames are lowercase emails: New users are Basic unless made Administrator.

## Notification emails

- N-08: PAM shall send the system email Account deactivation warning (30 days). From no-reply; BCC <PAM_SUPPORT_MAILBOX>; display "Post-Award Manager".
  - Subject: "Post-Award Manager (PAM) Account Deactivation in 15 Days". Body greets the user by full name. [Confirm] full body text (HTML in process model).
- N-09: PAM shall send the system email Account deactivated (45 days).
  - Subject: "Post-Award Manager (PAM) Account Deactivated". [Confirm] body text.
- N-10: PAM shall send the system email Job failure. Sent to JOB_ALERT_RECEIVERS when a scheduled job fails (process name, time, error).

## Validations, banners, pop-ups and messages

- VAL-11: PAM shall implement this UI rule: Field validation. Where: Payment Review Inbox; Field: Grant Program; Rule: Required; only programs without an active inbox; Message: "A value is required"
- VAL-12: PAM shall implement this UI rule: Field validation. Where: Payment Review Inbox; Field: Email (each row); Rule: Required; pattern ^[A-Z0-9'+&%_-]+(\.?[A-Z0-9'+&%_-]+)*@acf.hhs.gov$ (case-insensitive); Message: "Email must be a valid email address and have an "acf.hhs.gov" domain"
- POP-17: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Inbox pencil; Text: Tooltip: "Update this Grant Program Routing"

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
