# Appian PAM reference: Management

Images in appian-ref/05-management/.

## Management menu (management-menu.png)
- MANAGEMENT caret opens a navy panel: ALERT METRICS, USER METRICS, DASHBOARD METRICS, PAYMENT REVIEW INBOXES (uppercase, white; hovered item bold).

## Alert Metrics
- No page title above; one card titled "Alert Metrics".
- Filters, one row: search + SEARCH; DATE ("Any - Any", date range); CATEGORY; SUB-CATEGORY; then Export, Saved filters, Refresh.
- Grid: Date (default sort descending, ↓ at the right of the header cell), Category, Sub-Category, Count (right-aligned, thousands separators).
- Date format M/D/YYYY (12/2/2026). One row per date + category + sub-category.
- Category examples: Application Alerts - NCC; Application Alerts - PAA; Grants - Application Alerts; Grants - Assignment Alerts; Grants - Carryover Alerts.
- SUB-CATEGORY list (searchable, alphabetical): All Drawdown Alerts, Approved, Cancelled, Carryover Available, Closed, Closeout Available, Closeout Past Due, Closeout Ready, Due Soon, Full Drawdown in 120 Days, In Progress, ..., Reopened, SF - 425 Delinquent, SF-425 Delinquent, SF-425 Delinquent 14+ Days, SF-425 Review, SF-425 Review 14+ Days, UEI Expired, UEI Expiring in 120 Days, UEI Expiring in 30 Days, UEI Expiring in 60 Days, UEI Registration Missing.

## User Metrics (page tabs: USER ACCOUNTS, USER LOGINS, USER ACTIVITY; pill style)
- User Accounts card: filters search + SEARCH, STATUS (default "Active", bold, clear icon); icons Export, Saved filters, Refresh at the far right.
  - Columns: Username (link, dotted underline), Status, Last Login Date & Time ("12/16/2026 3:17 PM EST"), Portfolio Groups (uppercase list, one per line), Role Groups, All Groups (long list, one per line). "–" when empty.
- User Logins card: filters search, TIMESTAMP ("Any - Any"), USERNAME, STATUS (default "Succeeded"); Export, Saved filters, Refresh.
  - Columns: Username, Log In Date & Time (default sort descending), Last Activity Date & Time, Log Out Date & Time, User Activity Duration (hh:mm:ss), Session Duration, Logout Reason (SESSION_EXPIRATION), Status, Source IP, Location (Portal), Browser Info, User UUID, Session UUID. Long headers wrap to two lines.
- User Activity card: filters search, TIMESTAMP, USERNAME, ACTION, RECORD TYPE NAME; Export, Saved filters, Refresh.
  - Columns: Timestamp (default sort descending), Username, Action Type (View Record List, View Site Record View, View Record Dashboard, View Site Interface), Record Type Name, Record Type URL Stub, Identifier, View, Filter, Environment, Site URL Stub. "–" when empty.

## Dashboard Metrics (page title "Metrics Dashboard")
- Tabs here are UNDERLINE tabs (not pills): "Post-Award Metrics", "User Metrics", normal case; active tab bold with a navy underline; a thin grey line under the tab row.
- Charts in a 2-column grid of white cards. Each card: bold title (about 13px), grey subtitle line, download icon at the top right, data labels on every point/bar, legend at the bottom.
- Post-Award Metrics (line charts, months Jul '26 to Dec '26):
  - "Avg Avg # Active Grants with Grantor Assignment Alerts" (sic), subtitle "Resolve GMM Grants in GS vs. MGM Grants in PAM": No GMS Assigned, No GMO Assigned, No PO Assigned, No PAO Assigned.
  - "Avg # Active Grants with Drawdown Alerts", subtitle "No drawdown & Full drawdrawn may need a nudge or checkpoint": No Draw 90 Days, No Draw 120 Days, No Draw 180 Days, Full Draw 120 Days.
  - "Avg # Active Grants with Carryover Alerts", subtitle "Discretionary Grants not closed and not last budget period with remaining funds".
  - "Avg # Active Grants with Closeout Alerts", subtitle "Relative to end date in days (Ready: < 90, Period: 90-365, Past Due: > 365)".
  - (more cards below, not captured yet)
- User Metrics tab:
  - "User License Distribution", subtitle "By assigned licence group (Currently 120 of 160 total licenses assigned; 40 remaining)": blue bars per group OGM, OGM Tech, PO-ANA, PO-FYSB, PO-OTIP, PO-THV; legend "# Licenses Assigned per Group".
  - "User Account Status", subtitle "By assigned licence group, Active vs. Inactive Users": stacked bars, teal "Active User Account", yellow "Inactive User Account".
  - "User Logins per Month", subtitle "Summary of login counts to PAM" (line).
  - "Distinct User Logins per Month", subtitle "Summary of login counts to PAM by distinct users" (line).

## Payment Review Inboxes
- Title "Payment Review Inboxes"; button "ADD GRANT PROGRAM ROUTING" at the top right (light grey outlined, small uppercase).
- Card "All Payment Review Inboxes": search + SEARCH, GRANT PROGRAM filter; Saved filters and Refresh at the far right (no Export).
- Columns: Grant Program ("CODE - NAME" uppercase), Payment Review Inbox (owner emails, one per line), edit icon (pencil-square) at the far right of each row.
- Edit icon opens "Update Inbox Address" dialog: "Grant Program" label bold + program name; table header "Email"; one text box per email with a red × to remove; "+ Add New Email" link; footer CANCEL (outlined, left) and SAVE (navy, right); × close at the top right.
- ADD GRANT PROGRAM ROUTING opens "Add Inbox" dialog: "Grant Program *" required dropdown, placeholder italic "Select Grant Program"; open list shows only programs without an inbox (NAI - AI3 ACTION INSTITUTE - ..., NEG - EAGLE: ..., NTA - ..., PV - HOME VISITING RESEARCH, XP - CONGRESSIONALLY DIRECTED (OPRE)); CANCEL and SAVE.
- Only government email addresses are allowed as owners.

## How the payment request email flow works (from the meeting, the email thread and the PAM requirements)
1. A payment request arrives by email at PAM's intake mailbox (in Appian a process-model address such as processmodel579@nexus-test.acf.gov; in our PAM the PAM_MPA_INTAKE mailbox). It comes from PMS or a requester; in testing, Sanjay sends or forwards emails there.
2. PAM reads the email: sender, subject, body, and the document number in the subject or body (e.g. "Document Number 2501INSCSS"), plus reason (e.g. Return of Funds) and amount.
3. PAM creates a Payment Request (PA-0000NNNN-YYYYMMDD) with received time and due time = 8:00 PM ET on the third business day.
4. Routing: document number -> the grant (PMS document number to FAIN) -> its grant program -> that program's Payment Review Inbox owner emails, plus the grant's assigned contacts. Those owners get the request in their queue: this is the "task" for them.
   - No document number, or no grant matches: the request goes to Needs Routing with no owner and the "PmtReq Needs Routing" alert. Someone uses Update Routing, types the document number, confirms the linked grant and owners, and PAM routes it.
5. Owners get an email "You Have a Payment Request Assignment for Document Number <doc>" with a link to the request (template N-01).
6. An owner decides in PAM (Approve, Reject, Confirm Return of Funds, Update Request, Cancel). PAM emails the decision back to PMS (N-04 / N-04b). A second decision gets "A Decision Has Already Been Submitted" (N-05).
7. Every business day at 8 AM PAM emails owners their pending (due in 1 business day) and overdue requests (N-06, N-07).
So the Payment Review Inboxes page is the routing table: which people own payment requests for each grant program.
