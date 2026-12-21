# 02 — Functional Requirements (v2)

Requirement IDs: **FR-[area]-[number]**. Each requirement has acceptance criteria (AC). Rules marked **BR-…** are in `03_Business_Rules.md`. Process flows (**PF-…**) are in `06_Process_Flows.md`. Who can do what is in `07_Roles_and_Permissions.md`. Exact on-screen text, validation messages and email wording are in `08_Validations_Messages_and_Notifications.md`. Each screen column's source table and column is in `09_Screen_to_Data_Mapping.md`. Pick lists and settings are in `10_Pick_Lists_and_Settings.md`.

Areas: GEN (shared behavior), GRID (list grids), FLT (saved filters), EXP (export), HOME, GRT (grants), GDP (grant detail), REC (recipients), CON (contacts), RPT (reports), MPA (payment approvals), EML (email), ASG (assignments), ALR (alerts), HIS (history), MGT (Management tab), MET (metrics and accounts), ADM (administration), JOB (scheduled processing).

**v2 changes from v1:** added full grid behavior (column chooser, rows per page, Load More, chart click-to-filter), saved filters with a default, Excel export, the Management tab (Alert Metrics, User Metrics with four grids, Combined Metrics, Payment Review Inboxes), Home Grant Progress and alert cards, the full Grant Detail field list and right rail, Contact Detail pages, Grant Program / Program Office / Portfolio record pages, every MPA pop-up and banner, the Update Routing two-option form, decisions by email reply, the daily MPA notification emails, account inactivity emails, and which actions are switched off in Production today.

---

## 1. Shared behavior (GEN)

**FR-GEN-01 Sign-in.** Users sign in with their HHS PIV card through HHS single sign-on. There is no PAM password.
- AC1: An unauthenticated user is sent to SSO and returned to the page they asked for.
- AC2: A user who signs in but has no PAM account, or whose account is deactivated, sees a "no access" page with the PAM support mailbox address (setting `pam.support.mailbox`).
- AC3: Every successful and failed sign-in, and every sign-out, is recorded for the User Logins grid (FR-MGT-06).

**FR-GEN-02 Top navigation.** Show on every page, in this order: **Home** (menu: Home, Payment Requests), **Grants**, **Recipients**, **Contacts**, **Reports** (menu, FR-RPT), **Management** (only for users allowed to see it, FR-MGT-01), and the user menu (name, settings, sign out).
- AC1: The Payment Requests menu item shows only for users in the payment approval feature group (`07_Roles_and_Permissions.md`).
- AC2: The selected page is highlighted (underlined) in the navigation.

**FR-GEN-03 Record links.** Every FAIN opens Grant Detail; every recipient name opens Recipient Detail; every contact name opens Contact Detail; every Request ID opens Payment Request Detail; Grant Program, Program Office and Portfolio values open their record pages (FR-GEN-09).
- AC1: Links between PAM pages open in the **same** browser tab (so returning to a queue shows fresh counts).
- AC2: Links to outside systems (Quick Links, USASpending) open in a **new** tab.
- AC3: Clicking an email address opens the user's mail program with that address in To. Clicking an organization name on a contact opens that Recipient Detail.

**FR-GEN-04 Alert badges.** Wherever a grant, document number, application, payment request or recipient has active alerts, show each alert as a colored badge (tag).
- AC1: Badge text, background and text color follow BR-ALR-02 (grid tags) or BR-ALR-03 (detail page alert cards with icon).
- AC2: Badges for one row are shown in the display order in BR-ALR-01.
- AC3: Grids use short tag names (for example "PmtReq Overdue", "No GMS", "UEI Exp 30 Days"); detail-page alert cards use the full name (for example "Payment Request Overdue", "UEI Expiring in 30 Days").

**FR-GEN-05 Metric tiles and trends.** Report and list pages show count tiles. Where a tile shows a trend it reads, for example, "↓ 3,116 (−55%) vs. 30 days ago" (BR-MET-01). The UEI report tile reads "vs. 80 days ago" today; keep the period configurable (setting `pam.metrics.trendDays.uei`, default 80; all others 30).

**FR-GEN-06 Charts.** Donut and bar charts show a legend; hovering a segment shows a tooltip with the same label and value as the legend.
- AC1: Clicking a chart segment filters the grid on the same page to that value (for example, clicking "UEI Expired" filters to recipients with that alert). Clicking it again clears that filter.
- AC2: A note under the charts reads: "Hover over the data visualizations to view tooltips containing labels and their associated values."

**FR-GEN-07 Data freshness.** Pages show data from the latest nightly load. Grant Detail shows a "Last Updated" date for the grant record.

**FR-GEN-08 Empty values.** Empty values show "–" in grids and on detail cards.

**FR-GEN-09 Small record pages.** Clicking a Grant Program, Program Office or Portfolio link opens a simple record page with a Summary card (name, acronym, type/sub-type, portfolio, program office, GrantSolutions module, CFDA numbers as available) and a Related Grants grid (FR-GRID behavior; columns as the Grants grid).

---

## 2. List grids (GRID) — applies to every list in PAM

**FR-GRID-01 Keyword search.** A search box with placeholder "Search using keywords..." searches the page's searchable columns (listed per page). Search is case-insensitive and matches part of a value.

**FR-GRID-02 Filters.** Multi-select filter dropdowns above the grid. Each page lists its own filters. Filters combine with AND; values inside one filter combine with OR. The Alert filter lists alert names alphabetically.
- AC1: Some pages pre-select default filters (stated per page, for example Grants Status = Open, Pending, Reopened, Unknown). The user can change them.
- AC2: A "Clear Filters" option resets to the page defaults.

**FR-GRID-03 Paging.** The grid shows a page of rows with "first, previous, next, last" controls (« ‹ › ») and a count reading "1 – 20 of 1,234" (never "of many").
- AC1: A "rows per page" dropdown changes the page size (default 10 on Payment Requests, 20 elsewhere). **[Confirm]** the exact choices offered today.
- AC2: Grids that use "Load More" (Home lists, Contact Detail lists) add rows in steps and stop at 500 rows with the message "Maximum number of rows displayed is 500."

**FR-GRID-04 Sorting.** Clicking a column header sorts ascending; clicking again sorts descending; a sort indicator shows on the header. Each page states its default sort.

**FR-GRID-05 Show/Select Grid Columns.** A "Show/Select Grid Columns" link under the grid opens a checklist of all available columns with "Select All" and "Select Default" links.
- AC1: Default columns are listed per page. Extra columns available on grant-based grids: Portfolio, Grant Type, Grant Sub-Type, Awarding Agency, Funding Agency (plus any other grant field the page supports).
- AC2: The user's column choice is remembered for that user and grid (`PAM_USER_GRID_PREFERENCE`).
- AC3: Deselecting all columns is not allowed; at least the record link column stays.

**FR-GRID-06 Refresh.** A refresh icon reloads the grid without losing filters.

**FR-GRID-07 Role columns.** Grantor role columns always appear in the order GMS, GMO, PO, PAO, then recipient roles AO, PI/PD. A cell can list more than one name (comma-separated, alphabetical); long lists show the first names and "show more".

**FR-GRID-08 Row selection.** Grids that support bulk actions (Edit Assignment step 1) show row checkboxes and a "select all on page" checkbox, and a "View # Selected" link.

---

## 3. Saved filters (FLT)

Available on every list grid that has filters (Grants, Recipients, Contacts tabs, every Report page, Payment Requests queue and the Home "My Assigned Grants" grid). Saved filters belong to one user and one grid.

**FR-FLT-01 Save.** A funnel icon next to the filters opens a menu: **Clear Filters**, **Save Filters As…**, **Manage My Filters**. "Save Filters As…" asks for a name and has a "Set as Default" checkbox.
- AC1: The saved filter stores the selected filter values, the keyword text and the selected tab.
- AC2: Names must be unique for that user and grid; a duplicate name shows an error.

**FR-FLT-02 Use.** Saved filters appear as a "Filters" row above the search box. Clicking one applies it; clicking it again removes it.

**FR-FLT-03 Default.** If the user has a default saved filter for a grid, it is applied automatically each time the user opens that page.

**FR-FLT-04 Manage.** "Manage My Filters" lists the user's saved filters for that grid. A star sets or unsets the default (only one default per grid). A delete icon removes a saved filter after confirmation.

**FR-FLT-05 Grant Detail Financial Summary.** The Financial Summary grid on Grant Detail also supports "My filters" (save, apply, default) with the same behavior.

**FR-FLT-06 Storage.** Saved filters are stored in `PAM_USER_SAVED_FILTER` (new table; Appian keeps them in its own platform store, so they are not in the exported database).

---

## 4. Export (EXP)

**FR-EXP-01 Export to Excel.** Every list grid has an export (download) icon that downloads the rows that match the current search, filters and tab to an .xlsx file.
- AC1: The file contains the columns currently shown, with the same headers and values as the screen (dates as dates, amounts as numbers).
- AC2: File name is `[Grid name]_YYYY-MM-DD.xlsx` (Appian: `PAM_RULE_ExportGrid_to_Excel`).
- AC3: Export is limited to 10,000 rows per file (setting `pam.export.maxRows`); if more match, the user sees a message to narrow the filters. **[Confirm]** the limit; Appian's built-in export limit applies today.
- AC4: The Contacts "By Grant" pop-out panel also has an Export icon (FR-CON-01).
- AC5: Every export is recorded as a user activity event (FR-MGT-05).

---

## 5. Home page (HOME)

**FR-HOME-01 Personal view.** Home is built around the grants assigned to the signed-in user (active GMS, GMO, PO or PAO assignment). The header reads "The metrics below are based on the N Grants assigned to you."
- AC1: A user with no assigned grants sees zero counts, an empty My Assigned Grants grid with a message, and the Quick Links.

**FR-HOME-02 My Assigned Payment Requests.** Shown only to users in the payment approval feature group. A grid of undecided payment requests where the user is an owner (BR-MPA-20). Columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date. Sorted by Received Date, oldest first. Title shows the count. A "See All" link opens the Payment Requests queue (FR-MPA-03).

**FR-HOME-03 Grant Progress (Last 30 Days).** A 2×2 tile block: PAAs Completed, NCCs Completed, SF-425s Completed, UEIs Renewed — counts for the user's grants in the last 30 days (BR-MET-04).

**FR-HOME-04 Alert cards.** One card per alert family: **Drawdowns**, **PAAs & NCCs**, **SF-425s**, **UEIs** (plus Assignments, Carryover & Closeout and Payment Requests where the user has any). Each card shows an icon, "Grants with Alerts" count, "% over 30 days" (BR-MET-05) and a sub-count for each alert in the family (for example the PAAs & NCCs card lists PAA Active 45+ Days, PAA Active 1+ Year, NCC 90 Days Until Close, NCC 30 Days Until Close).
- AC1: Clicking a sub-count filters My Assigned Grants to that alert.

**FR-HOME-05 My Assigned Grants.** Grid of the user's grants. Columns: FAIN, Alerts, Recipient, Grant Program, Program Office, GMM/MGM, Budget Period End Date, Project Period End Date. Filters: common set (Portfolio, Region, Grant Program, Program Office, Recipient, GMM/MGM, Alert). Searchable: FAIN, Recipient, Grant Program. Default sort: FAIN.

**FR-HOME-06 Quick Links.** Links to GrantSolutions, PMS, Grants.gov, SAM.gov and USASpending.gov (URLs in setting `pam.quickLinks`), opening in a new tab.

**FR-HOME-07 My PAM Activity.** A short list of the user's own recent actions in PAM (emails sent, payment decisions, assignment edits, contacts added) from the history tables, newest first, with links to the record.

---

## 6. Grants list (GRT)

**FR-GRT-01 Metric tiles.** Total Active Grants; Grants with Assignment Alerts; Grants with Drawdown Alerts; Grants with SF-425 Alerts; Grants with UEI Alerts. Each alert tile shows the 30-day trend (FR-GEN-05).

**FR-GRT-02 Grant Obligation Period Breakdown.** Stacked bar of active grants by where today falls in the current budget (obligation) period: "In first 120 days"; "In between first and last 120 days"; "In last 120 days"; "Outside of obligation period end date" (BR-GEN-09). Clicking a segment filters the grid (FR-GEN-06).

**FR-GRT-03 Grants grid.** All grants in PAM.
- Default columns: FAIN, Alerts, Recipient, Grant Program, Program Office, Project Period, Status, GMS, GMO, PO, PAO.
- Optional columns: Portfolio, Region, GMM/MGM, Grant Type, Grant Sub-Type, Awarding Agency, Funding Agency, Budget Period, Current Document Number.
- Filters: Portfolio, Region, Grant Program, Program Office, Recipient, GMM/MGM, GMS, GMO, PO, PAO, Status, Project End Date, Alert. (Note Tag and Task Status filters exist today but belong to Notes, which is out of scope.)
- Default filter: Status = Open, Pending, Reopened, Unknown (closed grants hidden until the user adds Closed).
- Searchable: FAIN, Recipient, Grant Program, GMS, GMO.
- Default sort: FAIN ascending.
- AC1: Status shows the readable status (BR-GEN-01).

**FR-GRT-04 Edit Assignment entry point.** An "Edit Assignment" action above the grid opens the assignment editor (FR-ASG-01). See FR-ASG-00 for its current Production state.

---

## 7. Grant Detail page (GDP)

Opened from any FAIN link. Key: `GRANT_PK`.

**FR-GDP-01 Header and actions.** Title shows the FAIN. Action buttons (top right, shown on every tab): **Send Email** (FR-EML-01), **Add Recipient Contact** (FR-CON-05), **Edit Grantor Assignment** (FR-ASG-01; MGM grants only).
- AC1: If the grant has no recipient contacts, Send Email still opens and shows: "There are no recipient contacts on this grant. Add a recipient contact before sending an email." with a link to Add Recipient Contact.
- AC2: Add Recipient Contact and Edit Grantor Assignment follow the switch in FR-ASG-00 / FR-CON-00.

**FR-GDP-02 Tabs.** Grant Information (default), Contacts, History. (Notes tab is out of scope.)

**FR-GDP-03 Grant Summary card.** Fields: FAIN; Current Document Number; Current PMS Budget Period (start – end of the current document number); Overall Project Period (grant start – end); GS Module (GrantSolutions module, GMM or MGM); Grant Program; ACF Program Office; OGM Portfolio; Funding Opportunity Number; ACF Region; USA Spending (link to the grant's USASpending page, new tab); Last Updated.

**FR-GDP-04 Payment request alert cards.** If the grant has an undecided payment request that is Pending or Due Soon (or Overdue), show an alert card at the top ("Payment Request Pending", "Payment Request Due Soon", "Payment Request Overdue") with the Request ID linking to the Payment Request Detail.

**FR-GDP-05 Right rail.**
- **Grant Alerts**: every active alert for the grant, its document numbers, applications, payment requests and recipient, as alert cards with icon (BR-ALR-03), in BR-ALR-01 order.
- **Grantor Primary Assignments**: GMS, GMO, PO, PAO names; each name links to the contact.
- **Recipient Details**: Recipient (link), State, EIN.
- **Recipient UEI Status**: UEI, registration status, expiration date.
- **Recent Activity**: latest history events (FR-HIS-01), newest first; email events show a "View Email" link that opens the sent email.

**FR-GDP-06 Financial Summary.** One row per PMS document number line (FCO line) for the grant, from the PMS grant summary and line items.
- Columns: Document Number, Alerts, FY, CAN, PMS Status, Obligation Period, Authorized Amount, Charged Amount, Disbursed Amount, Expired Amount, Remaining Amount.
- Toggle: **Active** (document numbers not CLOSED) / **All**.
- AC1: When one document number links to more than one grant, show each grant's PMS status on its own line in the same order as the grant numbers (BR-MPA-31).
- AC2: Amounts in US dollars with thousands separators and cents. No expired amount may be blank when PMS provides one.
- AC3: Supports saved filters (FR-FLT-05) and export.

**FR-GDP-07 Financial Reports (SF-425).** Open SF-425 reports for the grant, with an "All" toggle for past reports. Columns: Document Number, Alerts, Report Type (SF-425), Reporting Period, Frequency, Due Date, Submit Date, Agency Review Date, Status.

**FR-GDP-08 Post-Award Amendments (PAA).** Columns: Application Number, Alerts, PAA Type, Date Received, Days Since Received, Status, Substatus. Open items first; toggle to show completed.

**FR-GDP-09 Non-Competing Continuations (NCC).** Columns: Application Number, Alerts, Date Received, Days Since Received, Status, Substatus. Open items first; toggle to show completed.

**FR-GDP-10 Contacts tab.**
- **Primary Assignments** cards in order GMS, GMO, PO, PAO, AO, PI/PD; each shows name (link), email, phone and assignment start/end dates.
- **Upcoming and Expired Assignments** grid: Name, Phone, Email, Role, Start Date, End Date, Status (Upcoming, Expired), Source.
- **Grant Associations** grid (other contacts linked to the grant): Name, Phone, Email, Role, Source.
- Add Recipient Contact button with type-ahead search to associate an existing PAM-created contact or create a new one (FR-CON-05).

**FR-GDP-11 History tab.** Event log for the grant (FR-HIS-01) with filters Start Date, End Date, Event Type, and Clear Filters. Columns: Date, Event, User (or "System"), Details. Email events have "View Email".

---

## 8. Recipients (REC)

**FR-REC-01 Metric tiles and charts.** Tiles: Total Recipients; Average Grants per Recipient. Charts: Business Type Breakdown (donut, with counts); UEI Expiration Status Breakdown (Expiring 120 / 60 / 30 Days, Expired). Fine print: "The metrics below are based on Recipients with active grants." plus the hover note (FR-GEN-06).

**FR-REC-02 Recipients grid.** Tabs: **Active** (recipients with at least one active grant) and **All**.
- Columns: Recipient, State/Territory, Business Type, Active Grants, Closed Grants, UEI, Days from Expiration, Alert.
- Filters: Portfolio, Region, Grant Program, Program Office, State/Territory, Business Type, Alert.
- Searchable: Recipient, UEI.
- Default sort: Recipient ascending.
- AC1: A UEI with no matching organization name shows "[No Recipient Name] for UEI [UEI]".

**FR-REC-03 Recipient Detail.** Tabs: Recipient Information (default), Contacts, History. (Notes tab out of scope.) Action: Send Email (FR-EML-01).
- **Recipient Summary** card: Recipient name, UEI, State, Business Type, Active Grants, Closed Grants, EIN, Last Modified.
- **Related Grants** grid: FAIN, Alerts, Grant Program, Project Period, PMS Status, GMS, GMO, PO, PAO; filters Status and Alert.
- Right rail: **Recipient Alerts**; **UEI Status** (UEI, status, expiration date, "Days from UEI Expiration"); **Recent Activity**.

**FR-REC-04 Recipient Contacts tab.** Recipient Contacts grid: Name, Phone, Email, Job Title, Active Grants, Source. Grantor Contacts grid: grantor staff assigned to the recipient's grants (Name, Phone, Email, Role, Active Grants). Add Recipient Contact button (FR-CON-05).

**FR-REC-05 Recipient History tab.** Event log for the recipient (UEI data pulled into PAM, UEI expiration changes, UEI expired, emails sent) with the same filters as FR-GDP-11.

---

## 9. Contacts (CON)

**FR-CON-00 Current Production state.** Since release R19 the Add Recipient Contact and Edit Contact actions are hidden in Production while the Upstream contact writeback is rebuilt. The rebuild must include both actions, saving to the PAM database, behind a switch (`pam.feature.contactEdit`, default **off** to match Production; on in development and test).

**FR-CON-01 By Grant view.** Columns: FAIN, GMS, GMO, PO, PAO, AO, PI/PD. Filters: Region, Grant Program, Program Office, GMS, GMO, PO, PAO, AO, PI/PD. Only grants that are not CLOSED.
- AC1: Clicking a row opens an **Assignments** pop-out panel listing each person on the grant: Role, Name, Phone, Email, Start Date, End Date; ordered GMS, GMO, PO, PAO, AO, PI/PD (several people in one role are listed alphabetically). The panel has an Export icon.

**FR-CON-02 By Recipient view.** Columns: Recipient, Active Grants, GMS, GMO, PO, PAO, AO, PI/PD (several names comma-separated and alphabetical, with "show more"). Filters: Recipient, Region, Grant Program, Program Office (the GMS, GMO, PO and PI/PD filters were removed in R19 for speed). Only recipients with at least one grant that is not CLOSED.
- AC1: A [+] on a row expands it into one line per grant (FAIN) with that grant's people.
- AC2: Clicking a row opens the same Assignments panel grouped by FAIN.

**FR-CON-03 By Contact view.** Toggle **Active / All** contacts.
- Columns: Name, Phone, Email, Job Title, Contact Type (Grantor or Recipient), Organization, Source.
- Filters: Portfolio, Region, Grant Program, Program Office, Contact Type, Recipient, Organization, Source.
- Right rail: Contact Stats (Total Grantor Contacts, Total Recipient Contacts, Average Contacts per Recipient) and a Source System Breakdown donut (values from the contact Source column, for example GMM User Primary Assignment, PAM, PMS, RXP, MGM Eligible Organizations, manual entries).

**FR-CON-04 Contact Detail — recipient contact.** Opened from a contact name.
- **Contact Summary**: Job Title, Recipient(s), Department, Source, Email, Phone, Last Updated.
- **Comment** card.
- **Primary Assignments** grid with Active / All toggle: Role, FAIN, Project Period, PMS Status, Start Date, End Date, Status, Source.
- **Grant Associations** grid: FAIN, Role, Project Period, PMS Status.
- **Edit** button (FR-CON-06).

**FR-CON-04b Contact Detail — grantor contact.** Same layout as FR-CON-04 without the Edit button and Comment card.

**FR-CON-05 Add Recipient Contact.** Opened from the Contacts page header, Grant Detail, or Recipient Detail.
- Step 1: search existing contacts by name or email (type-ahead). If found, choose it to associate it with the grant(s). Only contacts created in PAM can be associated to grants through PAM (message in `08`).
- Step 2 (new contact): Full Name*, Organization (recipient, by UEI)*, Job Title, Department, Email*, Phone, Role(s) (multi-select), Recipient Portal access (checkbox), Comment.
- Step 3: choose grants to associate (pre-filled with the grant you started from).
- Step 4: confirmation screen.
- AC1: Required fields and formats are checked (`08_Validations…`).
- AC2: The contact is saved with Source = PAM and appears on the selected grants' Contacts tabs and the Contacts page.
- AC3: A history event is written on each grant.
- AC4: The Upstream writeback call is behind `pam.feature.upstreamWriteback` (off).

**FR-CON-06 Edit Recipient Contact.**
- AC1: Contacts created in PAM: all fields editable except Email, which is read-only with an info icon: email is the Upstream key; create a new contact instead.
- AC2: Contacts from other sources: only Comment is editable. The form shows: "Users are only able to edit the Comment field for Recipient Contacts that are pulled from other sources. To make any additional changes to the Recipient Contact data, refer to the source system."
- AC3: Changes write a history event with old and new values.

---

## 10. Reports (RPT)

Reports menu items (in this order): Amendment Alerts, Assignment Alerts, Carryover Alerts, Closeout Alerts, Drawdown Alerts, NCC Alerts, Payment Request Alerts, Recipient Alerts, SF-425 Alerts. (Notes Report is out of scope.) All report pages use FR-GRID, FR-FLT, FR-EXP and FR-GEN-05/06. Active tab = open items; All tab = everything. Each page opens with its alert filter pre-set to the page's alerts.

**FR-RPT-01 Assignment Alerts.** Tiles: Total Assignment Alerts; No GMO Assigned; No GMS Assigned; No GMO and GMS Assigned; No PO; No PAO. Grid of active grants: FAIN, Alerts, Recipient, Grant Program, GMM/MGM, GMS, GMO, PO, PAO. Filters: common set plus GMS, GMO, PO, PAO, Alert. Action: Edit Assignment (FR-ASG-01).

**FR-RPT-02 Carryover Alerts.** Tile: Grants with Available Carryover (trend), plus Remaining Amount total ($ and % of authorized). Columns: FAIN, Alerts, Recipient, Project Period, Days Until Project Period End Date, Remaining Amount, Status, GMS, GMO, PO, PAO. Alert: Carryover Available (BR-ALR-20).

**FR-RPT-03 Closeout Alerts.** Tiles: Grants with Ready Closeouts; Closeout Periods; Past Due Closeouts (trends). Columns: FAIN, Alerts, Recipient, Budget Period, Project Period, Days Until Project Period End Date, Status, GMS, GMO, PO, PAO. Alerts: BR-ALR-21 to 23.

**FR-RPT-04 Drawdown Alerts.** Tabs Active / All. Tiles: Total Active Grants with Drawdown Alerts (% of active); No Drawdowns in First 90 / 120 / 180 Days; Full Drawdowns in First 120 Days. Columns: Document Number, Alerts, FAIN, Recipient, Obligation Period, GMS, GMO, PO, PAO. Filters include PO and PAO. One row per document number.
- AC1: Tiles state whether they count document numbers or grants (BR-MET-03).

**FR-RPT-05 Amendment (PAA) Alerts.** Section title "Amendments (PAA) Metrics". Tiles: Total Active Amendments (application type PAA and status not COMPLETE); Completed in the Last 30 Days. Charts: PAA Alert Breakdown (Active 45+ Days, Active 1+ Year, Past End Date); PAA In-Progress Status Breakdown (substatus: SUBMITTED (POST AWARD), RECEIVED (POST AWARD PAPER SUBMISSION), WORK IN PROGRESS (POST AWARD), REVIEW IN PROGRESS (POST AWARD), (AMENDMENT) APPROVED (PROCESSING)). Columns: Application Number, Alerts, FAIN, Recipient, PAA Type, Date Received, Days Since Received, Substatus, GMS, GMO, PO, PAO. Filters: PAA Type, Substatus (default Submitted (Post Award) on the Active tab), Status (All tab only), Alert, common set.
- AC1: The grid shows only PAA applications. The Active tab's row count with no alert filter equals Total Active Amendments.

**FR-RPT-06 NCC Alerts.** Tabs Active / All. Tile: Total Active NCCs (%). Charts: NCC Alert Breakdown (90 Days Until Close, 30 Days Until Close, Past End Date); NCC In-Progress Status Breakdown (SUBMITTED, WORK IN PROGRESS, REVIEW IN PROGRESS). Columns: Application Number, Alerts, FAIN, Recipient, Date Received, Days Since Received, Substatus, GMS, GMO, PO, PAO. Grid shows only NCC applications. Status column and filter show on the All tab only.

**FR-RPT-07 SF-425 Alerts.** Tabs Active / All. Tiles: Total Active Grants with SF-425 Alerts (%); Submissions Overdue; Submissions Overdue 14+ Days; Approvals Overdue; Approvals Overdue 14+ Days. Charts: SF-425 Status Breakdown (Reports Created / Certified / Pending); SF-425 Delinquency Alert Trend (3 months); SF-425 Review Alert Trend (3 months). Columns: Document Number, Alerts, FAIN, Recipient, Reporting Period, Reporting Frequency, Report Status, GMS, GMO, PO, PAO. Filters add Frequency and Report Status. Alerts BR-ALR-30 to 33.

**FR-RPT-08 Payment Request Alerts (read-only).** Tabs Active / All. Tiles (2×2): Total Active Payment Requests; Needs Routing; Overdue; Due Soon. Breakdown counts by status (In Progress, Needs Routing, Overdue, Due Soon, Approved, Rejected, Cancelled, Return of Funds). Charts: Payment Requests Breakdown donut; Archived – Decision Breakdown donut. Columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s); All tab adds Decision, Decision By, Decision On. Filters: Portfolio, Region, Grant Program, Program Office, GMM/MGM, Status, GMS, GMO, Alert; All tab adds Decision, **Decision By** (person) and **Decision On** (date range, inclusive). Alert tags use short names: PmtReq Needs Routing, PmtReq Overdue, PmtReq Due Soon, PmtReq Pending.

**FR-RPT-09 Recipient Alerts.** One page with two views, defaulting to UEI.
- **UEI**: Tiles Total UEI Alerts; Active UEIs; UEIs Expiring in 30 / 60 / 120 Days; UEIs Expired (trend "vs. 80 days ago"). Chart: UEI Alerts Trend (3 months, one line per alert). Columns: Recipient, Alert, Active Grants, UEI, Expiration Date, Days from Expiration. Filters: Portfolio, Region, Grant Program, Program Office, State/Territory, Business Type, Alert.
- **New Recipient**: Tiles Active UEIs; Total New Recipient Alerts. Same columns. Rule BR-ALR-60.

---

## 11. Manage Payment Approvals (MPA)

A recipient asks PMS for a payment outside normal rules; PMS emails the request to PAM; PAM routes it to reviewers; a GMS or GMO decides in PAM or by replying to an email; PAM emails the decision back to PMS. Flow: PF-01 to PF-05.

**FR-MPA-01 Intake from PMS email.** PAM receives each email sent to the MPA intake address (one address per environment; setting `pam.mpa.intakeAddress`).
- AC1: Only emails from allowed sender domains are processed, and only while intake is switched on (`pam.mpa.processing`) (BR-MPA-60). Others are stored and ignored.
- AC2: The email (from, to, cc, subject, plain and HTML body, attachments) is stored in `PAM_EMAIL_RECEIVED`; attachments are kept with the request.
- AC3: PAM reads the document number (discretionary or non-discretionary), subaccount, payee account, requested amount and request reason from the subject and body together (BR-MPA-61 to 64).
- AC4: PAM creates the payment request with Request ID, received time, due time (BR-MPA-01/02), a decision key (random UUID), and status Open (if a grant was found) or Needs Routing.
- AC5: A history event "Request Created" is written; PAM then routes the request (FR-MPA-02).
- AC6: If the parsed grant is not in PAM yet, PAM asks Upstream for that grant and loads it before routing (PF-01, "Upstream Ingest Ad Hoc").

**FR-MPA-02 Automatic routing.** Owners = the grant's active, primary GMS and GMO assignments (sources: GrantSolutions primary assignment or PAM) **plus** every active Payment Review Inbox of the grant's grant program (BR-MPA-10 to 14).
- AC1: Owners are stored as a semicolon list (`ASSIGNED_EMAILS`); history event "Request is Routed".
- AC2: Each owner receives "You Have a Payment Request Assignment for Document Number [doc #]" (`08`, email N-01). On re-routing, only new owners are emailed unless the document number changed.
- AC3: If no grant or no owner is found, status = Needs Routing and an "[Action Required] Unable to Process Payment Request [ID]" email goes to the dead-letter mailbox (setting `pam.mpa.deadLetterMailbox`).

**FR-MPA-03 Payment Requests queue.** Home → Payment Requests (title "Payment Requests Queue"). Tabs with live counts, shown only when they have items: **Active**, **Needs Routing**, **Overdue**, **Due Soon** ("Due in 1 Day"), **Archive**.
- Columns (Active, Needs Routing, Overdue, Due Soon): Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s).
- Archive adds Decision, Decision By, Decision On; default sort newest received first.
- Filters: Portfolio, Region, Grant Program, Program Office, Recipient, GMM/MGM, GMS, GMO, Alert; Archive adds Decision, Decision By, Decision On.
- AC1: Each tab's count equals its rows (BR-MPA-40); counts refresh after any action and about every 30 seconds (BR-MPA-41).
- AC2: Needs Routing rows can have empty FAIN, Recipient and Owner(s). A Request ID can carry more than one FAIN.
- AC3: Dates show as MM/DD/YYYY HH:MM AM/PM ET.

**FR-MPA-04 Payment Request Detail.** Tabs: **Request Information** (default), **Emails**, **History**. (Notes tab out of scope.)
- Banners at top (FR-MPA-12).
- **Status Tracker** (stepper): Request Received → Needs Routing / Routed → In Review → Decision. Completed steps green, current step highlighted, later steps grey; shows Cancelled when cancelled.
- **Request Summary**: Received Date, Due Date (both MM/DD/YYYY HH:MM AM/PM), Request Reason (and Other detail), Requested Amount.
- **Owners**: list of owner emails.
- **Grant Summary**: FAIN(s), Recipient, Grant Program, Document Number, Subaccount and Payee Account numbers.
- **Financial Summary** for the grant(s) (FR-GDP-06 columns; one line per grant when a document number links to two grants).
- **Original Email Request**: the PMS email as received.
- **Emails tab**: every email received and sent for the request (assignment, reminders, decision, already-decided replies), each viewable.
- **History tab**: every event with user and time; field changes show field name, old value, new value, user; amounts shown as currency.

**FR-MPA-05 Actions by state.** (BR-MPA-03, 21)

| Request state | Actions shown |
|---|---|
| Needs Routing (not overdue) | Update Routing, Update Request, Cancel |
| Open / In Review, reason not Return of Funds | Approve, Reject, Update Routing, Update Request, Cancel |
| Open / In Review, reason = Return of Funds | Confirm Return of Funds, Update Routing, Update Request, Cancel |
| Overdue (routed or not) | Cancel only |
| Approved, Rejected, Cancelled, Return of Funds | None (read-only) |

Cancel is always the right-most button.

**FR-MPA-06 Update Request.** Pop-up with Request Reason (dropdown, BR-MPA-30), "Other Reason" text (shown when Other is chosen; 2–32 characters), Requested Amount; Cancel and Save. Every changed field is logged ("Request Reason changed from X to Y").

**FR-MPA-07 Update Routing.** Pop-up with intro text (`08`) and a choice (both unselected at first): **Document Number** or **Sub Account and Payee Account Numbers**, plus an Owners list (add, edit, remove email rows).
- AC1: Leading and trailing spaces are trimmed before matching; input format is checked (BR-MPA-65).
- AC2: Next opens **Confirm Updated Routing Info** showing document number, FAIN(s), Recipient and each grant's PMS status. If nothing matches, the fields are empty and Confirm is disabled; Back returns.
- AC3: Confirm re-runs routing (FR-MPA-02), moves the tracker to In Review, logs "Document Number changed from…", "Subaccount Number changed from…", "Payee Account Number changed from…", "Owners changed from…", and emails new owners.
- AC4: Owner emails must be valid addresses (`08`).

**FR-MPA-08 Approve.** Approve → if Request Reason or Requested Amount is empty, the Update Request form opens first ("A value is required" on each empty field) → Next → pop-up **Confirm Approval**: "Please confirm the approval for this payment request. PMS will be notified of the decision at email address [requester address]." plus a line that the action cannot be undone once confirmed (added in GC-2544; **[Confirm]** exact wording from the Test environment). → Cancel / Confirm.
- AC1: Status = Approved; decision user, time, source (In App) and the grant's PMS amounts at that moment (authorized, charged, disbursed, expired) are stored.
- AC2: Decision email to PMS, owners copied (`08`, N-04). Logged on the Emails tab.
- AC3: Green banner "Payment Request Approved By: [user] On: [date]". Tracker = Decision. The request leaves Active and My Assigned Payment Requests and appears in Archive.

**FR-MPA-09 Reject.** Same as Approve, plus a required **Reason for Rejection** (8–255 characters). Pop-up **Confirm Rejection** (same wording with "rejection"). Red banner "Payment Request Rejected By: [user] On: [date]" with the reason. Status = Rejected.

**FR-MPA-10 Cancel.** Pop-up **Confirm Cancellation**: "Payment requests should only be cancelled if the request was created erroneously. The payment request will be marked as "Cancelled" and no email correspondence will be sent out." Required **Reason for Cancellation** (8–255 characters). Blue banner "Payment Request Cancelled By: [user] On: [date]" with the reason. **No email to PMS.** Decision source recorded.

**FR-MPA-11 Confirm Return of Funds.** Pop-up with **Response to Request** (required choice of the two options in BR-MPA-24).
- AC1: Choosing the reopen option shows an **Action Required** pop-up (exact text in `08`).
- AC2: Status = Return of Funds; email to PMS with the chosen option's exact wording; owners copied with the remaining steps.
- AC3: Banner "Return of Funds Selected" with the option text; for reopen, a reminder that a GrantSolutions action is still needed.

**FR-MPA-12 Banners.**
- Needs Routing: "Payment Request needs routing. Update the routing information to add all necessary information to route the request properly."
- Before due: "Approval due in N business days." / on the due day: "Approval due today."
- After due: "Approval is overdue (as per three business day rule by 8 PM ET). Please cancel this request and follow up with the Requestor to resubmit if necessary."
- After decision: Approved (green), Rejected (red, with reason), Cancelled (blue, with reason), Return of Funds Selected.

**FR-MPA-13 Decision by email reply.** The assignment email has Approve, Reject and Cancel links. Each opens a pre-filled email to the decision address with the text "***DO NOT EDIT THIS MESSAGE***", Decision, Payment Request ID and Decision Key. (PF-03)
- AC1: PAM accepts the reply only from an allowed domain, while intake is on, and only if the Decision Key matches the request.
- AC2: The first valid decision wins. Any later decision (in PAM or by email) gets the reply "A Decision Has Already Been Submitted" (`08`, N-05) and changes nothing.
- AC3: Email decisions record source = Email; a rejection made by email records the reason "Decision via email".
- AC4: Cancel by email sets Cancelled and sends no email to PMS.

**FR-MPA-14 Daily notification emails.** At 8:00 AM ET each day (PF-04):
- "Notification - Payment Request(s) Pending Action": requests (Open or Needs Routing) that become overdue during the next business day; says "Tomorrow", or "Monday" when run on a Friday or Saturday.
- "Notification - Payment Request(s) Overdue": requests that became overdue during the previous business day; sent once only.
- Each lists Payment Request ID (link), Request Status, Required Action ("Payment Approval Decision" or "Update Routing Information"), and Due Time (pending) or Document Number (overdue).
- Recipients: all owners of the listed requests; if any listed request is Needs Routing, the dead-letter mailbox too.

**FR-MPA-15 Alerts on payment requests.** Tags PmtReq Needs Routing, PmtReq Overdue, PmtReq Due Soon, PmtReq Pending (BR-MPA-70) on the queue, report, Home and the related grant.

**FR-MPA-16 Test mode.** When `pam.mpa.testMode` is on, every MPA email (assignment, reminders, decisions, needs-routing) goes only to the test list (`pam.mpa.testRecipients`) instead of real addresses. It must be on in every non-production environment.

---

## 12. Email (EML)

**FR-EML-01 Send Email.** From Grant Detail or Recipient Detail.
- **From**: the signed-in user (display name and email).
- **To**: pre-filled with the recipient contacts on the grant; a "Select Recipient Contacts (On Grant)" checklist adds or removes them. Free-typed addresses are allowed, separated by semicolons ("Separate each email address with a semi-colon (;)").
- **CC**: a "Select Grantor Contacts (On Grant)" checklist (GMS, GMO, PO, PAO) plus free-typed addresses.
- **BCC**: the PAM shared mailbox is always added (setting `pam.email.bcc`).
- **Template**: list of active templates that match the record's active alerts, plus "Custom Email" (BR-EML-02). Choosing Custom shows: "You have selected the Custom Email template. Review and fill in the message body before sending."
- **Subject / Body**: filled from the template with placeholders replaced (BR-EML-01); editable rich text; signature line = user's full name and email (bold).
- AC1: Send is disabled until there is at least one valid To address, a subject and a body.
- AC2: On send: email sent, logged in `PAM_EMAIL_SENT` (with template type), "Sent Email" history event on the grant or recipient, confirmation screen.
- AC3: Test mode (`pam.email.testMode`): in non-production the email goes to the system administrators list only.

---

## 13. Assignments (ASG)

**FR-ASG-00 Current Production state.** Since R19 the Edit Grantor Assignment action is hidden in Production while the writeback is rebuilt. Build it fully, saving to the PAM database, behind `pam.feature.assignmentEdit` (default off to match Production).

**FR-ASG-01 Edit Grantor Assignment.** From the Grants list, Grant Detail and Assignment Alerts report; MGM grants only. (PF-06)
- Step 1 — Choose grants: grid of MGM grants with Alerts and filters, row checkboxes, "View # Selected MGM Grants". When started from one grant, Step 1 is skipped.
- Step 2 — For each role (GMS, GMO, PO, PAO) choose an action: **Change**, **Keep** or **Remove**. Change requires an assignee (type-ahead of grantor contacts) and a Start Date (today, locked); End Date optional and must be in the future. Current assignments for the selected grants are shown.
- Step 3 — Confirmation page listing changed, removed and kept assignments; Save.
- AC1: Change ends the previous active assignment for that role (end date = today) and adds the new one (`IS_MANUALLY_DEFINED = 1`, source PAM). Remove sets the end date to today.
- AC2: "Edit GMS Assignment" / "Edit GMO Assignment" history events are written per grant (old and new names).
- AC3: Assignment alerts for those grants are recalculated on save.
- AC4: GMM grants cannot be chosen.
- AC5: If the (switched-on) Upstream writeback fails, PAM retries up to 3 times, logs the failure to the writeback error log, and does not report success.

---

## 14. Alerts (ALR)

**FR-ALR-01 Nightly alert refresh.** After the nightly load, recalculate every alert (`03`, BR-ALR), store active alerts in `GMPA_ALERT` (one row per alert on a grant, document number, SF-425 report, application or recipient), and record raised and cleared events.

**FR-ALR-02 Payment request alerts** are calculated live from the due time and status (BR-MPA-70), not nightly.

**FR-ALR-03 Alert metrics snapshot.** After the refresh, store daily counts per alert metric (`GMPA_METRIC`) for trend tiles and 3- and 6-month charts, plus daily MPA metrics (status breakdown, total active, decisions) (BR-MET-06).

---

## 15. History (HIS)

**FR-HIS-01 Event log.** PAM records events for grants, recipients and payment requests. Event types (from `GMPA_EVENT_TYPE` and the payment request event types): Add/Edit/Delete Note (out of scope), Sent Email, UEI Expiration Date Change, Edit GMS Assignment, Edit GMO Assignment, UEI Expired, Drawdown alerts (Zero 90/120/180, All 120), Recipient Data Pulled into PAM, Budget Period Started/Ended, PMS Status Change, Grant Start Date, Grant Data Pulled to PAM, SF-425 Submitted/Approved/Rejected, PAA Created/In Progress/Complete/Active 45 Days/Active 1 Year/Past End Date, NCC Created/In Progress/Complete/90 and 30 Days Until End/Past Budget Period End Date, Grant Closed, Document Number Closed; payment request events (Request Created, Request is Routed, field changes, Approved, Rejected, Cancelled, Return of Funds Processed, reminder sent).
- AC1: Each event stores record, event type, user (or automation type "System"), old value, new value, comment and timestamp.
- AC2: Some event types are hidden from the grant and recipient History tabs (setting lists `pam.history.excludedGrantEvents` = 1, 2, 3, 13 and `pam.history.excludedRecipientEvents` = 1, 2, 3, 6, 7, 9 — today these hide note events and duplicate system events).

---

## 16. Management tab (MGT)

Shown in navigation only to OGM Tech users (`07`). Pages: **Alert Metrics**, **User Metrics**, **Combined Metrics**, **Payment Review Inboxes**.

**FR-MGT-01 Alert Metrics (Post-Award Alerts Metrics view).** Every alert type with its daily count and a 6-month trend chart. Grid: Date, Category, Sub-Category, Count. Filters: Date, Category, Sub-Category. Searchable: Category, Sub-Category.

**FR-MGT-02 User Metrics (administrators only).** Shows licenses, account status, activity and a 6-month trend:
- User Account Status stacked bar per license group (Active over Inactive; total = all accounts) (BR-MET-02).
- Logins per day, distinct users per day, page and record visits, interactions per month.
- Tabs/grids FR-MGT-03 to 06.

**FR-MGT-03 User Accounts grid.** Columns: Username, Status, Portfolio Groups, Role Groups, All Groups. Filter: Status (default Active). Searchable: Username.

**FR-MGT-04 User Account metrics grid.** Columns: Date, Category, Sub-Category, Count. Filters: Date, Category, Sub-Category.

**FR-MGT-05 User Activity grid.** Columns: Timestamp, Username, Type, Record Type Name, Record Type URL Stub, Identifier, View, Filter, Environment, Site URL Stub. Filters: Timestamp, Username, Environment, Site URL Stub, Record Type Name. Searchable: Username, Type, Record Type Name, Record Type URL Stub, Identifier, View, Environment, Site URL Stub.

**FR-MGT-06 User Logins grid.** Columns: Username, Login Date & Time, Last Activity Date Time, Logout Date & Time, User Activity Duration, Session Duration, Logout Reason, Status, Source IP, Location, Browser Info, User UUID, Session UUID. Filters: Timestamp, Username, Status (default Succeeded).

**FR-MGT-07 Combined Metrics** (the Appian page has a different label today; OGM can choose the final label). For users in the metrics feature groups: combined Alert Metrics and User Metrics views (the user metrics part only for the user-metrics group).

**FR-MGT-08 Payment Review Inboxes (MPA Routing Management).** (PF-07)
- Grid "All Payment Review Inboxes" grouped by grant program: Grant Program, inbox email(s), Last Updated By, Last Updated On.
- **Add Grant Program Routing** (button "Add Inbox"): Grant Program dropdown listing only programs with no active inbox (required); one or more Email rows ("Add New Email"; delete icon when more than one row); Save / Cancel.
- Pencil icon per program (tooltip "Update this Grant Program Routing") to edit or delete addresses.
- AC1: Each email must be valid and in the ACF agency domain ("Email must be a valid email address and have an "acf.hhs.gov" domain").
- AC2: Each address is one row; ID = grant program key + "###" + email. Re-adding a previously removed address re-activates that row instead of creating a duplicate.
- AC3: Removing an address sets it inactive; it is no longer used for routing from that moment (BR-MPA-12).
- AC4: Created and modified events are written to the grant program event history (who, when, what changed).
- AC5: Only permitted users can open the page and change inboxes (`07`).

---

## 17. Metrics and accounts (MET)

**FR-MET-01 Usage capture.** Daily jobs (JOB section) capture logins and logouts, site page usage, record usage and user-management changes into `NEXUS_USER_LOGIN`, `NEXUS_USER_ACTIVITY`, `NEXUS_USER_MANAGEMENT`, and refresh `NEXUS_USER_LICENSE`.

**FR-MET-02 Account inactivity emails.** (Switch `pam.feature.inactivityEmails`, **off** in Production today.)
- At 30 days without sign-in: "Post-Award Manager (PAM) Account Deactivation in 15 Days".
- At 45 days without sign-in: account deactivated and "Post-Award Manager (PAM) Account Deactivated".
- Both BCC the PAM shared mailbox; addressed by the user's full name.

---

## 18. Administration (ADM)

**FR-ADM-01 Users and groups.** Admins create users (username = lowercase email; first and last name in proper case; type Basic or Administrator; no password, PIV only), deactivate and reactivate them, and add them to one **role group** and one **portfolio group** (plus feature groups as needed). Changes are recorded (FR-MET-01). In the rebuild this is a simple admin screen over `PAM_APP_USER`, `PAM_APP_GROUP`, `PAM_APP_USER_GROUP`.

**FR-ADM-02 Settings.** Admins can view and change settings (switches, mailbox addresses, test lists, thresholds) listed in `10_Pick_Lists_and_Settings.md`. Changes are audited.

**FR-ADM-03 Email templates.** Admins can view templates and turn them on or off. **[Confirm]** whether template text editing is needed for the first build.

**FR-ADM-04 Data load monitor.** Admins can see each nightly job's last run, success flag, records written and run time (`UPV2_LOG_DATASYNC`), and re-run a job.

---

## 19. Scheduled processing (JOB)

**FR-JOB-01** Nightly Upstream load, 11:00 PM to about 3:00 AM ET (details and order in `05`, TR-JOB-01).
**FR-JOB-02** Alert and event refresh about 2:00 AM ET, after the load (FR-ALR-01).
**FR-JOB-03** Usage capture 5:30–6:00 AM ET; alert metrics 6:15 AM ET.
**FR-JOB-04** MPA daily notifications 8:00 AM ET (FR-MPA-14).
**FR-JOB-05** Account inactivity emails 5:00 and 5:15 AM ET (when switched on).
**FR-JOB-06** MPA mailbox listener runs continuously (or polls at least every 2 minutes).
**FR-JOB-07** Every job has an on/off switch, can be re-run by an admin, is safe to run twice and never overlaps itself; each run writes a log row.
