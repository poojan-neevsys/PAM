# 03 — Business Rules (v2)

Rule IDs: **BR-[area]-[number]**. Where a rule comes straight from the current Appian code, the Appian object name is given so it can be checked. "Today" and "now" mean US Eastern time unless stated. Where the Appian code and an older document disagree, the code is what runs today and is the rule to build; differences are noted.

**v2 additions:** alert display order and colors, UEI Registration Missing, exact New Recipient rule, assignment status rules, grant date calculations, PMS email parsing and Request ID format, how the due time is stored, Due Soon and Pending definitions, owner query, decision snapshot, email-decision parsing, daily notification windows, inbox rules, Home metrics, MPA metrics.

---

## 1. General

**BR-GEN-01 Readable PMS status.** O → OPEN, P → PENDING, R → REOPENED, C → CLOSED; anything else → UNKNOWN on screens that show a status filter, blank elsewhere. (Appian: `UPV2_CALC_PMS_STATUS_READABLE`.) Screen labels use title case: Open, Pending, Reopened, Closed, Unknown, "Reopened/Pending", "No Open PMS Data", "No Open PMS Data, Expired Project Period" (labels exist in `GMPA_TEXT_LABEL_AWARD_STATUS_*`).

**BR-GEN-02 Active grant.** A grant is active unless its PMS status is CLOSED.

**BR-GEN-03 Remaining amount.** For a document number: Remaining = Authorized − Disbursed − Expired when Authorized > 0, never below 0; otherwise 0. (Appian: `UPV2_CALC_PMS_REMAINING_AMOUNT`.)

**BR-GEN-04 Current document number.** The grant's current document number is the one flagged current (latest budget year; `IS_CURRENT_DOCNUMBER`). Drawdown alerts use only the current document number.

**BR-GEN-05 Discretionary.** A grant is discretionary when its grant program category is DISCRETIONARY.

**BR-GEN-06 Data start.** PAM holds ACF grants whose project period starts on or after October 1, 2019.

**BR-GEN-07 Role order.** Grantor roles GMS, GMO, PO, PAO; recipient roles AO (shown from "Grant ADO" in Upstream), PI/PD. Sort order everywhere: GMS 1, GMO 2, PO 3, PAO 4, ADO/AO 5, PI/PD 6, others 7. (Appian: `roleSortOrder` on CRMDB Grant Assignment.) Several people in one role: alphabetical by name.

**BR-GEN-08 GMM vs MGM.** GMM grants get assignments from GrantSolutions and cannot be edited in PAM. MGM grants are assigned in PAM.

**BR-GEN-09 Obligation period buckets** (Grants page chart), using the grant's current budget period and today:
- In first 120 days: today − budget start ≤ 120.
- In last 120 days: budget end − today ≤ 120 and ≥ 0.
- In between first and last 120 days: neither of the above and today ≤ budget end.
- Outside of obligation period end date: today > budget end.
If a period is shorter than 240 days, "first 120 days" wins. **[Confirm]** the tie rule against the Test environment counts.

**BR-GEN-10 Grant date calculations** (Appian calculated fields on SBR Grant; all null when the grant is CLOSED):
- Days since project start = today − grant start date.
- Days until project end = grant end date − today ("Days Until Project Period End Date").
- Days since budget period start = today − budget start; days until budget period end = budget end − today.
- In last budget period = budget end date equals grant end date.
- In first budget period = budget start date equals grant start date.
- Budget quarter = 1st Quarter (≤ 90 days since budget start), 2nd (≤ 180), 3rd (≤ 270), 4th (≤ 365).
- Starting quarter (federal fiscal) = Q1 Grant if the grant starts Oct–Dec, Q2 Jan–Mar, Q3 Apr–Jun, Q4 Jul–Sep.
- For CLOSED grants: days since grant end = today − grant end date.

**BR-GEN-11 Counts on recipients.** Active Grants = the recipient's grants not CLOSED; Closed Grants = CLOSED. Contacts: Active Grants on a contact = its assigned grants not CLOSED.

**BR-GEN-12 Document number to grants.** A document number normally belongs to one grant; it can belong to at most two (typical for entitlement grants). Show both where the screen lists grant data for a document number.

---

## 2. Alerts

**BR-ALR-00 Alert catalogue.** Alert types and IDs (`GMPA_ALERT_TYPE`, `GMPA_INT_ALERT_TYPE_ID_*`): No GMO 1, No GMS 2, SF-425 Delinquent 3, SF-425 Delinquent 14+ Days 4, SF-425 Review 5, SF-425 Review 14+ Days 6, UEI Exp 60 Days 7, UEI Exp 30 Days 8, UEI Expired 9, PAA Active 45+ Days 10, PAA Active 1+ Year 11, PAA Past End Date 12, PAA Open 13, NCC 90 Days Until Close 14, NCC 30 Days Until Close 15, NCC Past End Date 16, NCC Open 17, No Draw 120 Days 18, No Draw 90 Days 19, No Draw 180+ Days 20, Full Draw 120 Days 21, No PO 22, No PAO 23, Carryover Available 24, Closeout Ready 25, Closeout Period 26, Closeout Past Due 27, UEI Exp 120 Days 28. Calculated by PAM in addition: New Recipient, UEI Registration Missing, PmtReq Needs Routing, PmtReq Overdue, PmtReq Due Soon, PmtReq Pending.

Current display labels (after GC-2621): "Full Drawdown in 120 Days", "No Drawdown in 90 / 120 / 180 Days", "SF-425 Delinquent", "SF-425 Delinquent 14+ Days", "SF-425 Review", "SF-425 Review 14+ Days", "UEI Registration Missing", "UEI Expired", "UEI Expiring in 120 / 60 / 30 Days" (grid tags: "UEI Exp 120 Days" etc.).

**BR-ALR-01 Display order.** When a record has several alerts, show them in this order (Appian: `PAM_RULE_sortAlerts`): New Recipient; UEI Expired; UEI Exp 30 Days; UEI Exp 60 Days; UEI Exp 120 Days; UEI Registration Missing; PmtReq Needs Routing; PmtReq Overdue; PmtReq Due Soon; PmtReq Pending; SF-425 Review 14+ Days; SF-425 Review; SF-425 Delinquent 14+ Days; SF-425 Delinquent; NCC Open; NCC Past End Date; NCC 30 Days Until Close; NCC 90 Days Until Close; PAA Open; PAA Past End Date; PAA Active 1+ Year; PAA Active 45+ Days; Carryover Available; Closeout Past Due; Closeout Ready; Closeout Period; Full Drawdown 120 Days; No Drawdown 180+ Days; No Drawdown 120 Days; No Drawdown 90 Days; No GMS; No GMO; No PO; No PAO. In Alert filter dropdowns, list alerts alphabetically.

**BR-ALR-02 Grid tag colors** (background / text) (Appian: `PAM_RULE_getAlertColors`):
- Red (#F4E3DB / #B50909): SF-425 Review 14+ Days, SF-425 Delinquent 14+ Days, Closeout Past Due, UEI Expired, PmtReq Overdue.
- Blue (#E7F6F8 / #2E6276): UEI Exp 120 Days, Full Drawdown 120 Days, Carryover Available, No GMS, No GMO, No PO, No PAO, UEI Exp 60 Days, PAA Active 1+ Year, NCC 90 Days Until Close, New Recipient; also the default.
- Yellow (#FAF3D1 / #7A591A): SF-425 Review, SF-425 Delinquent, No Drawdown 180+ Days, NCC 30 Days Until Close, PAA Active 45+ Days, UEI Exp 30 Days, PmtReq Pending, PmtReq Due Soon.
- Grey (#E9E9E9 / #434343): No Drawdown 90 Days, Closeout Period, NCC Past End Date, PAA Past End Date.
- Green (#ECF3EC / #005C0F): Closeout Ready.

**BR-ALR-03 Detail-page alert cards** (background, icon, icon color):
- Info, blue (#EAF6F8, info-circle, #336A90): No GMS, No GMO, No PAO, No PO, PAA Open, NCC Open, UEI Exp 60 Days, Full Drawdown 120 Days, Carryover Available, New Recipient; default.
- Warning, yellow (#FFFBF4, exclamation-triangle, #FFA800): SF-425 Delinquent, SF-425 Review, UEI Exp 30 Days, No Drawdown 180+ Days, PmtReq Pending, PmtReq Due Soon.
- Error, red (#FFF5F5, exclamation-circle, #DE0037): SF-425 Delinquent 14+ Days, SF-425 Review 14+ Days, UEI Expired, PmtReq Overdue.
- Success, green (#ECF3EC, info-circle, #005C0F): Closeout Ready.
- Neutral, grey (#E9E9E9, info-circle, #555555): Closeout Period, UEI Exp 120 Days, No Drawdown 90 Days.
- Closeout Past Due: #FFF5F5, exclamation-triangle, #DE0037.

**BR-ALR-04 When alerts are calculated.** Grant, document number, SF-425, application and UEI alerts are recalculated after the nightly load (stored as active rows in `GMPA_ALERT`; Appian also keeps a per-record tag in the `_Z` tables). An alert is "raised" the first night its condition is true and "cleared" the first night it is false; both are history events. Payment request alerts are calculated live (BR-MPA-70). No alert is raised on a CLOSED grant except where stated.

### Assignment alerts (grant)
**BR-ALR-10** No GMS / No GMO / No PO / No PAO: the grant is not CLOSED and has no **active** assignment with that role (BR-ASG-01). One alert per missing role. (Appian: `UPV2_FINALIZE_GRANT_ALERT_ASSIGNMENT_HELPER`.)

### Carryover and closeout (grant)
**BR-ALR-20 Carryover Available.** Grant not CLOSED; discretionary; current budget end date before the grant end date (not in last year); and at least one earlier document number (minimum budget start before the current budget start) has Remaining > 0. (Appian: `UPV2_FINALIZE_GRANT_ALERT_CARRYOVER`.)

Closeout (Appian: `UPV2_FINALIZE_GRANT_ALERT_CLOSEOUT`): grant not CLOSED, no document number CLOSED, all SF-425 reports complete. Days since end = today − grant end date.
**BR-ALR-21 Closeout Ready:** 0 < days ≤ 90.
**BR-ALR-22 Closeout Period:** 90 < days ≤ 365. (Code label "Closeout Available"; use "Closeout Period".)
**BR-ALR-23 Closeout Past Due:** days > 365.
Note: the Appian SF-425-complete check always passes (logic error). **[Confirm]** with OGM whether to apply the intended check (every report HQ APPROVED or HQ REJECTED).

### SF-425 (document number)
(Appian: `UPV2_CALC_PMS_AGENCYSTATUSFFR_ALERT_SF425`; not raised when the grant is CLOSED.)
**BR-ALR-30 SF-425 Delinquent:** no submit date, due date present, due date ≤ today and > today − 14.
**BR-ALR-31 SF-425 Delinquent 14+ Days:** no submit date, due date ≤ today − 14.
**BR-ALR-32 SF-425 Review:** submitted, due date present, no agency review date, status not HQ APPROVED / HQ REJECTED, submit date ≤ today and > today − 14.
**BR-ALR-33 SF-425 Review 14+ Days:** as Review, submit date ≤ today − 14.
Tile names: Submissions Overdue (= Delinquent), Submissions Overdue 14+ Days, Approvals Overdue (= Review), Approvals Overdue 14+ Days.

### Drawdown (current document number)
(Appian: `UPV2_CALC_PMS_GRANTSUMMARY_ALERT_DRAWDOWN`.) Grant not CLOSED, Authorized > 0. Days = today − minimum budget start date. First match wins:
**BR-ALR-40 No Drawdown 180+ Days:** days ≥ 180, Charged = 0, Disbursed = 0.
**BR-ALR-41 No Drawdown 120 Days:** 120 ≤ days < 180, Charged = 0, Disbursed = 0.
**BR-ALR-42 No Drawdown 90 Days:** 90 ≤ days < 120, Charged = 0, Disbursed = 0.
**BR-ALR-43 Full Drawdown 120 Days:** days ≤ 120, Authorized − Charged = 0 and Authorized − Disbursed = 0.
Sort on the Drawdown report: Full 120, No 180+, No 120, No 90.

### Applications (PAA and NCC)
(Appian: `UPV2_CALC_APPLICATION_ALERT_PAA_NCC`.) Not complete = status not COMPLETE. First match wins.
PAA (type POST AWARD AMENDMENT), days = today − received date:
**BR-ALR-44 PAA Active 45+ Days:** 45 ≤ days < 365, not complete, grant not CLOSED.
**BR-ALR-45 PAA Active 1+ Year:** days ≥ 365, not complete, grant not CLOSED.
**BR-ALR-46 PAA Past End Date:** not complete, and grant CLOSED or grant end date ≤ today.
NCC (type NON-COMPETING CONTINUATION), days = budget end date − today:
**BR-ALR-47 NCC 90 Days Until Close:** 31 ≤ days ≤ 90, not complete, grant not CLOSED, not in last budget period.
**BR-ALR-48 NCC 30 Days Until Close:** 0 ≤ days ≤ 30, same conditions.
**BR-ALR-49 NCC Past End Date:** not complete, and grant CLOSED, or grant end ≤ today, or in last budget period.
**BR-ALR-50a PAA Open / NCC Open:** any open application of that type that has none of the above.
"Days Since Received" column = today − received date for applications not COMPLETE on grants not CLOSED, else blank.

### UEI and recipient (recipient; shown on all its grants)
(Appian: `UPV2_CALC_RECIPIENT_REGISTRATION_ALERT_UEI`.) Days = registration expiration date − today.
**BR-ALR-50 UEI Exp 120 Days:** 60 < days ≤ 120.
**BR-ALR-51 UEI Exp 60 Days:** 30 < days ≤ 60.
**BR-ALR-52 UEI Exp 30 Days:** 0 < days ≤ 30.
**BR-ALR-53 UEI Expired:** days ≤ 0.
**BR-ALR-54 UEI Registration Missing:** the recipient's UEI has no SAM registration record. **[Confirm]** whether it is limited to recipients with active grants.

**BR-ALR-60 New Recipient** (exact, from Appian calculated fields):
1. A grant is a **new grant** when it is not CLOSED, it is in its first budget period (budget start date = grant start date), and it started 365 days ago or less.
2. Count the recipient's new grants, but only when the recipient has no CLOSED grants, or its closed grants ended 1,460 days (4 years) or more ago.
3. The recipient gets **New Recipient** when it has at least one active grant and that count equals its number of active grants (every active grant is new).
The alert shows on Recipient Detail, on Grant Detail for each of its grants, in grids and filters, and on the New Recipient report.

---

## 3. Assignments

**BR-ASG-01 Active assignment.** An assignment is active when it is flagged active and: start ≤ today and (no end date or end ≥ today), or no start date and end ≥ today. (Appian: `isActiveAssignment`.)

**BR-ASG-02 Assignment status** (Contacts tab, Contact Detail): **Upcoming** if start date > today and the grant is not CLOSED; **Expired** if end date < today or the grant is CLOSED; otherwise **Active**. Colors: Active #82C272, Upcoming #005FAA, Expired #9D9D9D.

**BR-ASG-03 Primary role.** Primary assignments are roles GMS Assignment, GMO Assignment, PO Assignment, PAO Assignment, Grant PI/PD, Grant ADO. A contact can hold several roles on one grant (stored comma-separated).

**BR-ASG-04 Edits.** Change and Remove set the old assignment's end date to today; new assignments start today; a future end date is optional. Only MGM grants. Source = PAM, manually defined = true.

---

## 4. Manage Payment Approvals (MPA)

### Intake and parsing
**BR-MPA-60 Accept or ignore.** An incoming email is processed only if intake processing is on and the sender's domain is in the allowed list (today: the ACF agency domain and the contractor domain; setting `pam.mpa.allowedSenderDomains`). (Appian: `PAM_RULE_checkEmailDomain`, `PAM_BOOL_IS_MPA_PROCESSING`.)

**BR-MPA-61 Parse order.** Join subject and body with " | " and search, in order: discretionary document number; if none, non-discretionary document number; subaccount number; payee account number; requested amount (first "$" amount); request reason (first reason from BR-MPA-30 found in the text, in list order). (Appian: `PAM_RULE_parseDataFromEmailBody`.)

**BR-MPA-62 Patterns** (Appian constants; use as-is):
- Discretionary document number: `(?<![@%])\b\d{2}([A-Z]{2,3})(?:\d{4,10})(?:C3|C5|C6)?`
- Non-discretionary document number: `\s\b\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})`
- Subaccount: `(?<![\w@.%])[A-Z]{4}\d{2}(?![\w@%])|(?<![\w@.%])\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})(?![\w@%])|(?<![\w@.%])[A-Z]{3}\d{3}(?![\w@%])`
- Payee account: `(?<![\w@.%/])(?=.*\d)(?=.*[a-zA-Z])[a-zA-Z\d]{4,5}[G|P|B|V|D|A|F][1-9]?(?![\w@%>])`
- Amount: `\$[0-9.,]*`

**BR-MPA-63 Finding the grant.** If both subaccount and payee account were found, look up the PMS line item (document number detail) with that subaccount and payee account, status not C, remaining > 0. Then look up the PMS document number summary by the parsed document number, or else by the line item's document number. From it take grant key, FAIN, recipient UEI, recipient name, GrantSolutions module and grant program. If nothing is found, the request has no grant (Needs Routing). Combined FAINs (two grants) are split and each resolved (R19).

**BR-MPA-64 Missing grant in PAM.** If the document number is valid in Upstream but the grant is not yet in PAM, load that grant from Upstream on demand, then route.

**BR-MPA-65 Manual routing input** (Update Routing): trim spaces; document number must match `^(?<!@)\d{2}([A-Z]{2,3})(?:\d{4,10})(?:C3|C5|C6)?$` or `^\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})$`; subaccount must match `^[A-Z]{4}\d{2}$` or `^\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})$`.

**BR-MPA-66 Request ID.** Format `PA-NNNNNNNN-YYYYMMDD`: the 8-digit zero-padded database ID, then the received date. Example pattern: PA-00000123-20260101 (made up). (Appian: request ID set to YYYYMMDD at creation, then "PA-" + padded ID prepended. An older rule, `PAM_RULE_getPaymentRequestId`, built PA-YYYYMMDD-#### and is not used.) Mask real IDs in any shared material.

### Due time and status
**BR-MPA-01** Received before 8:00 PM ET → due 8:00 PM ET on the 3rd business day after the received date.
**BR-MPA-02** Received at or after 8:00 PM ET → due 8:00 PM ET on the 4th business day.
- Business days are Monday–Friday. Federal holidays are **not** excluded today. **[Confirm]** whether to exclude them.
- Implementation note: Appian decides "after 8 PM" by checking the server (GMT) hour (00:00–03:59 GMT in daylight time, 01:00–04:59 GMT in standard time) and stores due = 20:00 ET. Build it directly in ET.
- Examples: Thu 11/19 5:00 PM → Tue 11/24 8:00 PM. Thu 11/19 9:00 PM → Wed 11/25 8:00 PM.

**BR-MPA-03 Overdue.** At the due time an undecided request (routed or not) is Overdue; only Cancel is available. (The R19 "5 business days" lock no longer applies.)

**BR-MPA-04 Due Soon.** Undecided and the due time is after now and before the same clock time on the next business day. (Appian: `alertTagMpaOverdue`.)

**BR-MPA-05 Statuses stored:** Open, Needs Routing, Approved, Rejected, Cancelled, Return of Funds. **Shown statuses:** In Progress (= Open), Needs Routing, Overdue and Due Soon (calculated), Approved, Rejected, Cancelled, Return of Funds. Decided = Approved, Rejected, Cancelled, Return of Funds; decided requests are read-only and only in Archive. Lifecycle diagram: `06`, PF-08.

**BR-MPA-06 Decision snapshot.** When a decision is made (Approve, Reject, Return of Funds), store the grant document number's PMS totals at that moment: authorized, charged, disbursed, expired (`RECORDED_*` columns).

### Routing and owners
**BR-MPA-10 Path.** Parsed document number → PMS document number summary → grant → grant program.
**BR-MPA-11 Owners** = union (no duplicates) of:
- emails of contacts with an **active**, **primary** assignment on the grant whose role includes GMS Assignment or GMO Assignment and whose source is GrantSolutions primary assignment ("GMM User Primary Assignment") or PAM; and
- every **active** Payment Review Inbox address of the grant's grant program.
For two grants (split FAIN), owners of both are combined. (Appian: PM "PAM Payment Approval Routing".)
**BR-MPA-12** Inactive inboxes are never used (R20.1).
**BR-MPA-13** No grant, or no owners → Needs Routing, and the dead-letter mailbox is emailed.
**BR-MPA-14** On re-route, if the document number changed or there were no owners before, email all owners; otherwise email only owners added.

### Visibility and actions
**BR-MPA-20** My Assigned Payment Requests = undecided requests whose owner list contains the user's email. Everyone in the payment approval feature group sees the full queue.
**BR-MPA-21** Any user who can open the request can act on it. **[Confirm]** whether to limit to owners.

### Decisions
**BR-MPA-22** Request Reason and Requested Amount are required before Approve, Reject or Return of Funds.
**BR-MPA-23** Reject needs Reason for Rejection (8–255 characters); Cancel needs Reason for Cancellation (8–255 characters). Both show in the banner and history.
**BR-MPA-24** Return of Funds options (exact; also used in the PMS email):
- "ACF will not reopen the document number. Please process funds as miscellaneous receipts."
- "ACF will work to reopen the document number so the funds can be credited to the appropriate grant."
(A third label, "Account Already Open & Process Funds Under the Award", exists in the code but is not offered.)
**BR-MPA-25** A Response to Request is required for Return of Funds.
**BR-MPA-26** Reopen does not reopen anything in PAM; the GMS/GMO must act in GrantSolutions, PMS reapplies funds, then the document number is re-closed. The Action Required pop-up and the GrantSolutions reminder appear only for reopen.
**BR-MPA-27** Banner title "Return of Funds Selected" for both options.
**BR-MPA-28** Cancel sends **no** email to PMS. Approve, Reject and Return of Funds email the requester (the PMS sender) and copy all owners.
**BR-MPA-29** Decision source is stored: "In App" for decisions in PAM, "Email" for email replies. Not shown on screen.
**BR-MPA-30** Request Reasons: Closed Grant Refund, Expired Payment, Journal Voucher, Reasonableness Check, Restricted Grant, Return of Funds, Other. Other requires a detail of 2–32 characters.
**BR-MPA-31** When one document number links to more than one grant, show each grant's PMS status on its own line, in grant order (Financial Summary and Confirm Update Routing; the pop-up also shows the recipient).
**BR-MPA-32** First valid decision wins. A second decision (any channel) is ignored and the sender gets "A Decision Has Already Been Submitted".

### Decision by email
**BR-MPA-33** Parsing an email decision: decision = "Approved" if the subject contains "Approved", else "Rejected" if it contains "Rejected", else "Cancelled"; Payment Request ID taken from the subject after "Payment Request"; Decision Key = the 36 characters after "Decision Key (DO NOT EDIT): " in the body. Accept only if the sender domain is allowed, intake is on, and the key matches the request's key.

### Queue
**BR-MPA-40** Each tab's count equals its rows.
**BR-MPA-41** Counts and lists update after any action without a browser refresh; the page also refreshes about every 30 seconds after activity.

### Notifications
**BR-MPA-50 Daily run** at 8:00 AM ET (setting `pam.mpa.reminderTime`):
- Pending window: due time from the start to the end of the next business day (Friday → Monday; Saturday → Monday), status Open or Needs Routing.
- Overdue window: due time within the previous business day (Monday → Friday), status Open or Needs Routing.
- One email per window listing all matching requests; To = all their owners (deduplicated); plus the dead-letter mailbox if any request is Needs Routing. Overdue requests are notified once only.
- Required Action text: Needs Routing → "Update Routing Information"; otherwise "Payment Approval Decision". Missing document number shows "Unavailable".

### Payment request alerts
**BR-MPA-70** For undecided requests: **PmtReq Needs Routing** when status is Needs Routing; **PmtReq Overdue** when due < now; **PmtReq Due Soon** per BR-MPA-04; otherwise **PmtReq Pending** (due > now). A request can carry Needs Routing plus one time-based tag.

### Payment Review Inboxes
**BR-MPA-80** One row per grant program and email. ID = grant program key + "###" + email. Email must be valid and in the ACF agency domain. The Add pop-up lists only programs with no active inbox. Removing sets inactive; re-adding re-activates. Every change is logged with user and time.

---

## 5. Email templates

**BR-EML-01 Placeholders** (replaced when a template is chosen; Appian: `PAM_RULE_convertEmailTemplateToEmailText`):

| Placeholder | Value |
|---|---|
| `###FAIN###` | Grant FAIN |
| `###RecipientName###` | Recipient name |
| `###UEINumber###` | Recipient UEI |
| `###NumOfDays###` | Days until UEI expiration |
| `###ExpirationDate###` | UEI registration expiration date |
| `###DocumentNumber###` | Document number the alert is on |
| `###ObligationPeriod###` | Budget start (minimum) "to" budget end (maximum) of that document number |
| `###DueDate###` | Bulleted list "FAIN \| report due date" for the grant's SF-425 reports |
| `###FFRItems###` | Table: Award Number (document number), Reporting Period, Reporting Frequency, Report Due Date for the grant's overdue SF-425 reports |

Known defect: the No Drawdown template shows an empty Obligation Period in some cases; fill it from the current document number.

**BR-EML-02 Template list** (`GMPA_EMAIL_TEMPLATE`; only active ones offered):

| ID | Name | Offered when the record has |
|---|---|---|
| 3 | UEI 30 Day Reminder | UEI Exp 30 Days |
| 4 | UEI 60 Day Reminder | UEI Exp 60 Days |
| 5 | UEI Expired Reminder | UEI Expired |
| 6 | SF-425 Submission Overdue | SF-425 Delinquent or Delinquent 14+ Days |
| 7 | No Drawdown | any No Drawdown alert |
| 8 | Full Drawdown | Full Drawdown 120 Days |
| 9 | Custom Email | always |
| 1, 2 | UEI Expiring in 30 Days / in # of Days | inactive, not offered |

A UEI 120-day reminder template exists in the code (`PAM_EMAIL_TEMPLATE_UEI_EXPIRATION_120DAY_REMINDER`). **[Confirm]** whether it is active.

**BR-EML-03** Every email sent from PAM is logged (sender, to, cc, bcc, subject, body, time, grant or recipient, template type) and creates a history event.
**BR-EML-04** The PAM shared mailbox is BCC'd on user-sent emails and account emails.

---

## 6. Metrics

**BR-MET-01 Trend %.** (today's count − count N days ago) ÷ count N days ago × 100, whole number; arrow down for a decrease, up for an increase. If the earlier count is 0, show the count change without a percentage. N = 30 (80 for the UEI report).
**BR-MET-02 User Account Status.** For each license group, Active stacked over Inactive; total = all accounts in the group.
**BR-MET-03 Level.** Drawdown and SF-425 counts exist at document-number and grant level; each tile says which.
**BR-MET-04 Grant Progress (Last 30 Days)** for the user's grants: PAAs Completed (PAA status became COMPLETE), NCCs Completed, SF-425s Completed (SF-425 approved), UEIs Renewed (registration expiration date moved later) — each counted from history events in the last 30 days. **[Confirm]** against the Test environment.
**BR-MET-05 "% over 30 days"** on Home alert cards: share of the card's alerted grants whose alert has been active more than 30 days. **[Confirm]** against the Test environment.
**BR-MET-06 MPA metrics** captured daily with a timestamp: count per status (In Progress, Needs Routing, Overdue, Due in 1 Day, Approved, Rejected, Cancelled), Total Active, and decisions (Decision By, Decision On, Decision); counts must match the Payment Request Alerts report; a failed capture is logged.
**BR-MET-07 Report date range.** Trend charts cover 6 months (Management) or 3 months (reports), starting on the first day of the month N−1 months ago. (Appian: `PAM_RULE_getStartDateForReportsData`.)

---

## 7. Accounts

**BR-ACC-01** 30 days without sign-in → warning email (deactivation in 15 days). 45 days → account deactivated and email sent. Feature switched off in Production today.
**BR-ACC-02** Usernames are lowercase emails. New users are Basic unless made Administrator.
