# Appian PAM reference: Payment Request Detail and payment workflows

Opened from a Request ID link (queue, Home, emails). Menu shows HOME active. Images in appian-ref/08-payment-request-detail/.

## Page frame
- Title: the request ID, bold, "PA-00000110-20261215".
- Page tabs (pill style, uppercase): REQUEST INFORMATION, EMAILS, NOTES, HISTORY. Hover on an inactive tab: light grey box with border.
- Action buttons at the top right, light grey outlined, small uppercase; which ones show depends on the state (below). Hover tooltip on a button, e.g. "Confirm Return of Funds - Process a Return of Funds".
- Banners under the tabs, full width:
  - Yellow (warning triangle): "Payment Request needs routing. Update the routing information to add all necessary information to route the request properly." and "Approval due in N business days."
  - Red (circle !): "Approval is overdue (as per three business day rule by 8 PM ET). Please cancel this request and follow up with the Requestor to resubmit if necessary."
  - Green (check): "Return of Funds Selected" / "Note: <chosen response>" / "By: <user email>" / "On: <date>".
- Left column cards: Status Tracker, Request Summary, Financial Summary (only when routed to a grant), Original Email Request.
- Right column: Notes card when not routed ("No notes to display" with a notes icon); when routed: "Payment Request Owner(s)" card and "Grant Summary" card.

## Status Tracker
- Four steps on a line. Done steps: green filled circle with white check, green label, green line between.
- Current step: navy filled circle, navy bold label ("In Review"); a problem step: orange circle with "!" and navy label ("Needs Routing").
- Future steps: grey circle, grey label.
- Labels by state:
  - Not routed: Request Received ✓ - Needs Routing (!) - In Review - Decision.
  - Routed, waiting: Request Received ✓ - Routed ✓ - In Review (current) - Decision.
  - Return of funds done: Request Received ✓ - Routed ✓ - Reviewed ✓ - Return of Funds Finalized ✓ (all green).

## Request Summary card
- Received Date ("12/15/2026 12:37 PM"), Due Date ("12/18/2026 8:00 PM"), Request Reason ("Return of Funds" or "–"), Requested Amount ("$12,545.00" or "–").

## Financial Summary card (routed only)
- Row 1: Budget Period ("10/1/2024 - 9/30/2025"), PMS Status (OPEN), CAN (list, one per line), Remaining Amount.
- Row 2: Authorized Amount, Charged Amount, Disbursed Amount, Expired Amount. Currency "$84,784,693.00".

## Original Email Request card
- Bold labels: From, Sent ("12/15/2026 12:37 PM EST"), To, CC, Subject; then "Body:" and the email body as sent (forwarded text kept).

## Right column when routed
- "Payment Request Owner(s)": label "Owner(s)", then each owner email on its own line.
- "Grant Summary": FAIN (link), Current Document Number, Current PMS Budget Period, Overall Project Period, Grant Program ("CSE - CHILD SUPPORT ENFORCEMENT - STATES"), Grant Type ("Discretionary" / "Non-Discretionary"), GMM/MGM, OGM Portfolio, ...

## Actions by state (buttons at the top right)
- Overdue and not routed: CANCEL only, with the red overdue banner.
- Not routed (needs routing): UPDATE ROUTING, UPDATE REQUEST, CANCEL; yellow needs-routing and due banners.
- Routed, in review: APPROVE, REJECT, UPDATE ROUTING, UPDATE REQUEST, CANCEL; yellow due banner.
- Routed, reason Return of Funds: CONFIRM RETURN OF FUNDS, UPDATE ROUTING, UPDATE REQUEST, CANCEL (no Approve or Reject).
- Decided (e.g. Return of Funds finalized): no action buttons; green banner; the request moves to the ARCHIVE tab.

## Update Routing dialog
- Title "Update Routing". Text: "Routing based on the Document Number -or- Sub Account + Payee Account Numbers. If a match is found, the request will be routed to the assigned GMS, GMO, and corresponding Payment Request Inbox email addresses associated to the Grant Program."
- "Select Routing Option *" radios: "Document Number" / "Sub Account and Payee Account Numbers".
- "Document Number *" text box (or the two account number boxes for the second option).
- CANCEL (outlined) left, NEXT (navy) right.
- NEXT opens "Confirm Update Routing": "Based on your provided Document Number, the Payment Request will be routed to the following grant and recipient:"; a box "Your Provided Document Number" + value; "Linked Information": Grant Number (one or more), Budget Period, PMS Status, Recipient, Owner(s) list. BACK left, CONFIRM right. Then "Action completed" toast.

## Return of Funds dialog (CONFIRM RETURN OF FUNDS)
- Title "Return of Funds".
- Text: "Please confirm the return of funds for this payment request. PMS will be notified of the decision at email address <requester email>."
- Text: "If you need to undo or change your return of funds decision, contact PMS directly through Outlook as it cannot be changed via PAM. (Tip: Check your inbox and Reply All as you will be CC'd on the decision email back to PMS.)"
- "Response to Request" radios:
  - "ACF will not reopen the document number. Please process funds as miscellaneous receipts."
  - "ACF will work to reopen the document number so the funds can be credited to the appropriate grant."
- CANCEL left; CONFIRM right, disabled (grey) until a response is chosen.
- After confirm: green "Return of Funds Selected" banner with the note, By and On; tracker all green; buttons gone; request goes to Archive.

## Emails
### Assignment email (sent after routing; N-01)
- From "No Reply <noreply@acf.hhs.gov>". To: the requester plus the owners.
- Subject: "You Have a Payment Request Assignment for Document Number <doc>".
- Body:
  - "Hello,"
  - "There is a PMS Payment Approval Request that has been assigned to you in the Post-Award Manager (PAM). A decision is due within three (3) business days."
  - Bold labels with values: Payment Request ID; Date Received ("12/15/2026 12:37 PM EST"); Date Due By; Grant # ("2601INSCSS;2501INSCSS"); Document #; Recipient Name; Requested Amount.
  - "Approve or Reject this request by clicking on the preceding links. The decision will be communicated to PMS and a confirmation e[mail will] be generated." (Approve and Reject are links.)
  - "Cancel if this request was created (1) erroneously, (2) for an account in Payment Restriction, or (3) for an account on Do Not Pay s[tatus]. Once a request is cancelled, no further email correspondence will be sent out. Please continue to handle the request outside of P[AM until] further notice." (Cancel is a link.)
  - "Additionally, you can view this request here." (link)
  - "Thank you," / "PAM Support Team"
  - Then the original email quoted under a rule (From, Sent, To, CC, Subject, body).
- (Text in [brackets] was cut off in the screenshot.)

### Overdue email (daily; N-07)
- Subject "Notification - Payment Request(s) Overdue", from No Reply, sent at 8:00 AM.
- Body and table exactly as in appian-ref (34_Email_Payment_Overdue_Notification): Payment Request ID (link), Request Status, Required Action ("Payment Approval Decision"), Due Time ("12/16/2026 8:00 PM EST"), Document Number, Grant Program, Recipient Name, Assigned GMO (email link). "Thank you, PAM Support Team".

## Workflows (user notes + Appian process models)
1. Intake: an email to the PAM intake mailbox creates a payment request. Received time = email time; due = 8:00 PM ET on the third business day.
2. Routing at intake: document number (or sub account + payee account numbers) -> grant -> owners = the grant's assigned GMS and GMO (grant contacts), the recipient's contacts as needed, plus the Payment Review Inbox emails for the grant program.
   - No owner found: the request is in Needs Routing, has no document number or grant on its page, and shows the not-routed layout (Notes card, no Financial or Grant Summary).
3. Update Routing (manual): pick Document Number or Sub Account + Payee Account Numbers, Next, review Linked Information, Confirm. The assignment email (N-01) goes to the requester and owners.
4. Decision: Approve / Reject / Confirm Return of Funds / Cancel. The decision email goes to PMS (requester) with owners CC'd. A decided request moves to the ARCHIVE tab.
5. Daily notifications, every business day at 8:00 AM (process "PAM Payment Approval Trigger Daily Notifications"):
   - Query Payment Requests -> two branches in parallel: "Have Overdue Requests?" -> Send Overdue Emails; "Have Pending Requests?" -> Send Pending Emails -> join -> end.
   - "PAM Payment Approval Send Overdue Emails": Get Assigned Emails and Maps (assignedEmails from the pending map's assign emails) -> Format Request List for HTML -> Have Overdue Payment Requests? -> Send Reminder E-Mail -> Merge -> End. One email per window (Pending, Overdue) listing all matching requests; To = all their owners, deduplicated, plus the dead-letter mailbox if any is Needs Routing; overdue requests are notified once only (BR-MPA-50).
   - Due in 1 day: dayOffset = 3 on Friday, 2 on Saturday, else 1. All date math in GMT: offset 4 hours in daylight saving time, 5 otherwise (EST5EDT).
6. Nightly sync runs every night (grant, contact and financial data refresh; alerts recalculated).

## Not to copy
- The Appian app-grid menu (Process HQ, Admin Console, Appian Designer, ..., "Post-Award Manager (PAM) V1") and the "appian" wordmark are Appian platform chrome; PAM does not need them.

## Rules from Sherkhan's package that settle this page
- Due: received before 8 PM ET -> 8 PM ET on the 3rd business day; at or after 8 PM -> 4th (BR-MPA-01/02).
- Reject and Cancel need a reason of 8-255 characters (BR-MPA-23). Cancel sends no PMS email (BR-MPA-28).
- First decision wins; a second gets "A Decision Has Already Been Submitted" (BR-MPA-32).
- Reasons: Closed Grant Refund, Expired Payment, Journal Voucher, Reasonableness Check, Restricted Grant, Return of Funds, Other (2-32 char detail) (BR-MPA-30).
- Re-route emails all owners if the document number changed or there were none before, else only the added owners (BR-MPA-14).
- Manual routing input patterns: BR-MPA-65.
