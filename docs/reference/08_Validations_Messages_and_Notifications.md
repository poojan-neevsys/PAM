# 08 — Validations, Messages, Banners, Pop-ups and Notification Emails

Exact text from the current Appian application (interfaces, constants and email template files) and the R19/R20 release notes. Keep wording as written unless marked **[Confirm]**. Addresses are shown as placeholders: `<PAM_SUPPORT_MAILBOX>`, `<NO_REPLY_ADDRESS>`, `<DEAD_LETTER_MAILBOX>`, `<MPA_DECISION_ADDRESS>`; real values go in settings (`10`).

---

## 1. Field validations

| ID | Where | Field | Rule | Message |
|---|---|---|---|---|
| VAL-01 | Update Request, Approve, Reject | Request Reason | Required | "A value is required" |
| VAL-02 | Update Request, Approve, Reject | Requested Amount | Required, number ≥ 0, currency | "A value is required" |
| VAL-03 | Update Request | Other Reason | Required when reason = Other; 2–32 characters; input stops at 32 | **[Confirm]** message text; behavior per GC-2177 |
| VAL-04 | Reject | Reason for Rejection | Required, 8–255 characters | "Reason for Reject action is required. Enter description between 8-255 characters in length." |
| VAL-05 | Cancel | Reason for Cancellation | Required, 8–255 characters | Same message as VAL-04 (today's text; **[Confirm]** whether to say "Cancel") |
| VAL-06 | Return of Funds | Response to Request | One option required | "A value is required" |
| VAL-07 | Update Routing | Routing option | One of Document Number / Sub Account and Payee Account Numbers | "A value is required" |
| VAL-08 | Update Routing | Document Number | Trimmed; format BR-MPA-65 | No match → Confirm button disabled, fields empty |
| VAL-09 | Update Routing | Subaccount + Payee Account | Both required; trimmed; format BR-MPA-65 | Same as VAL-08 |
| VAL-10 | Update Routing | Owner email rows | Valid email | "Email must be a valid email address" |
| VAL-11 | Payment Review Inbox | Grant Program | Required; only programs without an active inbox | "A value is required" |
| VAL-12 | Payment Review Inbox | Email (each row) | Required; pattern `^[A-Z0-9'+&%_-]+(\.?[A-Z0-9'+&%_-]+)*@acf.hhs.gov$` (case-insensitive) | "Email must be a valid email address and have an "acf.hhs.gov" domain" |
| VAL-13 | Send Email | To | At least one valid address; semicolon-separated | "Separate each email address with a semi-colon (;)" (instruction); invalid → "Email must be a valid email address" |
| VAL-14 | Send Email | Subject, Body | Required | "A value is required" |
| VAL-15 | Add/Edit Recipient Contact | Full Name | Required; letters, spaces, hyphen, apostrophe, period | "A value is required" / "Enter a valid name" **[Confirm]** |
| VAL-16 | Add/Edit Recipient Contact | Organization | Required (recipient UEI) | "A value is required" |
| VAL-17 | Add/Edit Recipient Contact | Email | Required; general email pattern `^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$`; max 255; read-only on edit | "Email must be a valid email address" |
| VAL-18 | Add/Edit Recipient Contact | Phone | Optional; 10 digits, optional extension; shown "(123) 111-2222 EXT. 1234" | "Enter a valid phone number" **[Confirm]** |
| VAL-19 | Edit Grantor Assignment | Action per role | Change / Keep / Remove required for each role | "A value is required" |
| VAL-20 | Edit Grantor Assignment | Assignee | Required when Change | "A value is required" |
| VAL-21 | Edit Grantor Assignment | End Date | Optional; must be after today | "End date must be in the future" **[Confirm]** |
| VAL-22 | Save Filters As | Name | Required; unique per user and grid; max 100 | "A filter with this name already exists" **[Confirm]** |
| VAL-23 | History filters | Start / End Date | End ≥ Start | "End date must be on or after start date" **[Confirm]** |

Email address rule used in code (`PAM_RULE_isValidEmail`): trimmed; not empty; ≤ 255 characters; no spaces; exactly one "@"; domain has at least one "."; no empty parts between dots; domain characters a–z 0–9 - .; local-part characters a–z 0–9 - . _ + ' & %.

---

## 2. Banners (Payment Request Detail)

| ID | When | Color | Text |
|---|---|---|---|
| BAN-01 | Needs Routing | Yellow | "Payment Request needs routing. Update the routing information to add all necessary information to route the request properly." |
| BAN-02 | Undecided, due in N business days | Blue | "Approval due in N business days." |
| BAN-03 | Undecided, due today | Yellow | "Approval due today." |
| BAN-04 | Overdue | Red | "Approval is overdue (as per three business day rule by 8 PM ET). Please cancel this request and follow up with the Requestor to resubmit if necessary." |
| BAN-05 | Approved | Green | "Payment Request Approved" — By: [user] On: [M/D/YYYY] |
| BAN-06 | Rejected | Red | "Payment Request Rejected" — By: [user] On: [M/D/YYYY]. Note: [reason, or "Decision via email"] |
| BAN-07 | Cancelled | Blue | "Payment Request Cancelled" — By: [user] On: [M/D/YYYY]. Note: [reason, or "Decision via email"] |
| BAN-08 | Return of Funds | Blue | "Return of Funds Selected" — the chosen option text; for reopen also: "Since you have selected the Re-Open option, you will need to take action in GrantSolutions to re-open the document number and then eventually re-close once the processing has been completed." |

History entries use the same wording in bold (for example "**Payment Request Rejected**. [Note: reason]").

---

## 3. Pop-ups and confirmations

| ID | Trigger | Title | Text | Buttons |
|---|---|---|---|---|
| POP-01 | Approve → Next | Confirm Approval | "Please confirm the approval for this payment request. PMS will be notified of the decision at email address [requester address]." + cannot-be-undone line **[Confirm]** | Cancel, Confirm |
| POP-02 | Reject → Next | Confirm Rejection | "Please confirm the rejection for this payment request. PMS will be notified of the decision at email address [requester address]." + cannot-be-undone line | Cancel, Confirm |
| POP-03 | Cancel | Confirm Cancellation | "Payment requests should only be cancelled if the request was created erroneously. The payment request will be marked as "Cancelled" and no email correspondence will be sent out." + Reason for Cancellation | Cancel, Confirm |
| POP-04 | Confirm Return of Funds | Return of Funds | "PMS will be notified once the decision is made." + "Response to Request" options (BR-MPA-24) | Cancel, Next/Confirm |
| POP-05 | Reopen option chosen | Action Required | "Since you have selected the Re-Open option, you will need to take action in GrantSolutions to re-open the document number and then eventually re-close once the processing has been completed." | OK |
| POP-06 | Update Routing | Update Routing Info | Intro: "Routing based on the Document Number -or- Sub Account + Payee Account Numbers. If a match is found, the request will be routed to the assigned GMS, GMO, and corresponding Payment Request Inbox email addresses associated to the Grant Program." | Cancel, Next |
| POP-07 | Update Routing → Next | Confirm Updated Routing Info | Document number, FAIN(s), Recipient, PMS status per grant | Back, Confirm (disabled if no match) |
| POP-08 | Update Request | Update Request | Request Reason, Other Reason, Requested Amount | Cancel, Save |
| POP-09 | Send Email, no contacts | — | "There are no recipient contacts on this grant. Add a recipient contact before sending an email." **[Confirm]** exact text | Close, Add Recipient Contact |
| POP-10 | Send Email, Custom template | — | "You have selected the Custom Email template. Review and fill in the message body before sending." (today's text has a doubled "and") | — |
| POP-11 | Add Contact to grant | — | "Only contacts created in PAM can be associated to grants through PAM. To associate existing contacts to grants, users should adjust directly in source systems." | — |
| POP-12 | Edit non-PAM contact | — | "Users are only able to edit the Comment field for Recipient Contacts that are pulled from other sources. To make any additional changes to the Recipient Contact data, refer to the source system." | Cancel, Save |
| POP-13 | Edit PAM-created contact | — | "Users are able to edit all fields for Recipient Contacts that were originally created in PAM." Email field: info icon — email is the key; create a new contact to change it | Cancel, Save |
| POP-14 | Delete saved filter | Delete Filter | "Delete saved filter [name]?" **[Confirm]** | Cancel, Delete |
| POP-15 | Load More reaches 500 | — | "Maximum number of rows displayed is 500" | — |
| POP-16 | Edit Grantor Assignment save | Confirmation | Lists changed, removed and kept assignments per grant | Back, Save |
| POP-17 | Inbox pencil | — | Tooltip: "Update this Grant Program Routing" | — |

Other labels: "--- Select ---" (dropdown placeholder), "Search using keywords..." (search box), "There are no notes yet…" (Notes, out of scope).

---

## 4. Notification emails (system-sent)

All MPA emails: From `<NO_REPLY_ADDRESS>` with display name "No Reply"; HTML; test mode sends only to the test list. Placeholders in `###…###`. "Original email" block = From, Sent, To, CC, Subject and the original PMS email text.

**N-01 Payment request assigned** — to all owners (or new owners only on re-route).
- Subject: "You Have a Payment Request Assignment for Document Number ###DocumentNumber###"
- Body: "Hello, There is a PMS Payment Approval Request that has been assigned to you in the Post-Award Manager (PAM). A decision is due within three (3) business days. Payment Request ID: ###PaymentRequestId### / Date Received: ###ReceivedDate### / Date Due By: ###DueDate### / Grant #: ###GrantNumber### / Document #: ###DocumentNumber### / Recipient Name: ###RecipientName### / Requested Amount: ###RequestedAmount### / [Approve] [Reject] links — Approve or Reject this request by clicking on the preceding links. The decision will be communicated to PMS and a confirmation email will be generated. [Cancel] link — Cancel if this request was created (1) erroneously, (2) for an account in Payment Restriction, or (3) for an account on Do Not Pay status. Once a request is cancelled, no further email correspondence will be sent out. Please continue to handle the request outside of PAM until further notice. Additionally, you can view this request [here]. Thank you, PAM Support Team" + original email + attachments.
- Approve/Reject/Cancel links open a pre-filled email to `<MPA_DECISION_ADDRESS>` (N-02).

**N-02 Decision reply (pre-filled by the links)**
```
===================================================
***DO NOT EDIT THIS MESSAGE***
The following information will be sent to PAM for processing:
Decision: [Approved | Rejected | Cancelled]
Payment Request ID: PA-XXXXXXXX-YYYYMMDD
Decision Key (DO NOT EDIT): [36-character key]
===================================================
```
Subject contains the decision word and "Payment Request PA-…".

**N-03 Needs routing** — to `<DEAD_LETTER_MAILBOX>`.
- Subject: "[Action Required] Unable to Process Payment Request ###PaymentRequestId###"
- Body: "Hello, We received a Payment Request, but were unable to identify an associated GMO, GMS, or Payment Review Inbox for routing. Please update the routing information for Payment Request ###PaymentRequestId###. Please note that the Payment Request will expire in three (3) business days from the original received date, regardless of its routing status. Cancel if this request was created (1) erroneously, (2) for an account in Payment Restriction, or (3) for an account on Do Not Pay status. Once a request is cancelled, no further email correspondence will be sent out. Please continue to handle the request outside of PAM until further notice. If you have any questions, please contact `<PAM_SUPPORT_MAILBOX>`. Thank you, PAM Support Team" + original email.

**N-04 Decision to PMS (Approved / Rejected)** — To: PMS requester (original sender); CC: all owners.
- Subject: "RE: [original subject]"
- Body: "Hello, A decision has been made on your Payment Approval Request ###PaymentRequestId###. Decision: ###Decision### / Document #: ###DocumentNumber### / Decision User: ###DecisionUser### / Decision Date: ###DecisionDate### Thank you, PAM Support Team" + original email.

**N-04b Return of Funds to PMS** — same recipients.
- Subject: "RE: [original subject]"
- Body: "Hello, A Return of Funds decision has been made on your Request ###PaymentRequestId###. [chosen option text] Document #: … Decision User: … Decision Date: … Thank you!" + original email. The owners' copy also summarizes the remaining GrantSolutions steps for the reopen option.

**N-05 Decision already submitted** — to the person who tried the second decision.
- Subject: "A Decision Has Already Been Submitted"
- Body: "Hello, A decision has already been submitted for ###PaymentRequestId###. Please note that only the first valid decision will be recorded, and any additional submissions have been disregarded. If you have any questions, please contact `<PAM_SUPPORT_MAILBOX>`. Thank you, PAM Support Team"

**N-06 Pending action (daily)** — To: owners of listed requests (+ dead-letter mailbox if any Needs Routing).
- Subject: "Notification - Payment Request(s) Pending Action"
- Body: "Hello, The following Payment Requests are set to become overdue [Tomorrow | Monday]. As a reminder, Payment Requests must be completed within three (3) business days from the day the request was received. You are assigned to one or more of the following Payment Requests. Please complete before expiration." Table: Payment Request ID (link) | Request Status | Required Action | Due Time (e.g. "9:25 AM EST"). "Thank you, PAM Support Team"

**N-07 Overdue (daily, once per request)**
- Subject: "Notification - Payment Request(s) Overdue"
- Body: "Hello, The following Payment Requests were pending decision, but are now overdue, as three (3) business days have elapsed since the requests were received. You are assigned to one or more of the following Payment Requests. Please review and follow up with the Requestor to resubmit if necessary. No further notifications will be sent regarding these requests." Table: Payment Request ID | Request Status | Required Action | Document Number. "Thank you, PAM Support Team"

**N-08 Account deactivation warning (30 days)** — From no-reply; BCC `<PAM_SUPPORT_MAILBOX>`; display "Post-Award Manager".
- Subject: "Post-Award Manager (PAM) Account Deactivation in 15 Days". Body greets the user by full name. **[Confirm]** full body text (HTML in process model).

**N-09 Account deactivated (45 days)**
- Subject: "Post-Award Manager (PAM) Account Deactivated". **[Confirm]** body text.

**N-10 Job failure** — to JOB_ALERT_RECEIVERS when a scheduled job fails (process name, time, error).

## 5. User-sent email templates (Send Email)

Each template ends "If you have any questions, please contact your Grants Management Team. Thank you," followed by the sender's signature line.

| Template | Body (core sentence) |
|---|---|
| UEI 120 / 60 / 30 Day Reminder | "This is a courtesy message to inform you that the SAM.gov registration for ###RecipientName### with UEI ###UEINumber### is set to expire on ###ExpirationDate###. This is your [120 / 60 / 30]-day reminder to renew your registration at SAM.gov to avoid any delays with accessing your grant. Be sure to verify that your organization's information is up to date and accurate." |
| UEI Expired Reminder | "…the SAM.gov registration for ###RecipientName### with UEI ###UEINumber### has expired on ###ExpirationDate###. Please start the renewal process for your UEI registration at SAM.gov to access your grant." |
| SF-425 Submission Overdue | "…your Federal Financial Report (FFR) SF-425 for grant ###FAIN### is overdue. Please submit your financial report as soon as possible through Payment Management Services (PMS) to resolve compliance issues. The following FFR SF-425 submission(s) is/are overdue: ###FFRItems###" |
| No Drawdown | "…there has been no drawdown of funds for Grant ###FAIN### and Document Number ###DocumentNumber### with Obligation Period from ###ObligationPeriod###. All funds should be utilized within the obligation period." |
| Full Drawdown | "…there has been a full drawdown of funds for Grant ###FAIN### and Document Number ###DocumentNumber### with Obligation Period from ###ObligationPeriod###. No additional funds will be available for the remainder of the obligation period. We may choose to review transactions and reach back if any questions or concerns arise." |
| Custom Email | Empty body for the user to write |

Subjects are in `GMPA_EMAIL_TEMPLATE.EMAIL_SUBJECT` (seed data).

## 6. Success and info messages

| ID | When | Text |
|---|---|---|
| MSG-01 | Email sent | Confirmation screen: email sent to [addresses] **[Confirm]** |
| MSG-02 | Contact created | Confirmation screen with contact name and grants **[Confirm]** |
| MSG-03 | Filter saved | Saved filter appears as a chip; no pop-up |
| MSG-04 | Recipients page | "The metrics below are based on Recipients with active grants." |
| MSG-05 | Home | "The metrics below are based on the N Grants assigned to you." |
| MSG-06 | Charts | "Hover over the data visualizations to view tooltips containing labels and their associated values." |
| MSG-07 | Empty grid | "No items available" **[Confirm]** |
| MSG-08 | Recipient without name | "[No Recipient Name] for UEI [UEI]" |
| MSG-09 | Missing value in emails | "Unavailable" (document number not known) |
