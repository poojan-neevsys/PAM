# PAM - Shared behavior, grids, saved filters and export - requirements (Baseline v2, December 6, 2026)

## Background

PAM (Post-Award Manager) supports the Administration for Children and Families (ACF) Office of Grants Management (OGM). It consolidates grant data from GrantSolutions, PMS and SAM.gov, raises alerts, and lets staff decide payment requests, email recipients and update grant assignments. This pack is part of the requirements for rebuilding PAM without Appian, preserving its functional behavior, role permissions, data semantics and key interfaces. Target: Angular single-page UI, Java 21 / Spring Boot 3 services, MySQL 8, keeping the existing schema plus the documented additions.

In scope: Home, Grants, Grant Detail, Recipients, Contacts, reports, payment approvals (MPA), email, assignment and contact changes behind production-off switches, shared grids, alerts, metrics, Management, administration and the nightly data refresh.

Test boundary: synthetic or masked data only; test-mode email and stubs for SSO, Upstream and PMS; no live PMS decisions or agency writes. Items marked [Confirm], known defects and open decisions (D-0NN) stay visible for review; they are not approved answers.

Source: PAM source package, Baseline v2, December 6, 2026 (user_story folder). Requirement IDs are the source IDs. IDs assigned in this document: PERM-nn (rows of the 07 role and permission matrix) and TPL-nn (08 email template bodies). NFR-MNT-04.2 and NFR-MNT-05.2 stand for the RTM trace keys NFR-MNT-04#2 and NFR-MNT-05#2. Not supplied to nStory: 13_User_Stories.md (withheld fallback backlog).

Packs: PAM_01_Payment_Approvals.md (Manage Payment Approvals (MPA), 98 requirements); PAM_02_Shared_UI.md (Shared behavior, grids, saved filters and export, 41 requirements); PAM_03_Home_Grants_Recipients.md (Home, Grants, Grant Detail and Recipients, 46 requirements); PAM_04_Contacts_Assignments_Email.md (Contacts, assignments, email and history, 51 requirements); PAM_05_Reports_Alerts.md (Reports and alerts, 44 requirements); PAM_06_Management_Admin_Jobs.md (Management, metrics, administration and scheduled processing, 42 requirements); PAM_07_NonFunctional_Technical.md (Non-functional, technical and acceptance requirements, 81 requirements); PAM_00_All.md (all 403).

## Shared behavior (GEN)

- FR-GEN-01: PAM shall provide Sign-in. Users sign in with their HHS PIV card through HHS single sign-on. There is no PAM password.
  - AC1: An unauthenticated user is sent to SSO and returned to the page they asked for.
  - AC2: A user who signs in but has no PAM account, or whose account is deactivated, sees a "no access" page with the PAM support mailbox address (setting pam.support.mailbox).
  - AC3: Every successful and failed sign-in, and every sign-out, is recorded for the User Logins grid (FR-MGT-06).
  - Related requirements: FR-MGT-06
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; SSO / group checks
  - Data (RTM; verify against 09): 07 roles; 10 settings
- FR-GEN-02: PAM shall provide Top navigation. Show on every page, in this order: Home (menu: Home, Payment Requests), Grants, Recipients, Contacts, Reports (menu, FR-RPT), Management (only for users allowed to see it, FR-MGT-01), and the user menu (name, settings, sign out).
  - AC1: The Payment Requests menu item shows only for users in the payment approval feature group (07_Roles_and_Permissions.md).
  - AC2: The selected page is highlighted (underlined) in the navigation.
  - Related requirements: FR-MGT-01
  - Screen capture: 02_Home_Nav_Menu.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; SSO / group checks
  - Data (RTM; verify against 09): 07 roles; 10 settings
- FR-GEN-03: PAM shall provide Record links. Every FAIN opens Grant Detail; every recipient name opens Recipient Detail; every contact name opens Contact Detail; every Request ID opens Payment Request Detail; Grant Program, Program Office and Portfolio values open their record pages (FR-GEN-09).
  - AC1: Links between PAM pages open in the same browser tab (so returning to a queue shows fresh counts).
  - AC2: Links to outside systems (Quick Links, USASpending) open in a new tab.
  - AC3: Clicking an email address opens the user's mail program with that address in To. Clicking an organization name on a contact opens that Recipient Detail.
  - Related requirements: FR-GEN-09
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; SSO / group checks
  - Data (RTM; verify against 09): 07 roles; 10 settings
- FR-GEN-04: PAM shall provide Alert badges. Wherever a grant, document number, application, payment request or recipient has active alerts, show each alert as a colored badge (tag).
  - AC1: Badge text, background and text color follow BR-ALR-02 (grid tags) or BR-ALR-03 (detail page alert cards with icon).
  - AC2: Badges for one row are shown in the display order in BR-ALR-01.
  - AC3: Grids use short tag names (for example "PmtReq Overdue", "No GMS", "UEI Exp 30 Days"); detail-page alert cards use the full name (for example "Payment Request Overdue", "UEI Expiring in 30 Days").
  - Business rules: BR-ALR-02, BR-ALR-03, BR-ALR-01
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; SSO / group checks
  - Data (RTM; verify against 09): 07 roles; 10 settings
- FR-GEN-05: PAM shall provide Metric tiles and trends. Report and list pages show count tiles. Where a tile shows a trend it reads, for example, "↓ 3,116 (−55%) vs. 30 days ago" (BR-MET-01). The UEI report tile reads "vs. 80 days ago" today; keep the period configurable (setting pam.metrics.trendDays.uei, default 80; all others 30).
  - Business rules: BR-MET-01
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; SSO / group checks
  - Data (RTM; verify against 09): 07 roles; 10 settings
- FR-GEN-06: PAM shall provide Charts. Donut and bar charts show a legend; hovering a segment shows a tooltip with the same label and value as the legend.
  - AC1: Clicking a chart segment filters the grid on the same page to that value (for example, clicking "UEI Expired" filters to recipients with that alert). Clicking it again clears that filter.
  - AC2: A note under the charts reads: "Hover over the data visualizations to view tooltips containing labels and their associated values."
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; SSO / group checks
  - Data (RTM; verify against 09): 07 roles; 10 settings
- FR-GEN-07: PAM shall provide Data freshness. Pages show data from the latest nightly load. Grant Detail shows a "Last Updated" date for the grant record.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; SSO / group checks
  - Data (RTM; verify against 09): 07 roles; 10 settings
  - Current status: Documented; feature inventory not explicit
- FR-GEN-08: PAM shall provide Empty values. Empty values show "–" in grids and on detail cards.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; SSO / group checks
  - Data (RTM; verify against 09): 07 roles; 10 settings
  - Current status: Documented; feature inventory not explicit
- FR-GEN-09: PAM shall provide Small record pages. Clicking a Grant Program, Program Office or Portfolio link opens a simple record page with a Summary card (name, acronym, type/sub-type, portfolio, program office, GrantSolutions module, CFDA numbers as available) and a Related Grants grid (FR-GRID behavior; columns as the Grants grid).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; SSO / group checks
  - Data (RTM; verify against 09): 07 roles; 10 settings

## List grids (GRID)

- FR-GRID-01: PAM shall provide Keyword search. A search box with placeholder "Search using keywords..." searches the page's searchable columns (listed per page). Search is case-insensitive and matches part of a value.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): 09 screen mapping; PAM_USER_GRID_PREFERENCE
- FR-GRID-02: PAM shall provide Filters. Multi-select filter dropdowns above the grid. Each page lists its own filters. Filters combine with AND; values inside one filter combine with OR. The Alert filter lists alert names alphabetically.
  - AC1: Some pages pre-select default filters (stated per page, for example Grants Status = Open, Pending, Reopened, Unknown). The user can change them.
  - AC2: A "Clear Filters" option resets to the page defaults.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): 09 screen mapping; PAM_USER_GRID_PREFERENCE
- FR-GRID-03: PAM shall provide Paging. The grid shows a page of rows with "first, previous, next, last" controls (« ‹ › ») and a count reading "1 – 20 of 1,234" (never "of many").
  - AC1: A "rows per page" dropdown changes the page size (default 10 on Payment Requests, 20 elsewhere). [Confirm] the exact choices offered today.
  - AC2: Grids that use "Load More" (Home lists, Contact Detail lists) add rows in steps and stop at 500 rows with the message "Maximum number of rows displayed is 500."
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): 09 screen mapping; PAM_USER_GRID_PREFERENCE
- FR-GRID-04: PAM shall provide Sorting. Clicking a column header sorts ascending; clicking again sorts descending; a sort indicator shows on the header. Each page states its default sort.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): 09 screen mapping; PAM_USER_GRID_PREFERENCE
- FR-GRID-05: PAM shall provide Show/Select Grid Columns. A "Show/Select Grid Columns" link under the grid opens a checklist of all available columns with "Select All" and "Select Default" links.
  - AC1: Default columns are listed per page. Extra columns available on grant-based grids: Portfolio, Grant Type, Grant Sub-Type, Awarding Agency, Funding Agency (plus any other grant field the page supports).
  - AC2: The user's column choice is remembered for that user and grid (PAM_USER_GRID_PREFERENCE).
  - AC3: Deselecting all columns is not allowed; at least the record link column stays.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): 09 screen mapping; PAM_USER_GRID_PREFERENCE
- FR-GRID-06: PAM shall provide Refresh. A refresh icon reloads the grid without losing filters.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): 09 screen mapping; PAM_USER_GRID_PREFERENCE
  - Current status: Documented; feature inventory not explicit
- FR-GRID-07: PAM shall provide Role columns. Grantor role columns always appear in the order GMS, GMO, PO, PAO, then recipient roles AO, PI/PD. A cell can list more than one name (comma-separated, alphabetical); long lists show the first names and "show more".
  - Business rules: BR-GEN-07
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): 09 screen mapping; PAM_USER_GRID_PREFERENCE
- FR-GRID-08: PAM shall provide Row selection. Grids that support bulk actions (Edit Assignment step 1) show row checkboxes and a "select all on page" checkbox, and a "View # Selected" link.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): 09 screen mapping; PAM_USER_GRID_PREFERENCE
  - Current status: Documented; feature inventory not explicit

## Saved filters (FLT)

- FR-FLT-01: PAM shall provide Save. A funnel icon next to the filters opens a menu: Clear Filters, Save Filters As…, Manage My Filters. "Save Filters As…" asks for a name and has a "Set as Default" checkbox.
  - Applies to every FR-FLT requirement: Available on every list grid that has filters (Grants, Recipients, Contacts tabs, every Report page, Payment Requests queue and the Home "My Assigned Grants" grid). Saved filters belong to one user and one grid.
  - AC1: The saved filter stores the selected filter values, the keyword text and the selected tab.
  - AC2: Names must be unique for that user and grid; a duplicate name shows an error.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; own filter only
  - Data (RTM; verify against 09): PAM_USER_SAVED_FILTER
- FR-FLT-02: PAM shall provide Use. Saved filters appear as a "Filters" row above the search box. Clicking one applies it; clicking it again removes it.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; own filter only
  - Data (RTM; verify against 09): PAM_USER_SAVED_FILTER
- FR-FLT-03: PAM shall provide Default. If the user has a default saved filter for a grid, it is applied automatically each time the user opens that page.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; own filter only
  - Data (RTM; verify against 09): PAM_USER_SAVED_FILTER
- FR-FLT-04: PAM shall provide Manage. "Manage My Filters" lists the user's saved filters for that grid. A star sets or unsets the default (only one default per grid). A delete icon removes a saved filter after confirmation.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; own filter only
  - Data (RTM; verify against 09): PAM_USER_SAVED_FILTER
- FR-FLT-05: PAM shall provide Grant Detail Financial Summary. The Financial Summary grid on Grant Detail also supports "My filters" (save, apply, default) with the same behavior.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; own filter only
  - Data (RTM; verify against 09): PAM_USER_SAVED_FILTER
- FR-FLT-06: PAM shall provide Storage. Saved filters are stored in PAM_USER_SAVED_FILTER (new table; Appian keeps them in its own platform store, so they are not in the exported database).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; own filter only
  - Data (RTM; verify against 09): PAM_USER_SAVED_FILTER

## Export (EXP)

- FR-EXP-01: PAM shall provide Export to Excel. Every list grid has an export (download) icon that downloads the rows that match the current search, filters and tab to an .xlsx file.
  - AC1: The file contains the columns currently shown, with the same headers and values as the screen (dates as dates, amounts as numbers).
  - AC2: File name is [Grid name]_YYYY-MM-DD.xlsx (Appian: PAM_RULE_ExportGrid_to_Excel).
  - AC3: Export is limited to 10,000 rows per file (setting pam.export.maxRows); if more match, the user sees a message to narrow the filters. [Confirm] the limit; Appian's built-in export limit applies today.
  - AC4: The Contacts "By Grant" pop-out panel also has an Export icon (FR-CON-01).
  - AC5: Every export is recorded as a user activity event (FR-MGT-05).
  - Related requirements: FR-CON-01, FR-MGT-05
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): 09 screen mapping; usage event
  - Open decision D-001 (High, Export cap vs performance): FR says 10,000 (confirm), NFR tests 65,000 rows in 30 seconds. Raise a question; do not decide.

## Roles and permissions

- PERM-11: PAM shall enforce this role permission: Action permission. Search, filter, sort, choose columns, export (All grids): allowed for ALL_USERS.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-12: PAM shall enforce this role permission: Action permission. Save / manage own filters (All grids): allowed for ALL_USERS; Only own filters.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-25: PAM shall enforce this role permission: Data visibility. All users see all grants, recipients, contacts and reports (no row-level restriction by portfolio today).
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-26: PAM shall enforce this role permission: Data visibility. Home shows only the signed-in user's assigned grants and payment requests (by assignment and owner email), but nothing is hidden elsewhere.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-27: PAM shall enforce this role permission: Data visibility. PII shown: contact names, emails and phones of grantor and recipient staff. No SSNs or bank data are stored.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).

## Process flows

- PF-11: PAM shall support the process flow 'Saved filters'. When opening a grid, load the saved user default if one exists, otherwise use the page default. Modify filters; use the funnel to save a named filter and optionally make it the default. Toggle saved-filter chips and use management controls to set the default or delete saved filters.

## Business rules: General

- BR-GEN-07: PAM shall enforce this business rule: Role order: Grantor roles GMS, GMO, PO, PAO; recipient roles AO (shown from "Grant ADO" in Upstream), PI/PD. Sort order everywhere: GMS 1, GMO 2, PO 3, PAO 4, ADO/AO 5, PI/PD 6, others 7. (Appian: roleSortOrder on CRMDB Grant Assignment.) Several people in one role: alphabetical by name.
  - Used by: FR-GRID-07

## Business rules: Alerts

- BR-ALR-01: PAM shall enforce this business rule: Display order: When a record has several alerts, show them in this order (Appian: PAM_RULE_sortAlerts): New Recipient; UEI Expired; UEI Exp 30 Days; UEI Exp 60 Days; UEI Exp 120 Days; UEI Registration Missing; PmtReq Needs Routing; PmtReq Overdue; PmtReq Due Soon; PmtReq Pending; SF-425 Review 14+ Days; SF-425 Review; SF-425 Delinquent 14+ Days; SF-425 Delinquent; NCC Open; NCC Past End Date; NCC 30 Days Until Close; NCC 90 Days Until Close; PAA Open; PAA Past End Date; PAA Active 1+ Year; PAA Active 45+ Days; Carryover Available; Closeout Past Due; Closeout Ready; Closeout Period; Full Drawdown 120 Days; No Drawdown 180+ Days; No Drawdown 120 Days; No Drawdown 90 Days; No GMS; No GMO; No PO; No PAO. In Alert filter dropdowns, list alerts alphabetically.
  - Used by: FR-GEN-04, FR-GDP-05
- BR-ALR-02: PAM shall enforce this business rule: Grid tag colors: (background / text) (Appian: PAM_RULE_getAlertColors):
  - Red (#F4E3DB / #B50909): SF-425 Review 14+ Days, SF-425 Delinquent 14+ Days, Closeout Past Due, UEI Expired, PmtReq Overdue.
  - Blue (#E7F6F8 / #2E6276): UEI Exp 120 Days, Full Drawdown 120 Days, Carryover Available, No GMS, No GMO, No PO, No PAO, UEI Exp 60 Days, PAA Active 1+ Year, NCC 90 Days Until Close, New Recipient; also the default.
  - Yellow (#FAF3D1 / #7A591A): SF-425 Review, SF-425 Delinquent, No Drawdown 180+ Days, NCC 30 Days Until Close, PAA Active 45+ Days, UEI Exp 30 Days, PmtReq Pending, PmtReq Due Soon.
  - Grey (#E9E9E9 / #434343): No Drawdown 90 Days, Closeout Period, NCC Past End Date, PAA Past End Date.
  - Green (#ECF3EC / #005C0F): Closeout Ready.
  - Used by: FR-GEN-04
- BR-ALR-03: PAM shall enforce this business rule: Detail-page alert cards: (background, icon, icon color):
  - Info, blue (#EAF6F8, info-circle, #336A90): No GMS, No GMO, No PAO, No PO, PAA Open, NCC Open, UEI Exp 60 Days, Full Drawdown 120 Days, Carryover Available, New Recipient; default.
  - Warning, yellow (#FFFBF4, exclamation-triangle, #FFA800): SF-425 Delinquent, SF-425 Review, UEI Exp 30 Days, No Drawdown 180+ Days, PmtReq Pending, PmtReq Due Soon.
  - Error, red (#FFF5F5, exclamation-circle, #DE0037): SF-425 Delinquent 14+ Days, SF-425 Review 14+ Days, UEI Expired, PmtReq Overdue.
  - Success, green (#ECF3EC, info-circle, #005C0F): Closeout Ready.
  - Neutral, grey (#E9E9E9, info-circle, #555555): Closeout Period, UEI Exp 120 Days, No Drawdown 90 Days.
  - Closeout Past Due: #FFF5F5, exclamation-triangle, #DE0037.
  - Used by: FR-GEN-04, FR-GDP-05

## Business rules: Metrics

- BR-MET-01: PAM shall enforce this business rule: Trend %: (today's count − count N days ago) ÷ count N days ago × 100, whole number; arrow down for a decrease, up for an increase. If the earlier count is 0, show the count change without a percentage. N = 30 (80 for the UEI report).
  - Used by: FR-GEN-05

## Validations, banners, pop-ups and messages

- VAL-22: PAM shall implement this UI rule: Field validation. Where: Save Filters As; Field: Name; Rule: Required; unique per user and grid; max 100; Message: "A filter with this name already exists" [Confirm]
- POP-14: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Delete saved filter; Title: Delete Filter; Text: "Delete saved filter [name]?" [Confirm]; Buttons: Cancel, Delete
- POP-15: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Load More reaches 500; Text: "Maximum number of rows displayed is 500"
- MSG-03: PAM shall implement this UI rule: Success or info message. When: Filter saved; Text: Saved filter appears as a chip; no pop-up
- MSG-06: PAM shall implement this UI rule: Success or info message. When: Charts; Text: "Hover over the data visualizations to view tooltips containing labels and their associated values."
- MSG-07: PAM shall implement this UI rule: Success or info message. When: Empty grid; Text: "No items available" [Confirm]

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
