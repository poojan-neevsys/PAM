# PAM - Manage Payment Approvals (MPA) - requirements (Baseline v2, December 6, 2026)

## Background

PAM (Post-Award Manager) supports the Administration for Children and Families (ACF) Office of Grants Management (OGM). It consolidates grant data from GrantSolutions, PMS and SAM.gov, raises alerts, and lets staff decide payment requests, email recipients and update grant assignments. This pack is part of the requirements for rebuilding PAM without Appian, preserving its functional behavior, role permissions, data semantics and key interfaces. Target: Angular single-page UI, Java 21 / Spring Boot 3 services, MySQL 8, keeping the existing schema plus the documented additions.

In scope: Home, Grants, Grant Detail, Recipients, Contacts, reports, payment approvals (MPA), email, assignment and contact changes behind production-off switches, shared grids, alerts, metrics, Management, administration and the nightly data refresh.

Test boundary: synthetic or masked data only; test-mode email and stubs for SSO, Upstream and PMS; no live PMS decisions or agency writes. Items marked [Confirm], known defects and open decisions (D-0NN) stay visible for review; they are not approved answers.

Source: PAM source package, Baseline v2, December 6, 2026 (user_story folder). Requirement IDs are the source IDs. IDs assigned in this document: PERM-nn (rows of the 07 role and permission matrix) and TPL-nn (08 email template bodies). NFR-MNT-04.2 and NFR-MNT-05.2 stand for the RTM trace keys NFR-MNT-04#2 and NFR-MNT-05#2. Not supplied to nStory: 13_User_Stories.md (withheld fallback backlog).

Packs: PAM_01_Payment_Approvals.md (Manage Payment Approvals (MPA), 98 requirements); PAM_02_Shared_UI.md (Shared behavior, grids, saved filters and export, 41 requirements); PAM_03_Home_Grants_Recipients.md (Home, Grants, Grant Detail and Recipients, 46 requirements); PAM_04_Contacts_Assignments_Email.md (Contacts, assignments, email and history, 51 requirements); PAM_05_Reports_Alerts.md (Reports and alerts, 44 requirements); PAM_06_Management_Admin_Jobs.md (Management, metrics, administration and scheduled processing, 42 requirements); PAM_07_NonFunctional_Technical.md (Non-functional, technical and acceptance requirements, 81 requirements); PAM_00_All.md (all 403).

## Manage Payment Approvals (MPA)

- FR-MPA-01: PAM shall provide Intake from PMS email. PAM receives each email sent to the MPA intake address (one address per environment; setting pam.mpa.intakeAddress).
  - Applies to every FR-MPA requirement: A recipient asks PMS for a payment outside normal rules; PMS emails the request to PAM; PAM routes it to reviewers; a GMS or GMO decides in PAM or by replying to an email; PAM emails the decision back to PMS. Flow: PF-01 to PF-05.
  - AC1: Only emails from allowed sender domains are processed, and only while intake is switched on (pam.mpa.processing) (BR-MPA-60). Others are stored and ignored.
  - AC2: The email (from, to, cc, subject, plain and HTML body, attachments) is stored in PAM_EMAIL_RECEIVED; attachments are kept with the request.
  - AC3: PAM reads the document number (discretionary or non-discretionary), subaccount, payee account, requested amount and request reason from the subject and body together (BR-MPA-61 to 64).
  - AC4: PAM creates the payment request with Request ID, received time, due time (BR-MPA-01/02), a decision key (random UUID), and status Open (if a grant was found) or Needs Routing.
  - AC5: A history event "Request Created" is written; PAM then routes the request (FR-MPA-02).
  - AC6: If the parsed grant is not in PAM yet, PAM asks Upstream for that grant and loads it before routing (PF-01, "Upstream Ingest Ad Hoc").
  - Business rules: BR-MPA-60, BR-MPA-61, BR-MPA-62, BR-MPA-63, BR-MPA-64, BR-MPA-01, BR-MPA-02, BR-MPA-65, BR-MPA-66
  - Process flow: PF-01
  - Related requirements: FR-MPA-02
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-02: PAM shall provide Automatic routing. Owners = the grant's active, primary GMS and GMO assignments (sources: GrantSolutions primary assignment or PAM) plus every active Payment Review Inbox of the grant's grant program (BR-MPA-10 to 14).
  - AC1: Owners are stored as a semicolon list (ASSIGNED_EMAILS); history event "Request is Routed".
  - AC2: Each owner receives "You Have a Payment Request Assignment for Document Number [doc #]" (08, email N-01). On re-routing, only new owners are emailed unless the document number changed.
  - AC3: If no grant or no owner is found, status = Needs Routing and an "[Action Required] Unable to Process Payment Request [ID]" email goes to the dead-letter mailbox (setting pam.mpa.deadLetterMailbox).
  - Business rules: BR-MPA-10, BR-MPA-11, BR-MPA-12, BR-MPA-13, BR-MPA-14
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-03: PAM shall provide Payment Requests queue. Home → Payment Requests (title "Payment Requests Queue"). Tabs with live counts, shown only when they have items: Active, Needs Routing, Overdue, Due Soon ("Due in 1 Day"), Archive.
  - Columns (Active, Needs Routing, Overdue, Due Soon): Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s).
  - Archive adds Decision, Decision By, Decision On; default sort newest received first.
  - Filters: Portfolio, Region, Grant Program, Program Office, Recipient, GMM/MGM, GMS, GMO, Alert; Archive adds Decision, Decision By, Decision On.
  - AC1: Each tab's count equals its rows (BR-MPA-40); counts refresh after any action and about every 30 seconds (BR-MPA-41).
  - AC2: Needs Routing rows can have empty FAIN, Recipient and Owner(s). A Request ID can carry more than one FAIN.
  - AC3: Dates show as MM/DD/YYYY HH:MM AM/PM ET.
  - Business rules: BR-MPA-40, BR-MPA-41
  - Screen capture: 03_Payment_Requests_Queue_Active.png, 04_Payment_Requests_Queue_Needs_Routing.png, 05_Payment_Requests_Queue_Overdue.png, 06_Payment_Requests_Queue_Archive.png
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-04: PAM shall provide Payment Request Detail. Tabs: Request Information (default), Emails, History. (Notes tab out of scope.)
  - Banners at top (FR-MPA-12).
  - Status Tracker (stepper): Request Received → Needs Routing / Routed → In Review → Decision. Completed steps green, current step highlighted, later steps grey; shows Cancelled when cancelled.
  - Request Summary: Received Date, Due Date (both MM/DD/YYYY HH:MM AM/PM), Request Reason (and Other detail), Requested Amount.
  - Owners: list of owner emails.
  - Grant Summary: FAIN(s), Recipient, Grant Program, Document Number, Subaccount and Payee Account numbers.
  - Financial Summary for the grant(s) (FR-GDP-06 columns; one line per grant when a document number links to two grants).
  - Original Email Request: the PMS email as received.
  - Emails tab: every email received and sent for the request (assignment, reminders, decision, already-decided replies), each viewable.
  - History tab: every event with user and time; field changes show field name, old value, new value, user; amounts shown as currency.
  - Related requirements: FR-MPA-12, FR-GDP-06
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-05: PAM shall provide Actions by state. (BR-MPA-03, 21)
  - Needs Routing (not overdue): Update Routing, Update Request, Cancel
  - Open / In Review, reason not Return of Funds: Approve, Reject, Update Routing, Update Request, Cancel
  - Open / In Review, reason = Return of Funds: Confirm Return of Funds, Update Routing, Update Request, Cancel
  - Overdue (routed or not): Cancel only
  - Approved, Rejected, Cancelled, Return of Funds: None (read-only)
  - Cancel is always the right-most button.
  - Business rules: BR-MPA-03
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
  - Open decision D-002 (Critical, Payment decision permissions): Existing feature-group access is broad; owners-only is unresolved; report detail read-only access also unconfirmed. Raise a question; do not decide.
- FR-MPA-06: PAM shall provide Update Request. Pop-up with Request Reason (dropdown, BR-MPA-30), "Other Reason" text (shown when Other is chosen; 2–32 characters), Requested Amount; Cancel and Save. Every changed field is logged ("Request Reason changed from X to Y").
  - Business rules: BR-MPA-30
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-07: PAM shall provide Update Routing. Pop-up with intro text (08) and a choice (both unselected at first): Document Number or Sub Account and Payee Account Numbers, plus an Owners list (add, edit, remove email rows).
  - AC1: Leading and trailing spaces are trimmed before matching; input format is checked (BR-MPA-65).
  - AC2: Next opens Confirm Updated Routing Info showing document number, FAIN(s), Recipient and each grant's PMS status. If nothing matches, the fields are empty and Confirm is disabled; Back returns.
  - AC3: Confirm re-runs routing (FR-MPA-02), moves the tracker to In Review, logs "Document Number changed from…", "Subaccount Number changed from…", "Payee Account Number changed from…", "Owners changed from…", and emails new owners.
  - AC4: Owner emails must be valid addresses (08).
  - Business rules: BR-MPA-65
  - Related requirements: FR-MPA-02
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-08: PAM shall provide Approve. Approve → if Request Reason or Requested Amount is empty, the Update Request form opens first ("A value is required" on each empty field) → Next → pop-up Confirm Approval: "Please confirm the approval for this payment request. PMS will be notified of the decision at email address [requester address]." plus a line that the action cannot be undone once confirmed (added in GC-2544; [Confirm] exact wording from the Test environment). → Cancel / Confirm.
  - AC1: Status = Approved; decision user, time, source (In App) and the grant's PMS amounts at that moment (authorized, charged, disbursed, expired) are stored.
  - AC2: Decision email to PMS, owners copied (08, N-04). Logged on the Emails tab.
  - AC3: Green banner "Payment Request Approved By: [user] On: [date]". Tracker = Decision. The request leaves Active and My Assigned Payment Requests and appears in Archive.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-09: PAM shall provide Reject. Same as Approve, plus a required Reason for Rejection (8–255 characters). Pop-up Confirm Rejection (same wording with "rejection"). Red banner "Payment Request Rejected By: [user] On: [date]" with the reason. Status = Rejected.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-10: PAM shall provide Cancel. Pop-up Confirm Cancellation: "Payment requests should only be cancelled if the request was created erroneously. The payment request will be marked as "Cancelled" and no email correspondence will be sent out." Required Reason for Cancellation (8–255 characters). Blue banner "Payment Request Cancelled By: [user] On: [date]" with the reason. No email to PMS. Decision source recorded.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-11: PAM shall provide Confirm Return of Funds. Pop-up with Response to Request (required choice of the two options in BR-MPA-24).
  - AC1: Choosing the reopen option shows an Action Required pop-up (exact text in 08).
  - AC2: Status = Return of Funds; email to PMS with the chosen option's exact wording; owners copied with the remaining steps.
  - AC3: Banner "Return of Funds Selected" with the option text; for reopen, a reminder that a GrantSolutions action is still needed.
  - Business rules: BR-MPA-24
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-12: PAM shall provide Banners. Banners.
  - Needs Routing: "Payment Request needs routing. Update the routing information to add all necessary information to route the request properly."
  - Before due: "Approval due in N business days." / on the due day: "Approval due today."
  - After due: "Approval is overdue (as per three business day rule by 8 PM ET). Please cancel this request and follow up with the Requestor to resubmit if necessary."
  - After decision: Approved (green), Rejected (red, with reason), Cancelled (blue, with reason), Return of Funds Selected.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-13: PAM shall provide Decision by email reply. The assignment email has Approve, Reject and Cancel links. Each opens a pre-filled email to the decision address with the text "*DO NOT EDIT THIS MESSAGE*", Decision, Payment Request ID and Decision Key. (PF-03)
  - AC1: PAM accepts the reply only from an allowed domain, while intake is on, and only if the Decision Key matches the request.
  - AC2: The first valid decision wins. Any later decision (in PAM or by email) gets the reply "A Decision Has Already Been Submitted" (08, N-05) and changes nothing.
  - AC3: Email decisions record source = Email; a rejection made by email records the reason "Decision via email".
  - AC4: Cancel by email sets Cancelled and sends no email to PMS.
  - Process flow: PF-03
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-14: PAM shall provide Daily notification emails. At 8:00 AM ET each day (PF-04):
  - "Notification - Payment Request(s) Pending Action": requests (Open or Needs Routing) that become overdue during the next business day; says "Tomorrow", or "Monday" when run on a Friday or Saturday.
  - "Notification - Payment Request(s) Overdue": requests that became overdue during the previous business day; sent once only.
  - Each lists Payment Request ID (link), Request Status, Required Action ("Payment Approval Decision" or "Update Routing Information"), and Due Time (pending) or Document Number (overdue).
  - Recipients: all owners of the listed requests; if any listed request is Needs Routing, the dead-letter mailbox too.
  - Process flow: PF-04
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-15: PAM shall provide Alerts on payment requests. Tags PmtReq Needs Routing, PmtReq Overdue, PmtReq Due Soon, PmtReq Pending (BR-MPA-70) on the queue, report, Home and the related grant.
  - Business rules: BR-MPA-70
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
- FR-MPA-16: PAM shall provide Test mode. When pam.mpa.testMode is on, every MPA email (assignment, reminders, decisions, needs-routing) goes only to the test list (pam.mpa.testRecipients) instead of real addresses. It must be on in every non-production environment.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): FEATURE_MPA; email decision conditions; confirm owners-only
  - Data (RTM; verify against 09): PAM_WF_PAYMENT_REQUEST; PAM_EMAIL_RECEIVED; PAM_EMAIL_SENT; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY
  - Current status: Live (non-prod)

## Roles and permissions

- PERM-02: PAM shall enforce this role permission: Page access. Reports (all report pages, including Payment Request Alerts): visible to ALL_USERS.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-03: PAM shall enforce this role permission: Page access. Home → Payment Requests (queue): visible to FEATURE_MPA.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-04: PAM shall enforce this role permission: Page access. Payment Request Detail: visible to FEATURE_MPA (read-only from the report for others: [Confirm]).
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-17: PAM shall enforce this role permission: Action permission. Approve, Reject, Confirm Return of Funds (Payment Request Detail): allowed for FEATURE_MPA; Not overdue, not decided; reason and amount set. [Confirm] owners-only.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-18: PAM shall enforce this role permission: Action permission. Update Request, Update Routing (Payment Request Detail): allowed for FEATURE_MPA; Not overdue, not decided.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-19: PAM shall enforce this role permission: Action permission. Cancel payment request (Payment Request Detail): allowed for FEATURE_MPA; Not decided (allowed when overdue).
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).

## Process flows

- PF-01: PAM shall support the process flow 'Payment request intake (PMS email → payment request)'. Receive the PMS email and attachments; check the intake switch and allowed sender domain; parse the request and match its grant, loading a valid missing grant from Upstream first. Create the request and decision key, calculate its due time, record history, and initiate routing. Source notes: Steps:
  - PMS emails the intake address. PAM stores the email and attachments.
  - If intake is off or the sender's domain is not allowed, stop (BR-MPA-60).
  - Parse the text (BR-MPA-61, 62) and find the grant (BR-MPA-63). If the grant is missing from PAM but valid in Upstream, load it first (BR-MPA-64).
  - Create the request with status Open or Needs Routing, Request ID (BR-MPA-66), due time (BR-MPA-01/02) and a random decision key.
  - Write "Request Created" and route (PF-02).
  - Linked requirements: FR-MPA-01
  - Business rules: BR-MPA-60, BR-MPA-61, BR-MPA-63, BR-MPA-64, BR-MPA-66, BR-MPA-01, BR-MPA-02
- PF-02: PAM shall support the process flow 'Routing and assignment email'. On creation or routing change, identify active primary GMS/GMO owners and active payment-review inboxes. Combine the recipients. If none exist, set Needs Routing and send to the dead-letter mailbox. Otherwise store assigned emails and assignment history. Notify all owners if the document number changed or no previous owners exist; otherwise notify only newly assigned owners. Display the request in the assigned queue.
- PF-03: PAM shall support the process flow 'Decision (in PAM or by email reply)'. In PAM, choose Approve, Reject or Return of Funds; supply required reason and amount, update the request first, and confirm the PMS address. For an email decision, validate the allowed sender domain, intake switch and decision key. Ignore invalid requests; return an already-submitted response for a decided request. Cancel records status and audit information without emailing PMS. Other decisions record decision user, time, source and PMS amount snapshot, reply to the original PMS subject, copy owners, log history and archive. Return of Funds offers two choices: no reopening for miscellaneous receipts, or reopen in GrantSolutions and re-close; display the Action Required popup only for reopening. Source notes: Return of Funds detail:
  - Linked requirements: FR-MPA-13
- PF-04: PAM shall support the process flow 'Daily MPA notifications (8:00 AM ET)'. At 8 AM ET, find Open and Needs Routing requests due on the next or previous business day. Send the Pending Action notification for tomorrow or Monday and the Overdue notification once. Include request identifiers, status, actions and due date or document number as applicable. Notify assigned owners and the dead-letter mailbox for Needs Routing; send nothing when no requests qualify.
  - Linked requirements: FR-MPA-14
- PF-05: PAM shall support the process flow 'Update Routing (manual)'. Enter a document number or a subaccount and payee; trim and validate the values. Optionally change owners. Display the matched document, FAINs, recipient and per-grant PMS details for confirmation. If no match exists, leave match details blank and disable confirmation; allow Back. On confirmation, save and audit the change, set the tracker to In Review and reroute using PF-02.
- PF-08: PAM shall support the process flow 'Payment request lifecycle'. Requests begin Open or Needs Routing. Update Routing can return Needs Routing to Open when matched. Approve, Reject, Return of Funds and Cancel create terminal states, subject to the decision rules. Due Soon and Overdue are calculated, not stored decision states. Terminal requests are read-only; maintain tracker and audit history. Source notes: Notes: Overdue and Due Soon are calculated from the due time, not stored. Stored statuses are Open, Needs Routing, Approved, Rejected, Cancelled, Return of Funds. Status Tracker steps: Request Received → Needs Routing/Routed → In Review → Decision.

## Business rules: Intake and parsing

- BR-MPA-60: PAM shall enforce this business rule: Accept or ignore: An incoming email is processed only if intake processing is on and the sender's domain is in the allowed list (today: the ACF agency domain and the contractor domain; setting pam.mpa.allowedSenderDomains). (Appian: PAM_RULE_checkEmailDomain, PAM_BOOL_IS_MPA_PROCESSING.)
  - Used by: FR-MPA-01
- BR-MPA-61: PAM shall enforce this business rule: Parse order: Join subject and body with " | " and search, in order: discretionary document number; if none, non-discretionary document number; subaccount number; payee account number; requested amount (first "$" amount); request reason (first reason from BR-MPA-30 found in the text, in list order). (Appian: PAM_RULE_parseDataFromEmailBody.)
  - Used by: FR-MPA-01
- BR-MPA-62: PAM shall enforce this business rule: Patterns: (Appian constants; use as-is):
  - Discretionary document number: (?<![@%])\b\d{2}([A-Z]{2,3})(?:\d{4,10})(?:C3|C5|C6)?
  - Non-discretionary document number: \s\b\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})
  - Subaccount: (?<![\w@.%])[A-Z]{4}\d{2}(?![\w@%])|(?<![\w@.%])\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})(?![\w@%])|(?<![\w@.%])[A-Z]{3}\d{3}(?![\w@%])
  - Payee account: (?<![\w@.%/])(?=.*\d)(?=.*[a-zA-Z])[a-zA-Z\d]{4,5}[G|P|B|V|D|A|F][1-9]?(?![\w@%>])
  - Amount: \$[0-9.,]*
  - Used by: FR-MPA-01
- BR-MPA-63: PAM shall enforce this business rule: Finding the grant: If both subaccount and payee account were found, look up the PMS line item (document number detail) with that subaccount and payee account, status not C, remaining > 0. Then look up the PMS document number summary by the parsed document number, or else by the line item's document number. From it take grant key, FAIN, recipient UEI, recipient name, GrantSolutions module and grant program. If nothing is found, the request has no grant (Needs Routing). Combined FAINs (two grants) are split and each resolved (R19).
  - Used by: FR-MPA-01
- BR-MPA-64: PAM shall enforce this business rule: Missing grant in PAM: If the document number is valid in Upstream but the grant is not yet in PAM, load that grant from Upstream on demand, then route.
  - Used by: FR-MPA-01
- BR-MPA-65: PAM shall enforce this business rule: Manual routing input: (Update Routing): trim spaces; document number must match ^(?<!@)\d{2}([A-Z]{2,3})(?:\d{4,10})(?:C3|C5|C6)?$ or ^\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})$; subaccount must match ^[A-Z]{4}\d{2}$ or ^\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})$.
  - Used by: FR-MPA-01, FR-MPA-07
- BR-MPA-66: PAM shall enforce this business rule: Request ID: Format PA-NNNNNNNN-YYYYMMDD: the 8-digit zero-padded database ID, then the received date. Example pattern: PA-00000123-20260101 (made up). (Appian: request ID set to YYYYMMDD at creation, then "PA-" + padded ID prepended. An older rule, PAM_RULE_getPaymentRequestId, built PA-YYYYMMDD-#### and is not used.) Mask real IDs in any shared material.
  - Used by: FR-MPA-01

## Business rules: Due time and status

- BR-MPA-01: PAM shall enforce this business rule: Received before 8:00 PM ET → due 8:00 PM ET on the 3rd business day after the received date.
  - Used by: FR-MPA-01
  - Open decision D-003 (High, Business-day calculation): Current excludes weekends, not federal holidays; holiday treatment unresolved. Raise a question; do not decide.
- BR-MPA-02: PAM shall enforce this business rule: Received at or after 8:00 PM ET → due 8:00 PM ET on the 4th business day.
  - Business days are Monday-Friday. Federal holidays are not excluded today. [Confirm] whether to exclude them.
  - Implementation note: Appian decides "after 8 PM" by checking the server (GMT) hour (00:00-03:59 GMT in daylight time, 01:00-04:59 GMT in standard time) and stores due = 20:00 ET. Build it directly in ET.
  - Examples: Thu 11/19 5:00 PM → Tue 11/24 8:00 PM. Thu 11/19 9:00 PM → Wed 11/25 8:00 PM.
  - Used by: FR-MPA-01
  - Review status: Confirm
  - Open decision D-003 (High, Business-day calculation): Current excludes weekends, not federal holidays; holiday treatment unresolved. Raise a question; do not decide.
- BR-MPA-03: PAM shall enforce this business rule: Overdue: At the due time an undecided request (routed or not) is Overdue; only Cancel is available. (The R19 "5 business days" lock no longer applies.)
  - Used by: FR-MPA-05
  - Open decision D-009 (High, Payment decision at exact deadline): At due time BR-MPA-03 says overdue; BR-MPA-70 uses due < now. Raise a question; do not decide.
- BR-MPA-04: PAM shall enforce this business rule: Due Soon: Undecided and the due time is after now and before the same clock time on the next business day. (Appian: alertTagMpaOverdue.)
- BR-MPA-05: PAM shall enforce this business rule: Statuses stored: Open, Needs Routing, Approved, Rejected, Cancelled, Return of Funds. Shown statuses: In Progress (= Open), Needs Routing, Overdue and Due Soon (calculated), Approved, Rejected, Cancelled, Return of Funds. Decided = Approved, Rejected, Cancelled, Return of Funds; decided requests are read-only and only in Archive. Lifecycle diagram: 06, PF-08.
- BR-MPA-06: PAM shall enforce this business rule: Decision snapshot: When a decision is made (Approve, Reject, Return of Funds), store the grant document number's PMS totals at that moment: authorized, charged, disbursed, expired (RECORDED_* columns).

## Business rules: Routing and owners

- BR-MPA-10: PAM shall enforce this business rule: Path: Parsed document number → PMS document number summary → grant → grant program.
  - Used by: FR-MPA-02
- BR-MPA-11: PAM shall enforce this business rule: Owners: = union (no duplicates) of:
  - emails of contacts with an active, primary assignment on the grant whose role includes GMS Assignment or GMO Assignment and whose source is GrantSolutions primary assignment ("GMM User Primary Assignment") or PAM; and
  - every active Payment Review Inbox address of the grant's grant program.
  - For two grants (split FAIN), owners of both are combined. (Appian: PM "PAM Payment Approval Routing".)
  - Used by: FR-MPA-02
- BR-MPA-12: PAM shall enforce this business rule: Inactive inboxes are never used (R20.1).
  - Used by: FR-MPA-02, FR-MGT-08
- BR-MPA-13: PAM shall enforce this business rule: No grant, or no owners → Needs Routing, and the dead-letter mailbox is emailed
  - Used by: FR-MPA-02
- BR-MPA-14: PAM shall enforce this business rule: On re-route, if the document number changed or there were no owners before, email all owners; otherwise email only owners added.
  - Used by: FR-MPA-02

## Business rules: Visibility and actions

- BR-MPA-21: PAM shall enforce this business rule: Any user who can open the request can act on it: [Confirm] whether to limit to owners.
  - Review status: Confirm
  - Open decision D-002 (Critical, Payment decision permissions): Existing feature-group access is broad; owners-only is unresolved; report detail read-only access also unconfirmed. Raise a question; do not decide.

## Business rules: Decisions

- BR-MPA-22: PAM shall enforce this business rule: Request Reason and Requested Amount are required before Approve, Reject or Return of Funds
- BR-MPA-23: PAM shall enforce this business rule: Reject needs Reason for Rejection (8-255 characters); Cancel needs Reason for Cancellation (8-255 characters). Both show in the banner and history.
- BR-MPA-24: PAM shall enforce this business rule: Return of Funds options (exact; also used in the PMS email)
  - "ACF will not reopen the document number. Please process funds as miscellaneous receipts."
  - "ACF will work to reopen the document number so the funds can be credited to the appropriate grant."
  - (A third label, "Account Already Open & Process Funds Under the Award", exists in the code but is not offered.)
  - Used by: FR-MPA-11
- BR-MPA-25: PAM shall enforce this business rule: A Response to Request is required for Return of Funds
- BR-MPA-26: PAM shall enforce this business rule: Reopen does not reopen anything in PAM; the GMS/GMO must act in GrantSolutions, PMS reapplies funds,: then the document number is re-closed. The Action Required pop-up and the GrantSolutions reminder appear only for reopen.
- BR-MPA-27: PAM shall enforce this business rule: Banner title "Return of Funds Selected" for both options
- BR-MPA-28: PAM shall enforce this business rule: Cancel sends no email to PMS: Approve, Reject and Return of Funds email the requester (the PMS sender) and copy all owners.
- BR-MPA-29: PAM shall enforce this business rule: Decision source is stored: "In App" for decisions in PAM, "Email" for email replies. Not shown on screen.
- BR-MPA-30: PAM shall enforce this business rule: Request Reasons: Closed Grant Refund, Expired Payment, Journal Voucher, Reasonableness Check, Restricted Grant, Return of Funds, Other. Other requires a detail of 2-32 characters.
  - Used by: FR-MPA-06
- BR-MPA-32: PAM shall enforce this business rule: First valid decision wins: A second decision (any channel) is ignored and the sender gets "A Decision Has Already Been Submitted".

## Business rules: Decision by email

- BR-MPA-33: PAM shall enforce this business rule: Parsing an email decision: decision = "Approved" if the subject contains "Approved", else "Rejected" if it contains "Rejected", else "Cancelled"; Payment Request ID taken from the subject after "Payment Request"; Decision Key = the 36 characters after "Decision Key (DO NOT EDIT): " in the body. Accept only if the sender domain is allowed, intake is on, and the key matches the request's key.

## Business rules: Queue

- BR-MPA-40: PAM shall enforce this business rule: Each tab's count equals its rows
  - Used by: FR-MPA-03
- BR-MPA-41: PAM shall enforce this business rule: Counts and lists update after any action without a browser refresh; the page also refreshes about every 30 seconds after activity.
  - Used by: FR-MPA-03

## Business rules: Notifications

- BR-MPA-50: PAM shall enforce this business rule: Daily run: at 8:00 AM ET (setting pam.mpa.reminderTime):
  - Pending window: due time from the start to the end of the next business day (Friday → Monday; Saturday → Monday), status Open or Needs Routing.
  - Overdue window: due time within the previous business day (Monday → Friday), status Open or Needs Routing.
  - One email per window listing all matching requests; To = all their owners (deduplicated); plus the dead-letter mailbox if any request is Needs Routing. Overdue requests are notified once only.
  - Required Action text: Needs Routing → "Update Routing Information"; otherwise "Payment Approval Decision". Missing document number shows "Unavailable".

## Business rules: Payment request alerts

- BR-MPA-70: PAM shall enforce this business rule: For undecided requests: PmtReq Needs Routing when status is Needs Routing; PmtReq Overdue when due < now; PmtReq Due Soon per BR-MPA-04; otherwise PmtReq Pending (due > now). A request can carry Needs Routing plus one time-based tag.
  - Used by: FR-MPA-15, FR-ALR-02
  - Open decision D-009 (High, Payment decision at exact deadline): At due time BR-MPA-03 says overdue; BR-MPA-70 uses due < now. Raise a question; do not decide.

## Business rules: Payment Review Inboxes

- BR-MPA-80: PAM shall enforce this business rule: One row per grant program and email: ID = grant program key + "###" + email. Email must be valid and in the ACF agency domain. The Add pop-up lists only programs with no active inbox. Removing sets inactive; re-adding re-activates. Every change is logged with user and time.

## Notification emails

- N-01: PAM shall send the system email Payment request assigned. Sent to all owners (or new owners only on re-route).
  - Applies to every MPA email: From <NO_REPLY_ADDRESS> with display name "No Reply"; HTML; test mode sends only to the test list. Placeholders in ###…###. "Original email" block = From, Sent, To, CC, Subject and the original PMS email text.
  - Subject: "You Have a Payment Request Assignment for Document Number ###DocumentNumber###"
  - Body: "Hello, There is a PMS Payment Approval Request that has been assigned to you in the Post-Award Manager (PAM). A decision is due within three (3) business days. Payment Request ID: ###PaymentRequestId### / Date Received: ###ReceivedDate### / Date Due By: ###DueDate### / Grant #: ###GrantNumber### / Document #: ###DocumentNumber### / Recipient Name: ###RecipientName### / Requested Amount: ###RequestedAmount### / [Approve] [Reject] links — Approve or Reject this request by clicking on the preceding links. The decision will be communicated to PMS and a confirmation email will be generated. [Cancel] link — Cancel if this request was created (1) erroneously, (2) for an account in Payment Restriction, or (3) for an account on Do Not Pay status. Once a request is cancelled, no further email correspondence will be sent out. Please continue to handle the request outside of PAM until further notice. Additionally, you can view this request [here]. Thank you, PAM Support Team" + original email + attachments.
  - Approve/Reject/Cancel links open a pre-filled email to <MPA_DECISION_ADDRESS> (N-02).
- N-02: PAM shall send the system email Decision reply (pre-filled by the links).
  - ***DO NOT EDIT THIS MESSAGE*** / The following information will be sent to PAM for processing: / Decision: [Approved | Rejected | Cancelled] / Payment Request ID: PA-XXXXXXXX-YYYYMMDD / Decision Key (DO NOT EDIT): [36-character key]
  - Subject contains the decision word and "Payment Request PA-…".
- N-03: PAM shall send the system email Needs routing. Sent to <DEAD_LETTER_MAILBOX>.
  - Subject: "[Action Required] Unable to Process Payment Request ###PaymentRequestId###"
  - Body: "Hello, We received a Payment Request, but were unable to identify an associated GMO, GMS, or Payment Review Inbox for routing. Please update the routing information for Payment Request ###PaymentRequestId###. Please note that the Payment Request will expire in three (3) business days from the original received date, regardless of its routing status. Cancel if this request was created (1) erroneously, (2) for an account in Payment Restriction, or (3) for an account on Do Not Pay status. Once a request is cancelled, no further email correspondence will be sent out. Please continue to handle the request outside of PAM until further notice. If you have any questions, please contact <PAM_SUPPORT_MAILBOX>. Thank you, PAM Support Team" + original email.
- N-04: PAM shall send the system email Decision to PMS (Approved / Rejected). To: PMS requester (original sender); CC: all owners.
  - Subject: "RE: [original subject]"
  - Body: "Hello, A decision has been made on your Payment Approval Request ###PaymentRequestId###. Decision: ###Decision### / Document #: ###DocumentNumber### / Decision User: ###DecisionUser### / Decision Date: ###DecisionDate### Thank you, PAM Support Team" + original email.
- N-04b: PAM shall send the system email Return of Funds to PMS. same recipients.
  - Subject: "RE: [original subject]"
  - Body: "Hello, A Return of Funds decision has been made on your Request ###PaymentRequestId###. [chosen option text] Document #: … Decision User: … Decision Date: … Thank you!" + original email. The owners' copy also summarizes the remaining GrantSolutions steps for the reopen option.
- N-05: PAM shall send the system email Decision already submitted. Sent to the person who tried the second decision.
  - Subject: "A Decision Has Already Been Submitted"
  - Body: "Hello, A decision has already been submitted for ###PaymentRequestId###. Please note that only the first valid decision will be recorded, and any additional submissions have been disregarded. If you have any questions, please contact <PAM_SUPPORT_MAILBOX>. Thank you, PAM Support Team"
- N-06: PAM shall send the system email Pending action (daily). To: owners of listed requests (+ dead-letter mailbox if any Needs Routing).
  - Subject: "Notification - Payment Request(s) Pending Action"
  - Body: "Hello, The following Payment Requests are set to become overdue [Tomorrow | Monday]. As a reminder, Payment Requests must be completed within three (3) business days from the day the request was received. You are assigned to one or more of the following Payment Requests. Please complete before expiration." Table: Payment Request ID (link) | Request Status | Required Action | Due Time (e.g. "9:25 AM EST"). "Thank you, PAM Support Team"
- N-07: PAM shall send the system email Overdue (daily, once per request).
  - Subject: "Notification - Payment Request(s) Overdue"
  - Body: "Hello, The following Payment Requests were pending decision, but are now overdue, as three (3) business days have elapsed since the requests were received. You are assigned to one or more of the following Payment Requests. Please review and follow up with the Requestor to resubmit if necessary. No further notifications will be sent regarding these requests." Table: Payment Request ID | Request Status | Required Action | Document Number. "Thank you, PAM Support Team"

## Validations, banners, pop-ups and messages

- VAL-01: PAM shall implement this UI rule: Field validation. Where: Update Request, Approve, Reject; Field: Request Reason; Rule: Required; Message: "A value is required"
- VAL-02: PAM shall implement this UI rule: Field validation. Where: Update Request, Approve, Reject; Field: Requested Amount; Rule: Required, number ≥ 0, currency; Message: "A value is required"
- VAL-03: PAM shall implement this UI rule: Field validation. Where: Update Request; Field: Other Reason; Rule: Required when reason = Other; 2-32 characters; input stops at 32; Message: [Confirm] message text; behavior per GC-2177
- VAL-04: PAM shall implement this UI rule: Field validation. Where: Reject; Field: Reason for Rejection; Rule: Required, 8-255 characters; Message: "Reason for Reject action is required. Enter description between 8-255 characters in length."
- VAL-05: PAM shall implement this UI rule: Field validation. Where: Cancel; Field: Reason for Cancellation; Rule: Required, 8-255 characters; Message: Same message as VAL-04 (today's text; [Confirm] whether to say "Cancel")
- VAL-06: PAM shall implement this UI rule: Field validation. Where: Return of Funds; Field: Response to Request; Rule: One option required; Message: "A value is required"
- VAL-07: PAM shall implement this UI rule: Field validation. Where: Update Routing; Field: Routing option; Rule: One of Document Number / Sub Account and Payee Account Numbers; Message: "A value is required"
- VAL-08: PAM shall implement this UI rule: Field validation. Where: Update Routing; Field: Document Number; Rule: Trimmed; format BR-MPA-65; Message: No match → Confirm button disabled, fields empty
- VAL-09: PAM shall implement this UI rule: Field validation. Where: Update Routing; Field: Subaccount + Payee Account; Rule: Both required; trimmed; format BR-MPA-65; Message: Same as VAL-08
- VAL-10: PAM shall implement this UI rule: Field validation. Where: Update Routing; Field: Owner email rows; Rule: Valid email; Message: "Email must be a valid email address"
- BAN-01: PAM shall implement this UI rule: Banner on Payment Request Detail. When: Needs Routing; Color: Yellow; Text: "Payment Request needs routing. Update the routing information to add all necessary information to route the request properly."
- BAN-02: PAM shall implement this UI rule: Banner on Payment Request Detail. When: Undecided, due in N business days; Color: Blue; Text: "Approval due in N business days."
- BAN-03: PAM shall implement this UI rule: Banner on Payment Request Detail. When: Undecided, due today; Color: Yellow; Text: "Approval due today."
- BAN-04: PAM shall implement this UI rule: Banner on Payment Request Detail. When: Overdue; Color: Red; Text: "Approval is overdue (as per three business day rule by 8 PM ET). Please cancel this request and follow up with the Requestor to resubmit if necessary."
- BAN-05: PAM shall implement this UI rule: Banner on Payment Request Detail. When: Approved; Color: Green; Text: "Payment Request Approved" - By: [user] On: [M/D/YYYY]
- BAN-06: PAM shall implement this UI rule: Banner on Payment Request Detail. When: Rejected; Color: Red; Text: "Payment Request Rejected" - By: [user] On: [M/D/YYYY]. Note: [reason, or "Decision via email"]
- BAN-07: PAM shall implement this UI rule: Banner on Payment Request Detail. When: Cancelled; Color: Blue; Text: "Payment Request Cancelled" - By: [user] On: [M/D/YYYY]. Note: [reason, or "Decision via email"]
- BAN-08: PAM shall implement this UI rule: Banner on Payment Request Detail. When: Return of Funds; Color: Blue; Text: "Return of Funds Selected" - the chosen option text; for reopen also: "Since you have selected the Re-Open option, you will need to take action in GrantSolutions to re-open the document number and then eventually re-close once the processing has been completed."
- POP-01: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Approve → Next; Title: Confirm Approval; Text: "Please confirm the approval for this payment request. PMS will be notified of the decision at email address [requester address]." + cannot-be-undone line [Confirm]; Buttons: Cancel, Confirm
- POP-02: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Reject → Next; Title: Confirm Rejection; Text: "Please confirm the rejection for this payment request. PMS will be notified of the decision at email address [requester address]." + cannot-be-undone line; Buttons: Cancel, Confirm
- POP-03: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Cancel; Title: Confirm Cancellation; Text: "Payment requests should only be cancelled if the request was created erroneously. The payment request will be marked as "Cancelled" and no email correspondence will be sent out." + Reason for Cancellation; Buttons: Cancel, Confirm
- POP-04: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Confirm Return of Funds; Title: Return of Funds; Text: "PMS will be notified once the decision is made." + "Response to Request" options (BR-MPA-24); Buttons: Cancel, Next/Confirm
- POP-05: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Reopen option chosen; Title: Action Required; Text: "Since you have selected the Re-Open option, you will need to take action in GrantSolutions to re-open the document number and then eventually re-close once the processing has been completed."; Buttons: OK
- POP-06: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Update Routing; Title: Update Routing Info; Text: Intro: "Routing based on the Document Number -or- Sub Account + Payee Account Numbers. If a match is found, the request will be routed to the assigned GMS, GMO, and corresponding Payment Request Inbox email addresses associated to the Grant Program."; Buttons: Cancel, Next
- POP-07: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Update Routing → Next; Title: Confirm Updated Routing Info; Text: Document number, FAIN(s), Recipient, PMS status per grant; Buttons: Back, Confirm (disabled if no match)
- POP-08: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Update Request; Title: Update Request; Text: Request Reason, Other Reason, Requested Amount; Buttons: Cancel, Save
- MSG-09: PAM shall implement this UI rule: Success or info message. When: Missing value in emails; Text: "Unavailable" (document number not known)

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
