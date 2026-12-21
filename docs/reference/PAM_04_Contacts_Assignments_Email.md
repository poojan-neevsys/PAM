# PAM - Contacts, assignments, email and history - requirements (Baseline v2, December 6, 2026)

## Background

PAM (Post-Award Manager) supports the Administration for Children and Families (ACF) Office of Grants Management (OGM). It consolidates grant data from GrantSolutions, PMS and SAM.gov, raises alerts, and lets staff decide payment requests, email recipients and update grant assignments. This pack is part of the requirements for rebuilding PAM without Appian, preserving its functional behavior, role permissions, data semantics and key interfaces. Target: Angular single-page UI, Java 21 / Spring Boot 3 services, MySQL 8, keeping the existing schema plus the documented additions.

In scope: Home, Grants, Grant Detail, Recipients, Contacts, reports, payment approvals (MPA), email, assignment and contact changes behind production-off switches, shared grids, alerts, metrics, Management, administration and the nightly data refresh.

Test boundary: synthetic or masked data only; test-mode email and stubs for SSO, Upstream and PMS; no live PMS decisions or agency writes. Items marked [Confirm], known defects and open decisions (D-0NN) stay visible for review; they are not approved answers.

Source: PAM source package, Baseline v2, December 6, 2026 (user_story folder). Requirement IDs are the source IDs. IDs assigned in this document: PERM-nn (rows of the 07 role and permission matrix) and TPL-nn (08 email template bodies). NFR-MNT-04.2 and NFR-MNT-05.2 stand for the RTM trace keys NFR-MNT-04#2 and NFR-MNT-05#2. Not supplied to nStory: 13_User_Stories.md (withheld fallback backlog).

Packs: PAM_01_Payment_Approvals.md (Manage Payment Approvals (MPA), 98 requirements); PAM_02_Shared_UI.md (Shared behavior, grids, saved filters and export, 41 requirements); PAM_03_Home_Grants_Recipients.md (Home, Grants, Grant Detail and Recipients, 46 requirements); PAM_04_Contacts_Assignments_Email.md (Contacts, assignments, email and history, 51 requirements); PAM_05_Reports_Alerts.md (Reports and alerts, 44 requirements); PAM_06_Management_Admin_Jobs.md (Management, metrics, administration and scheduled processing, 42 requirements); PAM_07_NonFunctional_Technical.md (Non-functional, technical and acceptance requirements, 81 requirements); PAM_00_All.md (all 403).

## Contacts (CON)

- FR-CON-00: PAM shall provide Current Production state. Since release R19 the Add Recipient Contact and Edit Contact actions are hidden in Production while the Upstream contact writeback is rebuilt. The rebuild must include both actions, saving to the PAM database, behind a switch (pam.feature.contactEdit, default off to match Production; on in development and test).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; contact edit switch
  - Data (RTM; verify against 09): UPV2_SBR_GRANTCONTACT; UPV2_SBR_GRANTASSIGNMENT
  - Current status: Switch off in Production
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.
- FR-CON-01: PAM shall provide By Grant view. Columns: FAIN, GMS, GMO, PO, PAO, AO, PI/PD. Filters: Region, Grant Program, Program Office, GMS, GMO, PO, PAO, AO, PI/PD. Only grants that are not CLOSED.
  - AC1: Clicking a row opens an Assignments pop-out panel listing each person on the grant: Role, Name, Phone, Email, Start Date, End Date; ordered GMS, GMO, PO, PAO, AO, PI/PD (several people in one role are listed alphabetically). The panel has an Export icon.
  - Screen capture: 10_Contacts_By_Grant.png, 11_Contacts_By_Grant_Assignments_Panel.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; contact edit switch
  - Data (RTM; verify against 09): UPV2_SBR_GRANTCONTACT; UPV2_SBR_GRANTASSIGNMENT
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.
- FR-CON-02: PAM shall provide By Recipient view. Columns: Recipient, Active Grants, GMS, GMO, PO, PAO, AO, PI/PD (several names comma-separated and alphabetical, with "show more"). Filters: Recipient, Region, Grant Program, Program Office (the GMS, GMO, PO and PI/PD filters were removed in R19 for speed). Only recipients with at least one grant that is not CLOSED.
  - AC1: A [+] on a row expands it into one line per grant (FAIN) with that grant's people.
  - AC2: Clicking a row opens the same Assignments panel grouped by FAIN.
  - Screen capture: 12_Contacts_By_Recipient.png, 13_Contacts_By_Recipient_Assignments_Panel.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; contact edit switch
  - Data (RTM; verify against 09): UPV2_SBR_GRANTCONTACT; UPV2_SBR_GRANTASSIGNMENT
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.
- FR-CON-03: PAM shall provide By Contact view. Toggle Active / All contacts.
  - Columns: Name, Phone, Email, Job Title, Contact Type (Grantor or Recipient), Organization, Source.
  - Filters: Portfolio, Region, Grant Program, Program Office, Contact Type, Recipient, Organization, Source.
  - Right rail: Contact Stats (Total Grantor Contacts, Total Recipient Contacts, Average Contacts per Recipient) and a Source System Breakdown donut (values from the contact Source column, for example GMM User Primary Assignment, PAM, PMS, RXP, MGM Eligible Organizations, manual entries).
  - Screen capture: 14_Contacts_By_Contact.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; contact edit switch
  - Data (RTM; verify against 09): UPV2_SBR_GRANTCONTACT; UPV2_SBR_GRANTASSIGNMENT
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.
- FR-CON-04: PAM shall provide Contact Detail — recipient contact. Opened from a contact name.
  - Contact Summary: Job Title, Recipient(s), Department, Source, Email, Phone, Last Updated.
  - Comment card.
  - Primary Assignments grid with Active / All toggle: Role, FAIN, Project Period, PMS Status, Start Date, End Date, Status, Source.
  - Grant Associations grid: FAIN, Role, Project Period, PMS Status.
  - Edit button (FR-CON-06).
  - Related requirements: FR-CON-06
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; contact edit switch
  - Data (RTM; verify against 09): UPV2_SBR_GRANTCONTACT; UPV2_SBR_GRANTASSIGNMENT
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.
- FR-CON-04b: PAM shall provide Contact Detail — grantor contact. Same layout as FR-CON-04 without the Edit button and Comment card.
  - Related requirements: FR-CON-04
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; contact edit switch
  - Data (RTM; verify against 09): UPV2_SBR_GRANTCONTACT; UPV2_SBR_GRANTASSIGNMENT
- FR-CON-05: PAM shall provide Add Recipient Contact. Opened from the Contacts page header, Grant Detail, or Recipient Detail.
  - Step 1: search existing contacts by name or email (type-ahead). If found, choose it to associate it with the grant(s). Only contacts created in PAM can be associated to grants through PAM (message in 08).
  - Step 2 (new contact): Full Name*, Organization (recipient, by UEI)*, Job Title, Department, Email*, Phone, Role(s) (multi-select), Recipient Portal access (checkbox), Comment.
  - Step 3: choose grants to associate (pre-filled with the grant you started from).
  - Step 4: confirmation screen.
  - AC1: Required fields and formats are checked (08_Validations…).
  - AC2: The contact is saved with Source = PAM and appears on the selected grants' Contacts tabs and the Contacts page.
  - AC3: A history event is written on each grant.
  - AC4: The Upstream writeback call is behind pam.feature.upstreamWriteback (off).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; contact edit switch
  - Data (RTM; verify against 09): UPV2_SBR_GRANTCONTACT; UPV2_SBR_GRANTASSIGNMENT
  - Current status: Off
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.
- FR-CON-06: PAM shall provide Edit Recipient Contact. Edit Recipient Contact.
  - AC1: Contacts created in PAM: all fields editable except Email, which is read-only with an info icon: email is the Upstream key; create a new contact instead.
  - AC2: Contacts from other sources: only Comment is editable. The form shows: "Users are only able to edit the Comment field for Recipient Contacts that are pulled from other sources. To make any additional changes to the Recipient Contact data, refer to the source system."
  - AC3: Changes write a history event with old and new values.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; contact edit switch
  - Data (RTM; verify against 09): UPV2_SBR_GRANTCONTACT; UPV2_SBR_GRANTASSIGNMENT
  - Current status: Off
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.

## Email (EML)

- FR-EML-01: PAM shall provide Send Email. From Grant Detail or Recipient Detail.
  - From: the signed-in user (display name and email).
  - To: pre-filled with the recipient contacts on the grant; a "Select Recipient Contacts (On Grant)" checklist adds or removes them. Free-typed addresses are allowed, separated by semicolons ("Separate each email address with a semi-colon (;)").
  - CC: a "Select Grantor Contacts (On Grant)" checklist (GMS, GMO, PO, PAO) plus free-typed addresses.
  - BCC: the PAM shared mailbox is always added (setting pam.email.bcc).
  - Template: list of active templates that match the record's active alerts, plus "Custom Email" (BR-EML-02). Choosing Custom shows: "You have selected the Custom Email template. Review and fill in the message body before sending."
  - Subject / Body: filled from the template with placeholders replaced (BR-EML-01); editable rich text; signature line = user's full name and email (bold).
  - AC1: Send is disabled until there is at least one valid To address, a subject and a body.
  - AC2: On send: email sent, logged in PAM_EMAIL_SENT (with template type), "Sent Email" history event on the grant or recipient, confirmation screen.
  - AC3: Test mode (pam.email.testMode): in non-production the email goes to the system administrators list only.
  - Business rules: BR-EML-02, BR-EML-01
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; test mode outside production
  - Data (RTM; verify against 09): PAM_EMAIL_SENT; GMPA_EMAIL_TEMPLATE

## Assignments (ASG)

- FR-ASG-00: PAM shall provide Current Production state. Since R19 the Edit Grantor Assignment action is hidden in Production while the writeback is rebuilt. Build it fully, saving to the PAM database, behind pam.feature.assignmentEdit (default off to match Production).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS per source; proposed GMO restriction unresolved; MGM only
  - Data (RTM; verify against 09): UPV2_SBR_GRANTASSIGNMENT; UPV2_SBR_GRANTCONTACT
  - Current status: Switch off in Production
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.
- FR-ASG-01: PAM shall provide Edit Grantor Assignment. From the Grants list, Grant Detail and Assignment Alerts report; MGM grants only. (PF-06)
  - Step 1 — Choose grants: grid of MGM grants with Alerts and filters, row checkboxes, "View # Selected MGM Grants". When started from one grant, Step 1 is skipped.
  - Step 2 — For each role (GMS, GMO, PO, PAO) choose an action: Change, Keep or Remove. Change requires an assignee (type-ahead of grantor contacts) and a Start Date (today, locked); End Date optional and must be in the future. Current assignments for the selected grants are shown.
  - Step 3 — Confirmation page listing changed, removed and kept assignments; Save.
  - AC1: Change ends the previous active assignment for that role (end date = today) and adds the new one (IS_MANUALLY_DEFINED = 1, source PAM). Remove sets the end date to today.
  - AC2: "Edit GMS Assignment" / "Edit GMO Assignment" history events are written per grant (old and new names).
  - AC3: Assignment alerts for those grants are recalculated on save.
  - AC4: GMM grants cannot be chosen.
  - AC5: If the (switched-on) Upstream writeback fails, PAM retries up to 3 times, logs the failure to the writeback error log, and does not report success.
  - Process flow: PF-06
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS per source; proposed GMO restriction unresolved; MGM only
  - Data (RTM; verify against 09): UPV2_SBR_GRANTASSIGNMENT; UPV2_SBR_GRANTCONTACT
  - Current status: Off
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.

## History (HIS)

- FR-HIS-01: PAM shall provide Event log. PAM records events for grants, recipients and payment requests. Event types (from GMPA_EVENT_TYPE and the payment request event types): Add/Edit/Delete Note (out of scope), Sent Email, UEI Expiration Date Change, Edit GMS Assignment, Edit GMO Assignment, UEI Expired, Drawdown alerts (Zero 90/120/180, All 120), Recipient Data Pulled into PAM, Budget Period Started/Ended, PMS Status Change, Grant Start Date, Grant Data Pulled to PAM, SF-425 Submitted/Approved/Rejected, PAA Created/In Progress/Complete/Active 45 Days/Active 1 Year/Past End Date, NCC Created/In Progress/Complete/90 and 30 Days Until End/Past Budget Period End Date, Grant Closed, Document Number Closed; payment request events (Request Created, Request is Routed, field changes, Approved, Rejected, Cancelled, Return of Funds Processed, reminder sent).
  - AC1: Each event stores record, event type, user (or automation type "System"), old value, new value, comment and timestamp.
  - AC2: Some event types are hidden from the grant and recipient History tabs (setting lists pam.history.excludedGrantEvents = 1, 2, 3, 13 and pam.history.excludedRecipientEvents = 1, 2, 3, 6, 7, 9 — today these hide note events and duplicate system events).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS / FEATURE_MPA by record type
  - Data (RTM; verify against 09): Event history; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY; PAM_EMAIL_SENT

## Roles and permissions

- PERM-01: PAM shall enforce this role permission: Page access. Home, Grants, Grant Detail, Recipients, Recipient Detail, Contacts, Contact Detail, Grant Program / Program Office / Portfolio pages: visible to ALL_USERS.
  - Groups (07 section 1): ALL_USERS (Every PAM user. Can open PAM and all read-only pages); ROLE_GMS (Grants Management Specialists); ROLE_GMO (Grants Management Officers); ROLE_PORTFOLIO_DIRECTOR (Portfolio directors); ROLE_GRANT_STAFF (Other OGM staff); PORTFOLIO_[name] (The user's portfolio (shown on User Accounts)); OGM_TECH_USERS (OGM Tech team: Management tab, Payment Review Inboxes, delete any note); ADMINISTRATORS (System administrators: User Metrics, user management, settings, job re-runs); USER_MANAGEMENT (Can create, deactivate and reactivate users and change groups); FEATURE_MPA (Sees Home → Payment Requests and My Assigned Payment Requests; can act on requests); FEATURE_MPA_ROUTING (Can add, change and remove Payment Review Inboxes (today: three named OGM business owners)); FEATURE_METRICS_ALERTS (Combined Metrics — alert view); FEATURE_METRICS_USERS (Combined Metrics — user view); MPA_TEST_RECIPIENTS (In test mode, MPA decision emails go to these members); JOB_ALERT_RECEIVERS (Receive job failure emails)
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-13: PAM shall enforce this role permission: Action permission. Send Email (Grant Detail, Recipient Detail): allowed for ALL_USERS; Test mode outside Production.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-14: PAM shall enforce this role permission: Action permission. Add Recipient Contact (Contacts, Grant Detail, Recipient Detail): allowed for ALL_USERS; Switch pam.feature.contactEdit (off in Production).
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-15: PAM shall enforce this role permission: Action permission. Edit Recipient Contact (Contact Detail): allowed for ALL_USERS; Same switch; non-PAM contacts: Comment only.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-16: PAM shall enforce this role permission: Action permission. Edit Grantor Assignment (Grants, Grant Detail, Assignment report): allowed for ALL_USERS [Confirm] limit to GMO / Portfolio Director; MGM grants only; switch pam.feature.assignmentEdit (off in Production).
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-20: PAM shall enforce this role permission: Action permission. Decide by email reply (Email): allowed for Any sender in an allowed domain with the matching decision key; First decision wins.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).

## Process flows

- PF-06: PAM shall support the process flow 'Edit Grantor Assignment (MGM grants)'. From the relevant grant page or report, select one or more eligible MGM grants. Choose Change, Keep or Remove for GMS, GMO, PO and PAO roles. For Change, select the assignee, lock the start to today and optionally enter a future end date. Confirm, end old assignments today, create PAM-sourced assignments and record history/alerts. If the write-back switch is on, invoke the integration, retry up to three times and log the result; the source baseline disables write-back.
  - Linked requirements: FR-ASG-01
- PF-10: PAM shall support the process flow 'Send Email from a grant or recipient'. Start Send Email from a grant or recipient. If no recipient contact is available, show the contact link. Otherwise prepopulate From with the current user, To with recipients and CC with grantors. Select an alert template or custom message, substitute placeholders and signature, allow editing, then send. In test mode use the configured sink; otherwise send to To/CC and BCC the PAM mailbox. Record the audit event.

## Business rules: Assignments

- BR-ASG-01: PAM shall enforce this business rule: Active assignment: An assignment is active when it is flagged active and: start ≤ today and (no end date or end ≥ today), or no start date and end ≥ today. (Appian: isActiveAssignment.)
- BR-ASG-02: PAM shall enforce this business rule: Assignment status: (Contacts tab, Contact Detail): Upcoming if start date > today and the grant is not CLOSED; Expired if end date < today or the grant is CLOSED; otherwise Active. Colors: Active #82C272, Upcoming #005FAA, Expired #9D9D9D.
- BR-ASG-03: PAM shall enforce this business rule: Primary role: Primary assignments are roles GMS Assignment, GMO Assignment, PO Assignment, PAO Assignment, Grant PI/PD, Grant ADO. A contact can hold several roles on one grant (stored comma-separated).
- BR-ASG-04: PAM shall enforce this business rule: Edits: Change and Remove set the old assignment's end date to today; new assignments start today; a future end date is optional. Only MGM grants. Source = PAM, manually defined = true.

## Business rules: Email templates

- BR-EML-01: PAM shall enforce this business rule: Placeholders: (replaced when a template is chosen; Appian: PAM_RULE_convertEmailTemplateToEmailText):
  - ###FAIN###: Grant FAIN
  - ###RecipientName###: Recipient name
  - ###UEINumber###: Recipient UEI
  - ###NumOfDays###: Days until UEI expiration
  - ###ExpirationDate###: UEI registration expiration date
  - ###DocumentNumber###: Document number the alert is on
  - ###ObligationPeriod###: Budget start (minimum) "to" budget end (maximum) of that document number
  - Placeholder: ###DueDate###; Value: Bulleted list "FAIN \
  - ###FFRItems###: Table: Award Number (document number), Reporting Period, Reporting Frequency, Report Due Date for the grant's overdue SF-425 reports
  - Known defect: the No Drawdown template shows an empty Obligation Period in some cases; fill it from the current document number.
  - Used by: FR-EML-01
- BR-EML-02: PAM shall enforce this business rule: Template list: (GMPA_EMAIL_TEMPLATE; only active ones offered):
  - ID: 3; Name: UEI 30 Day Reminder; Offered when the record has: UEI Exp 30 Days
  - ID: 4; Name: UEI 60 Day Reminder; Offered when the record has: UEI Exp 60 Days
  - ID: 5; Name: UEI Expired Reminder; Offered when the record has: UEI Expired
  - ID: 6; Name: SF-425 Submission Overdue; Offered when the record has: SF-425 Delinquent or Delinquent 14+ Days
  - ID: 7; Name: No Drawdown; Offered when the record has: any No Drawdown alert
  - ID: 8; Name: Full Drawdown; Offered when the record has: Full Drawdown 120 Days
  - ID: 9; Name: Custom Email; Offered when the record has: always
  - ID: 1, 2; Name: UEI Expiring in 30 Days / in # of Days; Offered when the record has: inactive, not offered
  - A UEI 120-day reminder template exists in the code (PAM_EMAIL_TEMPLATE_UEI_EXPIRATION_120DAY_REMINDER). [Confirm] whether it is active.
  - Used by: FR-EML-01
  - Review status: Confirm
- BR-EML-03: PAM shall enforce this business rule: Every email sent from PAM is logged (sender, to, cc, bcc, subject, body, time, grant or recipient, template type) and creates a history event.
- BR-EML-04: PAM shall enforce this business rule: The PAM shared mailbox is BCC'd on user-sent emails and account emails

## Send Email templates

- TPL-01: PAM shall offer the Send Email template 'UEI 120 / 60 / 30 Day Reminder'. Body: "This is a courtesy message to inform you that the SAM.gov registration for ###RecipientName### with UEI ###UEINumber### is set to expire on ###ExpirationDate###. This is your [120 / 60 / 30]-day reminder to renew your registration at SAM.gov to avoid any delays with accessing your grant. Be sure to verify that your organization's information is up to date and accurate."
  - Each template ends "If you have any questions, please contact your Grants Management Team. Thank you," followed by the sender's signature line.
  - ID assigned in this document (08 section 5 has no IDs); template list and placeholders: BR-EML-01, BR-EML-02
- TPL-02: PAM shall offer the Send Email template 'UEI Expired Reminder'. Body: "…the SAM.gov registration for ###RecipientName### with UEI ###UEINumber### has expired on ###ExpirationDate###. Please start the renewal process for your UEI registration at SAM.gov to access your grant."
  - Each template ends "If you have any questions, please contact your Grants Management Team. Thank you," followed by the sender's signature line.
  - ID assigned in this document (08 section 5 has no IDs); template list and placeholders: BR-EML-01, BR-EML-02
- TPL-03: PAM shall offer the Send Email template 'SF-425 Submission Overdue'. Body: "…your Federal Financial Report (FFR) SF-425 for grant ###FAIN### is overdue. Please submit your financial report as soon as possible through Payment Management Services (PMS) to resolve compliance issues. The following FFR SF-425 submission(s) is/are overdue: ###FFRItems###"
  - Each template ends "If you have any questions, please contact your Grants Management Team. Thank you," followed by the sender's signature line.
  - ID assigned in this document (08 section 5 has no IDs); template list and placeholders: BR-EML-01, BR-EML-02
- TPL-04: PAM shall offer the Send Email template 'No Drawdown'. Body: "…there has been no drawdown of funds for Grant ###FAIN### and Document Number ###DocumentNumber### with Obligation Period from ###ObligationPeriod###. All funds should be utilized within the obligation period."
  - Each template ends "If you have any questions, please contact your Grants Management Team. Thank you," followed by the sender's signature line.
  - ID assigned in this document (08 section 5 has no IDs); template list and placeholders: BR-EML-01, BR-EML-02
- TPL-05: PAM shall offer the Send Email template 'Full Drawdown'. Body: "…there has been a full drawdown of funds for Grant ###FAIN### and Document Number ###DocumentNumber### with Obligation Period from ###ObligationPeriod###. No additional funds will be available for the remainder of the obligation period. We may choose to review transactions and reach back if any questions or concerns arise."
  - Each template ends "If you have any questions, please contact your Grants Management Team. Thank you," followed by the sender's signature line.
  - ID assigned in this document (08 section 5 has no IDs); template list and placeholders: BR-EML-01, BR-EML-02
- TPL-06: PAM shall offer the Send Email template 'Custom Email'. Body: Empty body for the user to write
  - Each template ends "If you have any questions, please contact your Grants Management Team. Thank you," followed by the sender's signature line.
  - ID assigned in this document (08 section 5 has no IDs); template list and placeholders: BR-EML-01, BR-EML-02

## Validations, banners, pop-ups and messages

- VAL-13: PAM shall implement this UI rule: Field validation. Where: Send Email; Field: To; Rule: At least one valid address; semicolon-separated; Message: "Separate each email address with a semi-colon (;)" (instruction); invalid → "Email must be a valid email address"
- VAL-14: PAM shall implement this UI rule: Field validation. Where: Send Email; Field: Subject, Body; Rule: Required; Message: "A value is required"
- VAL-15: PAM shall implement this UI rule: Field validation. Where: Add/Edit Recipient Contact; Field: Full Name; Rule: Required; letters, spaces, hyphen, apostrophe, period; Message: "A value is required" / "Enter a valid name" [Confirm]
- VAL-16: PAM shall implement this UI rule: Field validation. Where: Add/Edit Recipient Contact; Field: Organization; Rule: Required (recipient UEI); Message: "A value is required"
- VAL-17: PAM shall implement this UI rule: Field validation. Where: Add/Edit Recipient Contact; Field: Email; Rule: Required; general email pattern ^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$; max 255; read-only on edit; Message: "Email must be a valid email address"
- VAL-18: PAM shall implement this UI rule: Field validation. Where: Add/Edit Recipient Contact; Field: Phone; Rule: Optional; 10 digits, optional extension; shown "(123) 111-2222 EXT. 1234"; Message: "Enter a valid phone number" [Confirm]
- VAL-19: PAM shall implement this UI rule: Field validation. Where: Edit Grantor Assignment; Field: Action per role; Rule: Change / Keep / Remove required for each role; Message: "A value is required"
- VAL-20: PAM shall implement this UI rule: Field validation. Where: Edit Grantor Assignment; Field: Assignee; Rule: Required when Change; Message: "A value is required"
- VAL-21: PAM shall implement this UI rule: Field validation. Where: Edit Grantor Assignment; Field: End Date; Rule: Optional; must be after today; Message: "End date must be in the future" [Confirm]
- POP-09: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Send Email, no contacts; Text: "There are no recipient contacts on this grant. Add a recipient contact before sending an email." [Confirm] exact text; Buttons: Close, Add Recipient Contact
- POP-10: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Send Email, Custom template; Text: "You have selected the Custom Email template. Review and fill in the message body before sending." (today's text has a doubled "and")
- POP-11: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Add Contact to grant; Text: "Only contacts created in PAM can be associated to grants through PAM. To associate existing contacts to grants, users should adjust directly in source systems."
- POP-12: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Edit non-PAM contact; Text: "Users are only able to edit the Comment field for Recipient Contacts that are pulled from other sources. To make any additional changes to the Recipient Contact data, refer to the source system."; Buttons: Cancel, Save
- POP-13: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Edit PAM-created contact; Text: "Users are able to edit all fields for Recipient Contacts that were originally created in PAM." Email field: info icon - email is the key; create a new contact to change it; Buttons: Cancel, Save
- POP-16: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Edit Grantor Assignment save; Title: Confirmation; Text: Lists changed, removed and kept assignments per grant; Buttons: Back, Save
- MSG-01: PAM shall implement this UI rule: Success or info message. When: Email sent; Text: Confirmation screen: email sent to [addresses] [Confirm]
- MSG-02: PAM shall implement this UI rule: Success or info message. When: Contact created; Text: Confirmation screen with contact name and grants [Confirm]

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
