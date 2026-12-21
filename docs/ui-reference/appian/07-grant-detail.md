# Appian PAM reference: Grant Detail and Send Email

Opened by clicking a FAIN anywhere (grids, reports). Menu shows GRANTS active. Images in appian-ref/07-grant-detail/.

## Header
- Title (large, about 24px, normal weight): "FAIN: 01CH011663 | Grant Program: CH | Program Office: OHS".
- "SEND EMAIL" button at the top right: white, navy border, navy small uppercase text; hover adds a light shadow.
- Record tabs in normal case: "Grant Information" (active: navy pill with a small pointer under it), "Contacts", "History".

## Grant Information tab
Two columns: main cards left (about 73%), right rail (about 26%).

### Grant Summary card (3 columns of label / value; label bold, value under it)
- Column 1: FAIN; Current Document Number; Current PMS Budget Period ("7/1/2024 - 8/31/2026"); Overall Project Period ("7/1/2020 - 8/31/2026").
- Column 2: GS Module (GMM); Grant Program ("CH - HEAD START PROJECTS"); ACF Program Office ("OHS - HEAD START"); OGM Portfolio ("SR - SCHOOL READINESS").
- Column 3: Funding Opportunity Number ("HHS-2020-ACF-OHS-CH-R01-1746"); ACF Region ("Region 1"); USA Spending Link ("Open in new tab", link with dotted underline).

### PAM Notes card (collapsible, chevron before the title)
- Empty: "No notes to display" centered.

### Financial Summary card (collapsible)
- Grid tabs ACTIVE / ALL.
- Columns: Document Number (default sort descending), Alerts, FY, CAN, PMS Status (OPEN, RE-OPENED; wraps), Obligation Period ("7/1/2024 - 8/31/2026", two lines), Authorized Amount, Charged Amount, Disbursed Amount, Expired Amount, Remaining Amount (amounts right-aligned, "$50,000.00").
- Footer "8 items".

### Financial Report card (collapsible)
- Grid tabs ACTIVE / ALL.
- Columns: Document Number (default sort descending), Alerts (red badges "SF-425 Delinquent 14+ Days", "SF-425 Review 14+ Days"; "–" if none), Reporting Period, Reporting Frequency (FINAL, SEMI-ANNUAL), Report Due Date, Report Submit Date, Agency Review Date ("–" if none), Report Status (REPORT CREATED, REPORT CERTIFIED; right-aligned).
- Footer "8 items".

### Post-Award Amendments (PAA) card (collapsible)
- Grid tab ALL only (rest not captured).

### Right rail
- Alerts card: one row per alert: light red background, red left border, red circle "!" icon, text "SF-425 Review 14+ Days", "SF-425 Delinquent 14+ Days".
- Grantor Primary Assignments card: one bordered row per role: role bold on the left (GMS, GMO, PO, PAO), name on the right ("Lois Jackson").
- Recipient Details card: Recipient (link, uppercase), State/Territory ("Connecticut"), EIN ("1060853106A3"), ...
- History feed (lower in the rail): buttons "New To Old" (sort icon) and "Filters" (funnel); event cards on light grey: gear icon, "System", time "Sep 24, 2026 2:00 AM", text like "DocNumber changed from [01CH01166304] to [01CH01166305]." or "PMS Status changed from [RE-OPENED] to [OPEN]."; paging "1 - 5 of 18 >" at the bottom right.

## Send Email dialog (from SEND EMAIL)
- Modal titled "Send Email" (about 24px), × close at the top right, grey page behind.
- Left column:
  - Select Template: dropdown, default "--- Select a Template ---" (italic). Options: "Custom Blank" plus only the templates for this grant's alerts (here "Grant FFR SF-425 Submission Overdue"). Open list: highlighted option navy with white text.
  - Subject * (appears once a template is chosen): placeholder "Enter Subject Text"; filled by a template.
  - From: read-only grey box with the signed-in user's email.
  - To *: grey box of chips "Name | email", pre-filled with the grant's recipient contacts (from the grant's Contacts tab). Link under it: "Select Recipient Contacts (On Grant)" (dotted underline).
  - CC *: chips, pre-filled with the signed-in user. Link under it: "Select Grantor Contacts (On Grant)".
- Right column, Message: rich-text editor; toolbar B, I, U, S, link, numbered list, bullet list, table, and an info icon at the right.
  - Before a template: grey disabled area "Select a template to create and edit your message."
  - Custom Blank: editable, starts with the user's signature in bold ("Sanjay Gouda" / "sanjay.gouda@neevsys.com").
  - Grant FFR SF-425 Submission Overdue:
    - Subject: "ACF Grant 01CH011663 SF-425 Report Submission is Overdue".
    - Body: "Hello, / This is a courtesy message to inform you that your Federal Financial Report (FFR) SF-425 for grant 01CH011663 is overdue. / Please submit your financial report as soon as possible through Payment Management Services (PMS) [link] to resolve compliance issues. / The following FFR SF-425 submission(s) is/are overdue:" then a table Award Number | Reporting Period | Reporting Frequency | Report Due Date (one row per overdue report from the Financial Report card), then "If you have any questions, please contact your Grants ..." (rest cut off).
    - Template data comes from the grant's Grant Summary and Financial Report data.
- Footer: CANCEL (outlined) left, SEND (navy) right.

### Select Recipient Contacts (On Grant) dialog
- Title "Recipient Contacts for <RECIPIENT NAME>", × close.
- Grid: select-all checkbox, Name (link, sorted ascending), Email (dotted underline), Role ("–" if none).
- All recipient contacts ticked by default; footer "7 selected" left, "7 items" right; buttons at the bottom (cut off in the shot; likely Cancel / Save).

### Select Grantor Contacts (On Grant) dialog
- Title "Grantor Contacts for <RECIPIENT NAME>".
- Same grid; lists the grant's grantor staff (GMS, GMO, PO, PAO and others) plus the signed-in user, who is ticked and greyed (cannot be removed).
- Footer "1 selected", "8 items".

### After Send
- A small "Action completed" toast at the top.
- Dialog: large green circle with a white thumbs-up, title "Email Sent", text "Your email was successfully sent to <all To and CC names, comma-separated>." and "A copy has also been sent to your inbox."; CLOSE button (navy) at the bottom right.
- The sent email is added to the grant's History.

## Requirements vs the real screen (02_Functional_Requirements v2)
- FR-GDP-01 lists Send Email, Add Recipient Contact, Edit Grantor Assignment (MGM only). The real screen shows only SEND EMAIL; the other two are switched off in Production (D-011). Build them behind switches, off.
- FR-GDP-03 adds "Last Updated"; the real Grant Summary shows 11 fields without it. Match the screen; keep Last Updated off unless asked.
- FR-GDP-04: a payment request alert card at the top ("Payment Request Pending / Due Soon / Overdue") with the Request ID link, when the grant has an undecided request.
- FR-GDP-07 SF-425 columns: Document Number, Alerts, Report Type, Reporting Period, Frequency, Due Date, Submit Date, Agency Review Date, Status; "All" toggle for past reports.
- FR-GDP-08 PAA and FR-GDP-09 NCC tables: open first, toggle to show completed.
- FR-GDP-11 History tab: filters Start Date, End Date, Event Type, Clear Filters; columns Date, Event, User ("System"), Details; email events have "View Email".
- Tag and alert-card colors: BR-ALR-02 / BR-ALR-03 (exact hex values).
