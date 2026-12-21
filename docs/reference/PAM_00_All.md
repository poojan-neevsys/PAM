# PAM - Post-Award Manager - all requirements (Baseline v2, December 6, 2026)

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

## Home page (HOME)

- FR-HOME-01: PAM shall provide Personal view. Home is built around the grants assigned to the signed-in user (active GMS, GMO, PO or PAO assignment). The header reads "The metrics below are based on the N Grants assigned to you."
  - AC1: A user with no assigned grants sees zero counts, an empty My Assigned Grants grid with a message, and the Quick Links.
  - Screen capture: 01_Home_Dashboard.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; FEATURE_MPA for payment queue
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_SBR_GRANTASSIGNMENT; GMPA_ALERT; PAM_WF_PAYMENT_REQUEST
  - Current status: Documented; feature inventory not explicit
- FR-HOME-02: PAM shall provide My Assigned Payment Requests. Shown only to users in the payment approval feature group. A grid of undecided payment requests where the user is an owner (BR-MPA-20). Columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date. Sorted by Received Date, oldest first. Title shows the count. A "See All" link opens the Payment Requests queue (FR-MPA-03).
  - Business rules: BR-MPA-20
  - Related requirements: FR-MPA-03
  - Screen capture: 01_Home_Dashboard.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; FEATURE_MPA for payment queue
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_SBR_GRANTASSIGNMENT; GMPA_ALERT; PAM_WF_PAYMENT_REQUEST
- FR-HOME-03: PAM shall provide Grant Progress (Last 30 Days). A 2×2 tile block: PAAs Completed, NCCs Completed, SF-425s Completed, UEIs Renewed — counts for the user's grants in the last 30 days (BR-MET-04).
  - Business rules: BR-MET-04
  - Screen capture: 01_Home_Dashboard.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; FEATURE_MPA for payment queue
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_SBR_GRANTASSIGNMENT; GMPA_ALERT; PAM_WF_PAYMENT_REQUEST
- FR-HOME-04: PAM shall provide Alert cards. One card per alert family: Drawdowns, PAAs & NCCs, SF-425s, UEIs (plus Assignments, Carryover & Closeout and Payment Requests where the user has any). Each card shows an icon, "Grants with Alerts" count, "% over 30 days" (BR-MET-05) and a sub-count for each alert in the family (for example the PAAs & NCCs card lists PAA Active 45+ Days, PAA Active 1+ Year, NCC 90 Days Until Close, NCC 30 Days Until Close).
  - AC1: Clicking a sub-count filters My Assigned Grants to that alert.
  - Business rules: BR-MET-05
  - Screen capture: 01_Home_Dashboard.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; FEATURE_MPA for payment queue
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_SBR_GRANTASSIGNMENT; GMPA_ALERT; PAM_WF_PAYMENT_REQUEST
- FR-HOME-05: PAM shall provide My Assigned Grants. Grid of the user's grants. Columns: FAIN, Alerts, Recipient, Grant Program, Program Office, GMM/MGM, Budget Period End Date, Project Period End Date. Filters: common set (Portfolio, Region, Grant Program, Program Office, Recipient, GMM/MGM, Alert). Searchable: FAIN, Recipient, Grant Program. Default sort: FAIN.
  - Screen capture: 01_Home_Dashboard.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; FEATURE_MPA for payment queue
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_SBR_GRANTASSIGNMENT; GMPA_ALERT; PAM_WF_PAYMENT_REQUEST
- FR-HOME-06: PAM shall provide Quick Links. Links to GrantSolutions, PMS, Grants.gov, SAM.gov and USASpending.gov (URLs in setting pam.quickLinks), opening in a new tab.
  - Screen capture: 01_Home_Dashboard.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; FEATURE_MPA for payment queue
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_SBR_GRANTASSIGNMENT; GMPA_ALERT; PAM_WF_PAYMENT_REQUEST
- FR-HOME-07: PAM shall provide My PAM Activity. A short list of the user's own recent actions in PAM (emails sent, payment decisions, assignment edits, contacts added) from the history tables, newest first, with links to the record.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; FEATURE_MPA for payment queue
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_SBR_GRANTASSIGNMENT; GMPA_ALERT; PAM_WF_PAYMENT_REQUEST

## Grants list (GRT)

- FR-GRT-01: PAM shall provide Metric tiles. Total Active Grants; Grants with Assignment Alerts; Grants with Drawdown Alerts; Grants with SF-425 Alerts; Grants with UEI Alerts. Each alert tile shows the 30-day trend (FR-GEN-05).
  - Related requirements: FR-GEN-05
  - Screen capture: 07_Grants.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_GRANT_UEI
- FR-GRT-02: PAM shall provide Grant Obligation Period Breakdown. Stacked bar of active grants by where today falls in the current budget (obligation) period: "In first 120 days"; "In between first and last 120 days"; "In last 120 days"; "Outside of obligation period end date" (BR-GEN-09). Clicking a segment filters the grid (FR-GEN-06).
  - Business rules: BR-GEN-09
  - Related requirements: FR-GEN-06
  - Screen capture: 07_Grants.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_GRANT_UEI
- FR-GRT-03: PAM shall provide Grants grid. All grants in PAM.
  - Default columns: FAIN, Alerts, Recipient, Grant Program, Program Office, Project Period, Status, GMS, GMO, PO, PAO.
  - Optional columns: Portfolio, Region, GMM/MGM, Grant Type, Grant Sub-Type, Awarding Agency, Funding Agency, Budget Period, Current Document Number.
  - Filters: Portfolio, Region, Grant Program, Program Office, Recipient, GMM/MGM, GMS, GMO, PO, PAO, Status, Project End Date, Alert. (Note Tag and Task Status filters exist today but belong to Notes, which is out of scope.)
  - Default filter: Status = Open, Pending, Reopened, Unknown (closed grants hidden until the user adds Closed).
  - Searchable: FAIN, Recipient, Grant Program, GMS, GMO.
  - Default sort: FAIN ascending.
  - AC1: Status shows the readable status (BR-GEN-01).
  - Business rules: BR-GEN-01
  - Screen capture: 07_Grants.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_GRANT_UEI
- FR-GRT-04: PAM shall provide Edit Assignment entry point. An "Edit Assignment" action above the grid opens the assignment editor (FR-ASG-01). See FR-ASG-00 for its current Production state.
  - Related requirements: FR-ASG-01, FR-ASG-00
  - Screen capture: 07_Grants.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_GRANT_UEI
  - Current status: Documented; feature inventory not explicit

## Grant Detail page (GDP)

- FR-GDP-01: PAM shall provide Header and actions. Title shows the FAIN. Action buttons (top right, shown on every tab): Send Email (FR-EML-01), Add Recipient Contact (FR-CON-05), Edit Grantor Assignment (FR-ASG-01; MGM grants only).
  - Applies to every FR-GDP requirement: Opened from any FAIN link. Key: GRANT_PK.
  - AC1: If the grant has no recipient contacts, Send Email still opens and shows: "There are no recipient contacts on this grant. Add a recipient contact before sending an email." with a link to Add Recipient Contact.
  - AC2: Add Recipient Contact and Edit Grantor Assignment follow the switch in FR-ASG-00 / FR-CON-00.
  - Related requirements: FR-EML-01, FR-CON-05, FR-ASG-01, FR-ASG-00, FR-CON-00
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; switches for edits
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_PMS_GRANT_FCO_LINE; UPV2_APPLICATION; UPV2_PMS_AGENCY_STATUS_FFR
  - Current status: Documented; feature inventory not explicit
- FR-GDP-02: PAM shall provide Tabs. Grant Information (default), Contacts, History. (Notes tab is out of scope.)
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; switches for edits
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_PMS_GRANT_FCO_LINE; UPV2_APPLICATION; UPV2_PMS_AGENCY_STATUS_FFR
  - Current status: Documented; feature inventory not explicit
- FR-GDP-03: PAM shall provide Grant Summary card. Fields: FAIN; Current Document Number; Current PMS Budget Period (start – end of the current document number); Overall Project Period (grant start – end); GS Module (GrantSolutions module, GMM or MGM); Grant Program; ACF Program Office; OGM Portfolio; Funding Opportunity Number; ACF Region; USA Spending (link to the grant's USASpending page, new tab); Last Updated.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; switches for edits
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_PMS_GRANT_FCO_LINE; UPV2_APPLICATION; UPV2_PMS_AGENCY_STATUS_FFR
- FR-GDP-04: PAM shall provide Payment request alert cards. If the grant has an undecided payment request that is Pending or Due Soon (or Overdue), show an alert card at the top ("Payment Request Pending", "Payment Request Due Soon", "Payment Request Overdue") with the Request ID linking to the Payment Request Detail.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; switches for edits
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_PMS_GRANT_FCO_LINE; UPV2_APPLICATION; UPV2_PMS_AGENCY_STATUS_FFR
- FR-GDP-05: PAM shall provide Right rail. Right rail.
  - Grant Alerts: every active alert for the grant, its document numbers, applications, payment requests and recipient, as alert cards with icon (BR-ALR-03), in BR-ALR-01 order.
  - Grantor Primary Assignments: GMS, GMO, PO, PAO names; each name links to the contact.
  - Recipient Details: Recipient (link), State, EIN.
  - Recipient UEI Status: UEI, registration status, expiration date.
  - Recent Activity: latest history events (FR-HIS-01), newest first; email events show a "View Email" link that opens the sent email.
  - Business rules: BR-ALR-03, BR-ALR-01
  - Related requirements: FR-HIS-01
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; switches for edits
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_PMS_GRANT_FCO_LINE; UPV2_APPLICATION; UPV2_PMS_AGENCY_STATUS_FFR
- FR-GDP-06: PAM shall provide Financial Summary. One row per PMS document number line (FCO line) for the grant, from the PMS grant summary and line items.
  - Columns: Document Number, Alerts, FY, CAN, PMS Status, Obligation Period, Authorized Amount, Charged Amount, Disbursed Amount, Expired Amount, Remaining Amount.
  - Toggle: Active (document numbers not CLOSED) / All.
  - AC1: When one document number links to more than one grant, show each grant's PMS status on its own line in the same order as the grant numbers (BR-MPA-31).
  - AC2: Amounts in US dollars with thousands separators and cents. No expired amount may be blank when PMS provides one.
  - AC3: Supports saved filters (FR-FLT-05) and export.
  - Business rules: BR-MPA-31
  - Related requirements: FR-FLT-05
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; switches for edits
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_PMS_GRANT_FCO_LINE; UPV2_APPLICATION; UPV2_PMS_AGENCY_STATUS_FFR
- FR-GDP-07: PAM shall provide Financial Reports (SF-425). Open SF-425 reports for the grant, with an "All" toggle for past reports. Columns: Document Number, Alerts, Report Type (SF-425), Reporting Period, Frequency, Due Date, Submit Date, Agency Review Date, Status.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; switches for edits
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_PMS_GRANT_FCO_LINE; UPV2_APPLICATION; UPV2_PMS_AGENCY_STATUS_FFR
- FR-GDP-08: PAM shall provide Post-Award Amendments (PAA). Columns: Application Number, Alerts, PAA Type, Date Received, Days Since Received, Status, Substatus. Open items first; toggle to show completed.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; switches for edits
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_PMS_GRANT_FCO_LINE; UPV2_APPLICATION; UPV2_PMS_AGENCY_STATUS_FFR
- FR-GDP-09: PAM shall provide Non-Competing Continuations (NCC). Columns: Application Number, Alerts, Date Received, Days Since Received, Status, Substatus. Open items first; toggle to show completed.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; switches for edits
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_PMS_GRANT_FCO_LINE; UPV2_APPLICATION; UPV2_PMS_AGENCY_STATUS_FFR
- FR-GDP-10: PAM shall provide Contacts tab. Contacts tab.
  - Primary Assignments cards in order GMS, GMO, PO, PAO, AO, PI/PD; each shows name (link), email, phone and assignment start/end dates.
  - Upcoming and Expired Assignments grid: Name, Phone, Email, Role, Start Date, End Date, Status (Upcoming, Expired), Source.
  - Grant Associations grid (other contacts linked to the grant): Name, Phone, Email, Role, Source.
  - Add Recipient Contact button with type-ahead search to associate an existing PAM-created contact or create a new one (FR-CON-05).
  - Related requirements: FR-CON-05
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; switches for edits
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_PMS_GRANT_FCO_LINE; UPV2_APPLICATION; UPV2_PMS_AGENCY_STATUS_FFR
- FR-GDP-11: PAM shall provide History tab. Event log for the grant (FR-HIS-01) with filters Start Date, End Date, Event Type, and Clear Filters. Columns: Date, Event, User (or "System"), Details. Email events have "View Email".
  - Related requirements: FR-HIS-01
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; switches for edits
  - Data (RTM; verify against 09): UPV2_GRANT; UPV2_PMS_GRANT_SUMMARY; UPV2_PMS_GRANT_FCO_LINE; UPV2_APPLICATION; UPV2_PMS_AGENCY_STATUS_FFR

## Recipients (REC)

- FR-REC-01: PAM shall provide Metric tiles and charts. Tiles: Total Recipients; Average Grants per Recipient. Charts: Business Type Breakdown (donut, with counts); UEI Expiration Status Breakdown (Expiring 120 / 60 / 30 Days, Expired). Fine print: "The metrics below are based on Recipients with active grants." plus the hover note (FR-GEN-06).
  - Related requirements: FR-GEN-06
  - Screen capture: 08_Recipients_Active.png, 09_Recipients_All.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): UPV2_RECIPIENT_DETAIL; UPV2_RECIPIENT_REGISTRATION; UPV2_GRANT_UEI
- FR-REC-02: PAM shall provide Recipients grid. Tabs: Active (recipients with at least one active grant) and All.
  - Columns: Recipient, State/Territory, Business Type, Active Grants, Closed Grants, UEI, Days from Expiration, Alert.
  - Filters: Portfolio, Region, Grant Program, Program Office, State/Territory, Business Type, Alert.
  - Searchable: Recipient, UEI.
  - Default sort: Recipient ascending.
  - AC1: A UEI with no matching organization name shows "[No Recipient Name] for UEI [UEI]".
  - Screen capture: 08_Recipients_Active.png, 09_Recipients_All.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): UPV2_RECIPIENT_DETAIL; UPV2_RECIPIENT_REGISTRATION; UPV2_GRANT_UEI
- FR-REC-03: PAM shall provide Recipient Detail. Tabs: Recipient Information (default), Contacts, History. (Notes tab out of scope.) Action: Send Email (FR-EML-01).
  - Recipient Summary card: Recipient name, UEI, State, Business Type, Active Grants, Closed Grants, EIN, Last Modified.
  - Related Grants grid: FAIN, Alerts, Grant Program, Project Period, PMS Status, GMS, GMO, PO, PAO; filters Status and Alert.
  - Right rail: Recipient Alerts; UEI Status (UEI, status, expiration date, "Days from UEI Expiration"); Recent Activity.
  - Related requirements: FR-EML-01
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): UPV2_RECIPIENT_DETAIL; UPV2_RECIPIENT_REGISTRATION; UPV2_GRANT_UEI
- FR-REC-04: PAM shall provide Recipient Contacts tab. Recipient Contacts grid: Name, Phone, Email, Job Title, Active Grants, Source. Grantor Contacts grid: grantor staff assigned to the recipient's grants (Name, Phone, Email, Role, Active Grants). Add Recipient Contact button (FR-CON-05).
  - Related requirements: FR-CON-05
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): UPV2_RECIPIENT_DETAIL; UPV2_RECIPIENT_REGISTRATION; UPV2_GRANT_UEI
- FR-REC-05: PAM shall provide Recipient History tab. Event log for the recipient (UEI data pulled into PAM, UEI expiration changes, UEI expired, emails sent) with the same filters as FR-GDP-11.
  - Related requirements: FR-GDP-11
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS
  - Data (RTM; verify against 09): UPV2_RECIPIENT_DETAIL; UPV2_RECIPIENT_REGISTRATION; UPV2_GRANT_UEI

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

## Reports (RPT)

- FR-RPT-01: PAM shall provide Assignment Alerts. Tiles: Total Assignment Alerts; No GMO Assigned; No GMS Assigned; No GMO and GMS Assigned; No PO; No PAO. Grid of active grants: FAIN, Alerts, Recipient, Grant Program, GMM/MGM, GMS, GMO, PO, PAO. Filters: common set plus GMS, GMO, PO, PAO, Alert. Action: Edit Assignment (FR-ASG-01).
  - Applies to every FR-RPT requirement: Reports menu items (in this order): Amendment Alerts, Assignment Alerts, Carryover Alerts, Closeout Alerts, Drawdown Alerts, NCC Alerts, Payment Request Alerts, Recipient Alerts, SF-425 Alerts. (Notes Report is out of scope.) All report pages use FR-GRID, FR-FLT, FR-EXP and FR-GEN-05/06. Active tab = open items; All tab = everything. Each page opens with its alert filter pre-set to the page's alerts.
  - Related requirements: FR-ASG-01
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; MPA report read-only
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_METRIC; source entity per report (09)
- FR-RPT-02: PAM shall provide Carryover Alerts. Tile: Grants with Available Carryover (trend), plus Remaining Amount total ($ and % of authorized). Columns: FAIN, Alerts, Recipient, Project Period, Days Until Project Period End Date, Remaining Amount, Status, GMS, GMO, PO, PAO. Alert: Carryover Available (BR-ALR-20).
  - Business rules: BR-ALR-20
  - Screen capture: 15_Reports_Carryover.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; MPA report read-only
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_METRIC; source entity per report (09)
- FR-RPT-03: PAM shall provide Closeout Alerts. Tiles: Grants with Ready Closeouts; Closeout Periods; Past Due Closeouts (trends). Columns: FAIN, Alerts, Recipient, Budget Period, Project Period, Days Until Project Period End Date, Status, GMS, GMO, PO, PAO. Alerts: BR-ALR-21 to 23.
  - Business rules: BR-ALR-21, BR-ALR-22, BR-ALR-23
  - Screen capture: 16_Reports_Closeout.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; MPA report read-only
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_METRIC; source entity per report (09)
- FR-RPT-04: PAM shall provide Drawdown Alerts. Tabs Active / All. Tiles: Total Active Grants with Drawdown Alerts (% of active); No Drawdowns in First 90 / 120 / 180 Days; Full Drawdowns in First 120 Days. Columns: Document Number, Alerts, FAIN, Recipient, Obligation Period, GMS, GMO, PO, PAO. Filters include PO and PAO. One row per document number.
  - AC1: Tiles state whether they count document numbers or grants (BR-MET-03).
  - Business rules: BR-MET-03
  - Screen capture: 17_Reports_Drawdown.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; MPA report read-only
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_METRIC; source entity per report (09)
- FR-RPT-05: PAM shall provide Amendment (PAA) Alerts. Section title "Amendments (PAA) Metrics". Tiles: Total Active Amendments (application type PAA and status not COMPLETE); Completed in the Last 30 Days. Charts: PAA Alert Breakdown (Active 45+ Days, Active 1+ Year, Past End Date); PAA In-Progress Status Breakdown (substatus: SUBMITTED (POST AWARD), RECEIVED (POST AWARD PAPER SUBMISSION), WORK IN PROGRESS (POST AWARD), REVIEW IN PROGRESS (POST AWARD), (AMENDMENT) APPROVED (PROCESSING)). Columns: Application Number, Alerts, FAIN, Recipient, PAA Type, Date Received, Days Since Received, Substatus, GMS, GMO, PO, PAO. Filters: PAA Type, Substatus (default Submitted (Post Award) on the Active tab), Status (All tab only), Alert, common set.
  - AC1: The grid shows only PAA applications. The Active tab's row count with no alert filter equals Total Active Amendments.
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; MPA report read-only
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_METRIC; source entity per report (09)
- FR-RPT-06: PAM shall provide NCC Alerts. Tabs Active / All. Tile: Total Active NCCs (%). Charts: NCC Alert Breakdown (90 Days Until Close, 30 Days Until Close, Past End Date); NCC In-Progress Status Breakdown (SUBMITTED, WORK IN PROGRESS, REVIEW IN PROGRESS). Columns: Application Number, Alerts, FAIN, Recipient, Date Received, Days Since Received, Substatus, GMS, GMO, PO, PAO. Grid shows only NCC applications. Status column and filter show on the All tab only.
  - Screen capture: 18_Reports_NCC.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; MPA report read-only
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_METRIC; source entity per report (09)
- FR-RPT-07: PAM shall provide SF-425 Alerts. Tabs Active / All. Tiles: Total Active Grants with SF-425 Alerts (%); Submissions Overdue; Submissions Overdue 14+ Days; Approvals Overdue; Approvals Overdue 14+ Days. Charts: SF-425 Status Breakdown (Reports Created / Certified / Pending); SF-425 Delinquency Alert Trend (3 months); SF-425 Review Alert Trend (3 months). Columns: Document Number, Alerts, FAIN, Recipient, Reporting Period, Reporting Frequency, Report Status, GMS, GMO, PO, PAO. Filters add Frequency and Report Status. Alerts BR-ALR-30 to 33.
  - Business rules: BR-ALR-30, BR-ALR-31, BR-ALR-32, BR-ALR-33
  - Screen capture: 23_Reports_SF-425s.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; MPA report read-only
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_METRIC; source entity per report (09)
- FR-RPT-08: PAM shall provide Payment Request Alerts (read-only). Tabs Active / All. Tiles (2×2): Total Active Payment Requests; Needs Routing; Overdue; Due Soon. Breakdown counts by status (In Progress, Needs Routing, Overdue, Due Soon, Approved, Rejected, Cancelled, Return of Funds). Charts: Payment Requests Breakdown donut; Archived – Decision Breakdown donut. Columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s); All tab adds Decision, Decision By, Decision On. Filters: Portfolio, Region, Grant Program, Program Office, GMM/MGM, Status, GMS, GMO, Alert; All tab adds Decision, Decision By (person) and Decision On (date range, inclusive). Alert tags use short names: PmtReq Needs Routing, PmtReq Overdue, PmtReq Due Soon, PmtReq Pending.
  - Screen capture: 20_Reports_Payment_Requests.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; MPA report read-only
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_METRIC; source entity per report (09)
- FR-RPT-09: PAM shall provide Recipient Alerts. One page with two views, defaulting to UEI.
  - UEI: Tiles Total UEI Alerts; Active UEIs; UEIs Expiring in 30 / 60 / 120 Days; UEIs Expired (trend "vs. 80 days ago"). Chart: UEI Alerts Trend (3 months, one line per alert). Columns: Recipient, Alert, Active Grants, UEI, Expiration Date, Days from Expiration. Filters: Portfolio, Region, Grant Program, Program Office, State/Territory, Business Type, Alert.
  - New Recipient: Tiles Active UEIs; Total New Recipient Alerts. Same columns. Rule BR-ALR-60.
  - Business rules: BR-ALR-60
  - Screen capture: 21_Reports_Recipient_Alerts_UEI.png, 22_Reports_Recipient_Alerts_New_Recipient.png
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS; MPA report read-only
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_METRIC; source entity per report (09)
  - Open decision D-007 (Medium, New Recipient broken trace): Screen inventory references FR-RPT-10; no FR-RPT-10 exists; FR-RPT-09 covers both views. Raise a question; do not decide.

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

## Alerts (ALR)

- FR-ALR-01: PAM shall provide Nightly alert refresh. After the nightly load, recalculate every alert (03, BR-ALR), store active alerts in GMPA_ALERT (one row per alert on a grant, document number, SF-425 report, application or recipient), and record raised and cleared events.
  - Process flow: PF-09
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System; read-only users see alerts
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_ALERT_TYPE; GMPA_METRIC
- FR-ALR-02: PAM shall provide Payment request alerts. Payment request alerts are calculated live from the due time and status (BR-MPA-70), not nightly.
  - Business rules: BR-MPA-70
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System; read-only users see alerts
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_ALERT_TYPE; GMPA_METRIC
  - Current status: Documented; feature inventory not explicit
- FR-ALR-03: PAM shall provide Alert metrics snapshot. After the refresh, store daily counts per alert metric (GMPA_METRIC) for trend tiles and 3- and 6-month charts, plus daily MPA metrics (status breakdown, total active, decisions) (BR-MET-06).
  - Business rules: BR-MET-06
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): System; read-only users see alerts
  - Data (RTM; verify against 09): GMPA_ALERT; GMPA_ALERT_TYPE; GMPA_METRIC

## History (HIS)

- FR-HIS-01: PAM shall provide Event log. PAM records events for grants, recipients and payment requests. Event types (from GMPA_EVENT_TYPE and the payment request event types): Add/Edit/Delete Note (out of scope), Sent Email, UEI Expiration Date Change, Edit GMS Assignment, Edit GMO Assignment, UEI Expired, Drawdown alerts (Zero 90/120/180, All 120), Recipient Data Pulled into PAM, Budget Period Started/Ended, PMS Status Change, Grant Start Date, Grant Data Pulled to PAM, SF-425 Submitted/Approved/Rejected, PAA Created/In Progress/Complete/Active 45 Days/Active 1 Year/Past End Date, NCC Created/In Progress/Complete/90 and 30 Days Until End/Past Budget Period End Date, Grant Closed, Document Number Closed; payment request events (Request Created, Request is Routed, field changes, Approved, Rejected, Cancelled, Return of Funds Processed, reminder sent).
  - AC1: Each event stores record, event type, user (or automation type "System"), old value, new value, comment and timestamp.
  - AC2: Some event types are hidden from the grant and recipient History tabs (setting lists pam.history.excludedGrantEvents = 1, 2, 3, 13 and pam.history.excludedRecipientEvents = 1, 2, 3, 6, 7, 9 — today these hide note events and duplicate system events).
  - Screen capture: none; layout from the written specification
  - Role context (RTM; verify against 07 / PERM items): ALL_USERS / FEATURE_MPA by record type
  - Data (RTM; verify against 09): Event history; PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY; PAM_EMAIL_SENT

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

- PERM-01: PAM shall enforce this role permission: Page access. Home, Grants, Grant Detail, Recipients, Recipient Detail, Contacts, Contact Detail, Grant Program / Program Office / Portfolio pages: visible to ALL_USERS.
  - Groups (07 section 1): ALL_USERS (Every PAM user. Can open PAM and all read-only pages); ROLE_GMS (Grants Management Specialists); ROLE_GMO (Grants Management Officers); ROLE_PORTFOLIO_DIRECTOR (Portfolio directors); ROLE_GRANT_STAFF (Other OGM staff); PORTFOLIO_[name] (The user's portfolio (shown on User Accounts)); OGM_TECH_USERS (OGM Tech team: Management tab, Payment Review Inboxes, delete any note); ADMINISTRATORS (System administrators: User Metrics, user management, settings, job re-runs); USER_MANAGEMENT (Can create, deactivate and reactivate users and change groups); FEATURE_MPA (Sees Home → Payment Requests and My Assigned Payment Requests; can act on requests); FEATURE_MPA_ROUTING (Can add, change and remove Payment Review Inboxes (today: three named OGM business owners)); FEATURE_METRICS_ALERTS (Combined Metrics — alert view); FEATURE_METRICS_USERS (Combined Metrics — user view); MPA_TEST_RECIPIENTS (In test mode, MPA decision emails go to these members); JOB_ALERT_RECEIVERS (Receive job failure emails)
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-02: PAM shall enforce this role permission: Page access. Reports (all report pages, including Payment Request Alerts): visible to ALL_USERS.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-03: PAM shall enforce this role permission: Page access. Home → Payment Requests (queue): visible to FEATURE_MPA.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-04: PAM shall enforce this role permission: Page access. Payment Request Detail: visible to FEATURE_MPA (read-only from the report for others: [Confirm]).
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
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
- PERM-11: PAM shall enforce this role permission: Action permission. Search, filter, sort, choose columns, export (All grids): allowed for ALL_USERS.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-12: PAM shall enforce this role permission: Action permission. Save / manage own filters (All grids): allowed for ALL_USERS; Only own filters.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-13: PAM shall enforce this role permission: Action permission. Send Email (Grant Detail, Recipient Detail): allowed for ALL_USERS; Test mode outside Production.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-14: PAM shall enforce this role permission: Action permission. Add Recipient Contact (Contacts, Grant Detail, Recipient Detail): allowed for ALL_USERS; Switch pam.feature.contactEdit (off in Production).
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-15: PAM shall enforce this role permission: Action permission. Edit Recipient Contact (Contact Detail): allowed for ALL_USERS; Same switch; non-PAM contacts: Comment only.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-16: PAM shall enforce this role permission: Action permission. Edit Grantor Assignment (Grants, Grant Detail, Assignment report): allowed for ALL_USERS [Confirm] limit to GMO / Portfolio Director; MGM grants only; switch pam.feature.assignmentEdit (off in Production).
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-17: PAM shall enforce this role permission: Action permission. Approve, Reject, Confirm Return of Funds (Payment Request Detail): allowed for FEATURE_MPA; Not overdue, not decided; reason and amount set. [Confirm] owners-only.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-18: PAM shall enforce this role permission: Action permission. Update Request, Update Routing (Payment Request Detail): allowed for FEATURE_MPA; Not overdue, not decided.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-19: PAM shall enforce this role permission: Action permission. Cancel payment request (Payment Request Detail): allowed for FEATURE_MPA; Not decided (allowed when overdue).
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-20: PAM shall enforce this role permission: Action permission. Decide by email reply (Email): allowed for Any sender in an allowed domain with the matching decision key; First decision wins.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-21: PAM shall enforce this role permission: Action permission. Add / update / remove Payment Review Inbox (Management): allowed for FEATURE_MPA_ROUTING; Agency domain emails only.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-22: PAM shall enforce this role permission: Action permission. View User Metrics grids (Management): allowed for ADMINISTRATORS.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-23: PAM shall enforce this role permission: Action permission. Create / deactivate / reactivate users, change groups (Admin): allowed for USER_MANAGEMENT / ADMINISTRATORS; Recorded in user management log.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-24: PAM shall enforce this role permission: Action permission. Change settings, re-run jobs (Admin): allowed for ADMINISTRATORS; Audited.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-25: PAM shall enforce this role permission: Data visibility. All users see all grants, recipients, contacts and reports (no row-level restriction by portfolio today).
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-26: PAM shall enforce this role permission: Data visibility. Home shows only the signed-in user's assigned grants and payment requests (by assignment and owner email), but nothing is hidden elsewhere.
  - ID assigned in this document (07 has no IDs). The server checks group membership for every page and action; hiding a button is not enough (07).
- PERM-27: PAM shall enforce this role permission: Data visibility. PII shown: contact names, emails and phones of grantor and recipient staff. No SSNs or bank data are stored.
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
- PF-06: PAM shall support the process flow 'Edit Grantor Assignment (MGM grants)'. From the relevant grant page or report, select one or more eligible MGM grants. Choose Change, Keep or Remove for GMS, GMO, PO and PAO roles. For Change, select the assignee, lock the start to today and optionally enter a future end date. Confirm, end old assignments today, create PAM-sourced assignments and record history/alerts. If the write-back switch is on, invoke the integration, retry up to three times and log the result; the source baseline disables write-back.
  - Linked requirements: FR-ASG-01
- PF-07: PAM shall support the process flow 'Payment Review Inbox management'. Authorize the management group before showing the inbox editor. Add a program without an active inbox or edit an existing program. Validate one or more email addresses against the allowed agency domain. Correct errors before saving. Save one active row per address; reactivate a previously removed address when re-added and mark removed addresses inactive. Record the audit event; routing uses the updated active inboxes.
  - Linked requirements: FR-MGT-08
- PF-08: PAM shall support the process flow 'Payment request lifecycle'. Requests begin Open or Needs Routing. Update Routing can return Needs Routing to Open when matched. Approve, Reject, Return of Funds and Cancel create terminal states, subject to the decision rules. Due Soon and Overdue are calculated, not stored decision states. Terminal requests are read-only; maintain tracker and audit history. Source notes: Notes: Overdue and Due Soon are calculated from the due time, not stored. Stored statuses are Open, Needs Routing, Approved, Rejected, Cancelled, Return of Funds. Status Tracker steps: Request Received → Needs Routing/Routed → In Review → Decision.
- PF-09: PAM shall support the process flow 'Nightly load and alert refresh'. Run the nightly chain: 11 PM reference data; midnight grants and links; 12:30 AM PMS documents and lines; 12:45 AM assignments then contacts; 1 AM applications, recipients and registration; 2 AM alert refresh; 3 AM history; 5:30-6:15 AM usage and alert metrics; 8 AM MPA notifications. Log each job, stage and validate loads, retain prior data on failure, and record raised/cleared alert events. Confirm dependency and timing details before implementation. Source notes: Each step writes a row to UPV2_LOG_DATASYNC (success, counts, start, end). Upstream sends a full refresh; load to staging, validate, then replace, so a failed load never leaves a half-loaded table.
  - Linked requirements: FR-ALR-01
- PF-10: PAM shall support the process flow 'Send Email from a grant or recipient'. Start Send Email from a grant or recipient. If no recipient contact is available, show the contact link. Otherwise prepopulate From with the current user, To with recipients and CC with grantors. Select an alert template or custom message, substitute placeholders and signature, allow editing, then send. In test mode use the configured sink; otherwise send to To/CC and BCC the PAM mailbox. Record the audit event.
- PF-11: PAM shall support the process flow 'Saved filters'. When opening a grid, load the saved user default if one exists, otherwise use the page default. Modify filters; use the funnel to save a named filter and optionally make it the default. Toggle saved-filter chips and use management controls to set the default or delete saved filters.
- PF-12: PAM shall support the process flow 'Account inactivity (switch off in Production)'. Run the inactivity warning and deactivation checks daily: warn at 30 days and deactivate at 45 days, subject to the switch and source rules. The job schedule lists 5:00 AM and 5:15 AM; production switch is off in the documented baseline.

## Business rules: General

- BR-GEN-01: PAM shall enforce this business rule: Readable PMS status: O → OPEN, P → PENDING, R → REOPENED, C → CLOSED; anything else → UNKNOWN on screens that show a status filter, blank elsewhere. (Appian: UPV2_CALC_PMS_STATUS_READABLE.) Screen labels use title case: Open, Pending, Reopened, Closed, Unknown, "Reopened/Pending", "No Open PMS Data", "No Open PMS Data, Expired Project Period" (labels exist in GMPA_TEXT_LABEL_AWARD_STATUS_*).
  - Used by: FR-GRT-03
- BR-GEN-02: PAM shall enforce this business rule: Active grant: A grant is active unless its PMS status is CLOSED.
- BR-GEN-03: PAM shall enforce this business rule: Remaining amount: For a document number: Remaining = Authorized − Disbursed − Expired when Authorized > 0, never below 0; otherwise 0. (Appian: UPV2_CALC_PMS_REMAINING_AMOUNT.)
- BR-GEN-04: PAM shall enforce this business rule: Current document number: The grant's current document number is the one flagged current (latest budget year; IS_CURRENT_DOCNUMBER). Drawdown alerts use only the current document number.
- BR-GEN-05: PAM shall enforce this business rule: Discretionary: A grant is discretionary when its grant program category is DISCRETIONARY.
- BR-GEN-06: PAM shall enforce this business rule: Data start: PAM holds ACF grants whose project period starts on or after October 1, 2019.
- BR-GEN-07: PAM shall enforce this business rule: Role order: Grantor roles GMS, GMO, PO, PAO; recipient roles AO (shown from "Grant ADO" in Upstream), PI/PD. Sort order everywhere: GMS 1, GMO 2, PO 3, PAO 4, ADO/AO 5, PI/PD 6, others 7. (Appian: roleSortOrder on CRMDB Grant Assignment.) Several people in one role: alphabetical by name.
  - Used by: FR-GRID-07
- BR-GEN-08: PAM shall enforce this business rule: GMM vs MGM: GMM grants get assignments from GrantSolutions and cannot be edited in PAM. MGM grants are assigned in PAM.
- BR-GEN-09: PAM shall enforce this business rule: Obligation period buckets: (Grants page chart), using the grant's current budget period and today:
  - In first 120 days: today − budget start ≤ 120.
  - In last 120 days: budget end − today ≤ 120 and ≥ 0.
  - In between first and last 120 days: neither of the above and today ≤ budget end.
  - Outside of obligation period end date: today > budget end.
  - If a period is shorter than 240 days, "first 120 days" wins. [Confirm] the tie rule against the Test environment counts.
  - Used by: FR-GRT-02
  - Review status: Confirm
- BR-GEN-10: PAM shall enforce this business rule: Grant date calculations: (Appian calculated fields on SBR Grant; all null when the grant is CLOSED):
  - Days since project start = today − grant start date.
  - Days until project end = grant end date − today ("Days Until Project Period End Date").
  - Days since budget period start = today − budget start; days until budget period end = budget end − today.
  - In last budget period = budget end date equals grant end date.
  - In first budget period = budget start date equals grant start date.
  - Budget quarter = 1st Quarter (≤ 90 days since budget start), 2nd (≤ 180), 3rd (≤ 270), 4th (≤ 365).
  - Starting quarter (federal fiscal) = Q1 Grant if the grant starts Oct-Dec, Q2 Jan-Mar, Q3 Apr-Jun, Q4 Jul-Sep.
  - For CLOSED grants: days since grant end = today − grant end date.
- BR-GEN-11: PAM shall enforce this business rule: Counts on recipients: Active Grants = the recipient's grants not CLOSED; Closed Grants = CLOSED. Contacts: Active Grants on a contact = its assigned grants not CLOSED.
- BR-GEN-12: PAM shall enforce this business rule: Document number to grants: A document number normally belongs to one grant; it can belong to at most two (typical for entitlement grants). Show both where the screen lists grant data for a document number.

## Business rules: Alerts

- BR-ALR-00: PAM shall enforce this business rule: Alert catalogue: Alert types and IDs (GMPA_ALERT_TYPE, GMPA_INT_ALERT_TYPE_ID_*): No GMO 1, No GMS 2, SF-425 Delinquent 3, SF-425 Delinquent 14+ Days 4, SF-425 Review 5, SF-425 Review 14+ Days 6, UEI Exp 60 Days 7, UEI Exp 30 Days 8, UEI Expired 9, PAA Active 45+ Days 10, PAA Active 1+ Year 11, PAA Past End Date 12, PAA Open 13, NCC 90 Days Until Close 14, NCC 30 Days Until Close 15, NCC Past End Date 16, NCC Open 17, No Draw 120 Days 18, No Draw 90 Days 19, No Draw 180+ Days 20, Full Draw 120 Days 21, No PO 22, No PAO 23, Carryover Available 24, Closeout Ready 25, Closeout Period 26, Closeout Past Due 27, UEI Exp 120 Days 28. Calculated by PAM in addition: New Recipient, UEI Registration Missing, PmtReq Needs Routing, PmtReq Overdue, PmtReq Due Soon, PmtReq Pending. Current display labels (after GC-2621): "Full Drawdown in 120 Days", "No Drawdown in 90 / 120 / 180 Days", "SF-425 Delinquent", "SF-425 Delinquent 14+ Days", "SF-425 Review", "SF-425 Review 14+ Days", "UEI Registration Missing", "UEI Expired", "UEI Expiring in 120 / 60 / 30 Days" (grid tags: "UEI Exp 120 Days" etc.).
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
- BR-ALR-04: PAM shall enforce this business rule: When alerts are calculated: Grant, document number, SF-425, application and UEI alerts are recalculated after the nightly load (stored as active rows in GMPA_ALERT; Appian also keeps a per-record tag in the _Z tables). An alert is "raised" the first night its condition is true and "cleared" the first night it is false; both are history events. Payment request alerts are calculated live (BR-MPA-70). No alert is raised on a CLOSED grant except where stated.

## Business rules: Assignment alerts (grant)

- BR-ALR-10: PAM shall enforce this business rule: No GMS / No GMO / No PO / No PAO: the grant is not CLOSED and has no active assignment with that role (BR-ASG-01). One alert per missing role. (Appian: UPV2_FINALIZE_GRANT_ALERT_ASSIGNMENT_HELPER.)

## Business rules: Carryover and closeout (grant)

- BR-ALR-20: PAM shall enforce this business rule: Carryover Available: Grant not CLOSED; discretionary; current budget end date before the grant end date (not in last year); and at least one earlier document number (minimum budget start before the current budget start) has Remaining > 0. (Appian: UPV2_FINALIZE_GRANT_ALERT_CARRYOVER.) Closeout (Appian: UPV2_FINALIZE_GRANT_ALERT_CLOSEOUT): grant not CLOSED, no document number CLOSED, all SF-425 reports complete. Days since end = today − grant end date.
  - Used by: FR-RPT-02
- BR-ALR-21: PAM shall enforce this business rule: Closeout Ready: 0 < days ≤ 90.
  - Used by: FR-RPT-03
  - Open decision D-004 (High, Closeout SF-425 defect): Documented Appian SF-425 complete check always passes; intended rule requires all reports approved or rejected. Raise a question; do not decide.
- BR-ALR-22: PAM shall enforce this business rule: Closeout Period: 90 < days ≤ 365. (Code label "Closeout Available"; use "Closeout Period".)
  - Used by: FR-RPT-03
  - Open decision D-004 (High, Closeout SF-425 defect): Documented Appian SF-425 complete check always passes; intended rule requires all reports approved or rejected. Raise a question; do not decide.
- BR-ALR-23: PAM shall enforce this business rule: Closeout Past Due: days > 365. Note: the Appian SF-425-complete check always passes (logic error). [Confirm] with OGM whether to apply the intended check (every report HQ APPROVED or HQ REJECTED).
  - Used by: FR-RPT-03
  - Review status: Confirm
  - Open decision D-004 (High, Closeout SF-425 defect): Documented Appian SF-425 complete check always passes; intended rule requires all reports approved or rejected. Raise a question; do not decide.

## Business rules: SF-425 (document number)

- BR-ALR-30: PAM shall enforce this business rule: SF-425 Delinquent: no submit date, due date present, due date ≤ today and > today − 14.
  - Used by: FR-RPT-07
- BR-ALR-31: PAM shall enforce this business rule: SF-425 Delinquent 14+ Days: no submit date, due date ≤ today − 14.
  - Used by: FR-RPT-07
- BR-ALR-32: PAM shall enforce this business rule: SF-425 Review: submitted, due date present, no agency review date, status not HQ APPROVED / HQ REJECTED, submit date ≤ today and > today − 14.
  - Used by: FR-RPT-07
- BR-ALR-33: PAM shall enforce this business rule: SF-425 Review 14+ Days: as Review, submit date ≤ today − 14. Tile names: Submissions Overdue (= Delinquent), Submissions Overdue 14+ Days, Approvals Overdue (= Review), Approvals Overdue 14+ Days.
  - Used by: FR-RPT-07

## Business rules: Drawdown (current document number)

- BR-ALR-40: PAM shall enforce this business rule: No Drawdown 180+ Days: days ≥ 180, Charged = 0, Disbursed = 0.
  - Open decision D-005 (High, Drawdown logic defect): Risk log mentions known no-drawdown obligation period defect but does not describe corrected implementation. Raise a question; do not decide.
- BR-ALR-41: PAM shall enforce this business rule: No Drawdown 120 Days: 120 ≤ days < 180, Charged = 0, Disbursed = 0.
  - Open decision D-005 (High, Drawdown logic defect): Risk log mentions known no-drawdown obligation period defect but does not describe corrected implementation. Raise a question; do not decide.
- BR-ALR-42: PAM shall enforce this business rule: No Drawdown 90 Days: 90 ≤ days < 120, Charged = 0, Disbursed = 0.
  - Open decision D-005 (High, Drawdown logic defect): Risk log mentions known no-drawdown obligation period defect but does not describe corrected implementation. Raise a question; do not decide.
- BR-ALR-43: PAM shall enforce this business rule: Full Drawdown 120 Days: days ≤ 120, Authorized − Charged = 0 and Authorized − Disbursed = 0. Sort on the Drawdown report: Full 120, No 180+, No 120, No 90.
  - Open decision D-005 (High, Drawdown logic defect): Risk log mentions known no-drawdown obligation period defect but does not describe corrected implementation. Raise a question; do not decide.

## Business rules: Applications (PAA and NCC)

- BR-ALR-44: PAM shall enforce this business rule: PAA Active 45+ Days: 45 ≤ days < 365, not complete, grant not CLOSED.
- BR-ALR-45: PAM shall enforce this business rule: PAA Active 1+ Year: days ≥ 365, not complete, grant not CLOSED.
- BR-ALR-46: PAM shall enforce this business rule: PAA Past End Date: not complete, and grant CLOSED or grant end date ≤ today. NCC (type NON-COMPETING CONTINUATION), days = budget end date − today:
- BR-ALR-47: PAM shall enforce this business rule: NCC 90 Days Until Close: 31 ≤ days ≤ 90, not complete, grant not CLOSED, not in last budget period.
- BR-ALR-48: PAM shall enforce this business rule: NCC 30 Days Until Close: 0 ≤ days ≤ 30, same conditions.
- BR-ALR-49: PAM shall enforce this business rule: NCC Past End Date: not complete, and grant CLOSED, or grant end ≤ today, or in last budget period.
- BR-ALR-50a: PAM shall enforce this business rule: PAA Open / NCC Open: any open application of that type that has none of the above. "Days Since Received" column = today − received date for applications not COMPLETE on grants not CLOSED, else blank.

## Business rules: UEI and recipient (recipient; shown on all its grants)

- BR-ALR-50: PAM shall enforce this business rule: UEI Exp 120 Days: 60 < days ≤ 120.
- BR-ALR-51: PAM shall enforce this business rule: UEI Exp 60 Days: 30 < days ≤ 60.
- BR-ALR-52: PAM shall enforce this business rule: UEI Exp 30 Days: 0 < days ≤ 30.
- BR-ALR-53: PAM shall enforce this business rule: UEI Expired: days ≤ 0.
- BR-ALR-54: PAM shall enforce this business rule: UEI Registration Missing: the recipient's UEI has no SAM registration record. [Confirm] whether it is limited to recipients with active grants.
  - Review status: Confirm
- BR-ALR-60: PAM shall enforce this business rule: New Recipient: (exact, from Appian calculated fields):
  - A grant is a new grant when it is not CLOSED, it is in its first budget period (budget start date = grant start date), and it started 365 days ago or less.
  - Count the recipient's new grants, but only when the recipient has no CLOSED grants, or its closed grants ended 1,460 days (4 years) or more ago.
  - The recipient gets New Recipient when it has at least one active grant and that count equals its number of active grants (every active grant is new).
  - The alert shows on Recipient Detail, on Grant Detail for each of its grants, in grids and filters, and on the New Recipient report.
  - Used by: FR-RPT-09

## Business rules: Assignments

- BR-ASG-01: PAM shall enforce this business rule: Active assignment: An assignment is active when it is flagged active and: start ≤ today and (no end date or end ≥ today), or no start date and end ≥ today. (Appian: isActiveAssignment.)
- BR-ASG-02: PAM shall enforce this business rule: Assignment status: (Contacts tab, Contact Detail): Upcoming if start date > today and the grant is not CLOSED; Expired if end date < today or the grant is CLOSED; otherwise Active. Colors: Active #82C272, Upcoming #005FAA, Expired #9D9D9D.
- BR-ASG-03: PAM shall enforce this business rule: Primary role: Primary assignments are roles GMS Assignment, GMO Assignment, PO Assignment, PAO Assignment, Grant PI/PD, Grant ADO. A contact can hold several roles on one grant (stored comma-separated).
- BR-ASG-04: PAM shall enforce this business rule: Edits: Change and Remove set the old assignment's end date to today; new assignments start today; a future end date is optional. Only MGM grants. Source = PAM, manually defined = true.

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

- BR-MPA-20: PAM shall enforce this business rule: My Assigned Payment Requests = undecided requests whose owner list contains the user's email: Everyone in the payment approval feature group sees the full queue.
  - Used by: FR-HOME-02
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
- BR-MPA-31: PAM shall enforce this business rule: When one document number links to more than one grant, show each grant's PMS status on its own line,: in grant order (Financial Summary and Confirm Update Routing; the pop-up also shows the recipient).
  - Used by: FR-GDP-06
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

## Business rules: Metrics

- BR-MET-01: PAM shall enforce this business rule: Trend %: (today's count − count N days ago) ÷ count N days ago × 100, whole number; arrow down for a decrease, up for an increase. If the earlier count is 0, show the count change without a percentage. N = 30 (80 for the UEI report).
  - Used by: FR-GEN-05
- BR-MET-02: PAM shall enforce this business rule: User Account Status: For each license group, Active stacked over Inactive; total = all accounts in the group.
  - Used by: FR-MGT-02
- BR-MET-03: PAM shall enforce this business rule: Level: Drawdown and SF-425 counts exist at document-number and grant level; each tile says which.
  - Used by: FR-RPT-04
- BR-MET-04: PAM shall enforce this business rule: Grant Progress (Last 30 Days): for the user's grants: PAAs Completed (PAA status became COMPLETE), NCCs Completed, SF-425s Completed (SF-425 approved), UEIs Renewed (registration expiration date moved later) - each counted from history events in the last 30 days. [Confirm] against the Test environment.
  - Used by: FR-HOME-03
  - Review status: Confirm
- BR-MET-05: PAM shall enforce this business rule: "% over 30 days": on Home alert cards: share of the card's alerted grants whose alert has been active more than 30 days. [Confirm] against the Test environment.
  - Used by: FR-HOME-04
  - Review status: Confirm
- BR-MET-06: PAM shall enforce this business rule: MPA metrics: captured daily with a timestamp: count per status (In Progress, Needs Routing, Overdue, Due in 1 Day, Approved, Rejected, Cancelled), Total Active, and decisions (Decision By, Decision On, Decision); counts must match the Payment Request Alerts report; a failed capture is logged.
  - Used by: FR-ALR-03
- BR-MET-07: PAM shall enforce this business rule: Report date range: Trend charts cover 6 months (Management) or 3 months (reports), starting on the first day of the month N−1 months ago. (Appian: PAM_RULE_getStartDateForReportsData.)

## Business rules: Accounts

- BR-ACC-01: PAM shall enforce this business rule: 30 days without sign-in → warning email (deactivation in 15 days): 45 days → account deactivated and email sent. Feature switched off in Production today.
- BR-ACC-02: PAM shall enforce this business rule: Usernames are lowercase emails: New users are Basic unless made Administrator.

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
- N-08: PAM shall send the system email Account deactivation warning (30 days). From no-reply; BCC <PAM_SUPPORT_MAILBOX>; display "Post-Award Manager".
  - Subject: "Post-Award Manager (PAM) Account Deactivation in 15 Days". Body greets the user by full name. [Confirm] full body text (HTML in process model).
- N-09: PAM shall send the system email Account deactivated (45 days).
  - Subject: "Post-Award Manager (PAM) Account Deactivated". [Confirm] body text.
- N-10: PAM shall send the system email Job failure. Sent to JOB_ALERT_RECEIVERS when a scheduled job fails (process name, time, error).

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
- VAL-11: PAM shall implement this UI rule: Field validation. Where: Payment Review Inbox; Field: Grant Program; Rule: Required; only programs without an active inbox; Message: "A value is required"
- VAL-12: PAM shall implement this UI rule: Field validation. Where: Payment Review Inbox; Field: Email (each row); Rule: Required; pattern ^[A-Z0-9'+&%_-]+(\.?[A-Z0-9'+&%_-]+)*@acf.hhs.gov$ (case-insensitive); Message: "Email must be a valid email address and have an "acf.hhs.gov" domain"
- VAL-13: PAM shall implement this UI rule: Field validation. Where: Send Email; Field: To; Rule: At least one valid address; semicolon-separated; Message: "Separate each email address with a semi-colon (;)" (instruction); invalid → "Email must be a valid email address"
- VAL-14: PAM shall implement this UI rule: Field validation. Where: Send Email; Field: Subject, Body; Rule: Required; Message: "A value is required"
- VAL-15: PAM shall implement this UI rule: Field validation. Where: Add/Edit Recipient Contact; Field: Full Name; Rule: Required; letters, spaces, hyphen, apostrophe, period; Message: "A value is required" / "Enter a valid name" [Confirm]
- VAL-16: PAM shall implement this UI rule: Field validation. Where: Add/Edit Recipient Contact; Field: Organization; Rule: Required (recipient UEI); Message: "A value is required"
- VAL-17: PAM shall implement this UI rule: Field validation. Where: Add/Edit Recipient Contact; Field: Email; Rule: Required; general email pattern ^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$; max 255; read-only on edit; Message: "Email must be a valid email address"
- VAL-18: PAM shall implement this UI rule: Field validation. Where: Add/Edit Recipient Contact; Field: Phone; Rule: Optional; 10 digits, optional extension; shown "(123) 111-2222 EXT. 1234"; Message: "Enter a valid phone number" [Confirm]
- VAL-19: PAM shall implement this UI rule: Field validation. Where: Edit Grantor Assignment; Field: Action per role; Rule: Change / Keep / Remove required for each role; Message: "A value is required"
- VAL-20: PAM shall implement this UI rule: Field validation. Where: Edit Grantor Assignment; Field: Assignee; Rule: Required when Change; Message: "A value is required"
- VAL-21: PAM shall implement this UI rule: Field validation. Where: Edit Grantor Assignment; Field: End Date; Rule: Optional; must be after today; Message: "End date must be in the future" [Confirm]
- VAL-22: PAM shall implement this UI rule: Field validation. Where: Save Filters As; Field: Name; Rule: Required; unique per user and grid; max 100; Message: "A filter with this name already exists" [Confirm]
- VAL-23: PAM shall implement this UI rule: Field validation. Where: History filters; Field: Start / End Date; Rule: End ≥ Start; Message: "End date must be on or after start date" [Confirm]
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
- POP-09: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Send Email, no contacts; Text: "There are no recipient contacts on this grant. Add a recipient contact before sending an email." [Confirm] exact text; Buttons: Close, Add Recipient Contact
- POP-10: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Send Email, Custom template; Text: "You have selected the Custom Email template. Review and fill in the message body before sending." (today's text has a doubled "and")
- POP-11: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Add Contact to grant; Text: "Only contacts created in PAM can be associated to grants through PAM. To associate existing contacts to grants, users should adjust directly in source systems."
- POP-12: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Edit non-PAM contact; Text: "Users are only able to edit the Comment field for Recipient Contacts that are pulled from other sources. To make any additional changes to the Recipient Contact data, refer to the source system."; Buttons: Cancel, Save
- POP-13: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Edit PAM-created contact; Text: "Users are able to edit all fields for Recipient Contacts that were originally created in PAM." Email field: info icon - email is the key; create a new contact to change it; Buttons: Cancel, Save
- POP-14: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Delete saved filter; Title: Delete Filter; Text: "Delete saved filter [name]?" [Confirm]; Buttons: Cancel, Delete
- POP-15: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Load More reaches 500; Text: "Maximum number of rows displayed is 500"
- POP-16: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Edit Grantor Assignment save; Title: Confirmation; Text: Lists changed, removed and kept assignments per grant; Buttons: Back, Save
- POP-17: PAM shall implement this UI rule: Pop-up or confirmation. Trigger: Inbox pencil; Text: Tooltip: "Update this Grant Program Routing"
- MSG-01: PAM shall implement this UI rule: Success or info message. When: Email sent; Text: Confirmation screen: email sent to [addresses] [Confirm]
- MSG-02: PAM shall implement this UI rule: Success or info message. When: Contact created; Text: Confirmation screen with contact name and grants [Confirm]
- MSG-03: PAM shall implement this UI rule: Success or info message. When: Filter saved; Text: Saved filter appears as a chip; no pop-up
- MSG-04: PAM shall implement this UI rule: Success or info message. When: Recipients page; Text: "The metrics below are based on Recipients with active grants."
- MSG-05: PAM shall implement this UI rule: Success or info message. When: Home; Text: "The metrics below are based on the N Grants assigned to you."
- MSG-06: PAM shall implement this UI rule: Success or info message. When: Charts; Text: "Hover over the data visualizations to view tooltips containing labels and their associated values."
- MSG-07: PAM shall implement this UI rule: Success or info message. When: Empty grid; Text: "No items available" [Confirm]
- MSG-08: PAM shall implement this UI rule: Success or info message. When: Recipient without name; Text: "[No Recipient Name] for UEI [UEI]"
- MSG-09: PAM shall implement this UI rule: Success or info message. When: Missing value in emails; Text: "Unavailable" (document number not known)

## Non-functional requirements: Security

- NFR-SEC-01: PAM shall meet this non-functional requirement: Authentication: Users sign in through HHS single sign-on (HHS AMS) with a PIV card. PAM does not store passwords. The build must support SAML 2.0 or OpenID Connect so it can connect to the HHS identity provider. For the prototype, a simple login with test users is acceptable behind a configuration switch.
- NFR-SEC-02: PAM shall meet this non-functional requirement: Authorization: Access is by group (role, portfolio, feature and system groups), checked on the server for every page and action. The full matrix is in 07_Roles_and_Permissions.md. Read-only pages are open to every signed-in user; the payment request queue, Management tab, inbox changes, user metrics and administration are limited to their groups.
- NFR-SEC-03: PAM shall meet this non-functional requirement: Sessions end after 15 minutes of inactivity [Confirm], with a warning before sign-out.
- NFR-SEC-04: PAM shall meet this non-functional requirement: Data in transit and at rest: HTTPS (TLS 1.2 or higher) for all traffic. Database and backups encrypted at rest. FIPS 140-validated encryption modules where the hosting platform offers them.
- NFR-SEC-05: PAM shall meet this non-functional requirement: Secrets: No passwords, API keys or tokens in source code or configuration files in the repository. Use environment variables or a secrets manager. The Upstream OAuth client secret and the mailbox credentials are secrets.
- NFR-SEC-06: PAM shall meet this non-functional requirement: Federal compliance: PAM currently holds an Authority to Operate (ATO, granted August 9, 2024) on the Appian platform. A rebuilt system needs its own ATO. Design to NIST SP 800-53 moderate baseline controls, and host on a FedRAMP-authorized cloud.
  - Open decision D-013 (High, Volume, ATO and environment): Masked 40k dataset and rebuilt-system authorization not supplied; current Appian ATO is not transferable. Raise a question; do not decide.
- NFR-SEC-07: PAM shall meet this non-functional requirement: Personal data: PAM stores names, work emails and phone numbers of ACF staff and recipient contacts. No Social Security numbers or bank details. Payment Request IDs are masked in any document or screenshot shared outside the team.
- NFR-SEC-08: PAM shall meet this non-functional requirement: Input safety: Protect against the OWASP Top 10: parameterized queries, output encoding, CSRF protection on state-changing requests, and sanitized rich-text email bodies.
- NFR-SEC-09: PAM shall meet this non-functional requirement: Non-production email safety: In every non-production environment, all outgoing email goes to a fixed test address list (TR-INT-06). Real recipient or government addresses must never receive email from a test system.

## Non-functional requirements: Audit and history

- NFR-AUD-01: PAM shall meet this non-functional requirement: Every user action that changes data writes a history event with user, time, record, old value and new value: payment request received, routed, updated, decided; email sent; assignment edited; contact added or edited; Payment Review Inbox changed.
- NFR-AUD-02: PAM shall meet this non-functional requirement: Every email sent or received by PAM is stored with its full content and linked to the record it concerns.
- NFR-AUD-03: PAM shall meet this non-functional requirement: Sign-ins, sign-outs and page visits are captured for user metrics:
- NFR-AUD-04: PAM shall meet this non-functional requirement: History and email logs cannot be edited or deleted by users:
- NFR-AUD-05: PAM shall meet this non-functional requirement: Retention: Keep payment request records, decisions, emails and history for at least 6 years [Confirm] against ACF's records schedule.

## Non-functional requirements: Performance and capacity

- NFR-PRF-01: PAM shall meet this non-functional requirement: List pages return the first page within 3 seconds at current volume: Detail pages load within 3 seconds.
- NFR-PRF-02: PAM shall meet this non-functional requirement: Volume: About 42,000 grants today, up to about 65,000; a few hundred thousand rows in the largest tables (PMS line items, applications, history). About 3,100 CFDA rows, 340 grant programs, 14 program offices, 5 portfolios.
- NFR-PRF-03: PAM shall meet this non-functional requirement: Users: A few hundred named users; tens of concurrent users.
- NFR-PRF-04: PAM shall meet this non-functional requirement: Nightly sync: The full nightly refresh from Upstream, including alert recalculation, finishes before 6:00 AM ET.
  - Open decision D-014 (High, Nightly job sequencing): Load runs until about 3 AM; alert job nominally about 2 AM but must follow load. Raise a question; do not decide.
- NFR-PRF-05: PAM shall meet this non-functional requirement: Paging: All grids page on the server and show an exact total count (FR-GRID-03). "Load More" lists stop at 500 rows.
- NFR-PRF-06: PAM shall meet this non-functional requirement: Exporting a filtered grid of up to 65,000 rows to Excel completes within 30 seconds.
  - Open decision D-001 (High, Export cap vs performance): FR says 10,000 (confirm), NFR tests 65,000 rows in 30 seconds. Raise a question; do not decide.

## Non-functional requirements: Availability and recovery

- NFR-AVL-01: PAM shall meet this non-functional requirement: Available during business hours, 7:00 AM to 8:00 PM ET, Monday to Friday, at 99.5% [Confirm]. The 8:00 PM ET payment request deadline means evening availability matters.
- NFR-AVL-02: PAM shall meet this non-functional requirement: Planned maintenance happens outside business hours and is announced:
- NFR-AVL-03: PAM shall meet this non-functional requirement: Backups: Daily database backups; restore tested. Recovery point 24 hours, recovery time 8 hours [Confirm].
- NFR-AVL-04: PAM shall meet this non-functional requirement: Sync failure: If a nightly sync job fails, PAM keeps showing the last good data, records the failure in the sync log, and alerts the support team. A job can be re-run without duplicating data.
- NFR-AVL-05: PAM shall meet this non-functional requirement: Email failure: If an email cannot be sent, the action is not lost: the decision is saved, the failed email is queued for retry, and the failure is logged.

## Non-functional requirements: Usability and accessibility

- NFR-USE-01: PAM shall meet this non-functional requirement: Section 508: Meet Section 508 and WCAG 2.1 AA: keyboard access, visible focus, labels on all inputs, color contrast, and no information carried by color alone (alert badges carry text as well as color).
- NFR-USE-02: PAM shall meet this non-functional requirement: Browsers: Current Microsoft Edge and Google Chrome on Windows. Usable on a laptop screen (1366 × 768) without horizontal scrolling on the main pages.
- NFR-USE-03: PAM shall meet this non-functional requirement: Look and feel: The first build matches the current PAM screens in 2_UI_Screens/: navy header, alert badge colors from GMPA_ALERT_TYPE, tiles and donut charts on report pages. Follow the U.S. Web Design System where a choice is open.
- NFR-USE-04: PAM shall meet this non-functional requirement: Consistency: The same grid, filter, badge and tile components are used on every page (FR-GEN-03 to 06).
- NFR-USE-05: PAM shall meet this non-functional requirement: Dates and money: Dates display as M/D/YYYY; date-times in US Eastern time with "ET". Money as US dollars with thousands separators and cents (for example $44,000.00).
- NFR-USE-06: PAM shall meet this non-functional requirement: Wording: Use "report" and "report views", not "dashboard", in user-facing text.

## Non-functional requirements: Maintainability and operations

- NFR-MNT-01: PAM shall meet this non-functional requirement: Environments: Development, Test and Production, with configuration (not code) deciding environment behavior.
- NFR-MNT-02: PAM shall meet this non-functional requirement: Configuration over code: Alert colors and order, email templates, request reasons, Payment Review Inboxes and reference lists are data in tables, not hard-coded.
- NFR-MNT-03: PAM shall meet this non-functional requirement: Logging and monitoring: Structured application logs; health check endpoint; alerts to the support team on sync failure, email failure and repeated errors.
- NFR-MNT-04: PAM shall meet this non-functional requirement: Automated tests: Unit tests for every business rule in 03_Business_Rules.md (especially alert thresholds and the payment request due-date rule, using the examples given), and end-to-end tests for the payment approval workflow.
  - Open decision D-006 (High, Duplicate NFR identifiers): Each ID appears twice for different topics. Raise a question; do not decide.
- NFR-MNT-05: PAM shall meet this non-functional requirement: Deployment: Automated build and deployment pipeline with a rollback path. Database changes are scripted and versioned (for example Flyway or Liquibase).
  - Open decision D-006 (High, Duplicate NFR identifiers): Each ID appears twice for different topics. Raise a question; do not decide.
- NFR-MNT-06: PAM shall meet this non-functional requirement: No vendor lock-in: Open-source frameworks and libraries only; no per-user licensing.
- NFR-MNT-04.2: PAM shall meet this non-functional requirement: Feature switches: Contact edit, assignment edit, Upstream writeback, inactivity emails, MPA processing and test modes are runtime settings (10_Pick_Lists_and_Settings.md), changeable by an administrator without a deployment, and every change is audited.
  - Target note: Duplicate source ID; suffix is a package trace key only.
  - Source ID NFR-MNT-04 is used twice in the source (decision D-006); RTM trace key NFR-MNT-04#2
  - Open decision D-006 (High, Duplicate NFR identifiers): Each ID appears twice for different topics. Raise a question; do not decide.
- NFR-MNT-05.2: PAM shall meet this non-functional requirement: Startup safety check: Outside Production the application refuses to start if MPA or email test mode is off.
  - Target note: Duplicate source ID; suffix is a package trace key only.
  - Source ID NFR-MNT-05 is used twice in the source (decision D-006); RTM trace key NFR-MNT-05#2
  - Open decision D-006 (High, Duplicate NFR identifiers): Each ID appears twice for different topics. Raise a question; do not decide.
- NFR-USE-07: PAM shall meet this non-functional requirement: Auto-refresh: The payment request queue refreshes its counts and rows about every 30 seconds after activity without losing filters or scroll position.

## Technical requirements: Architecture

- TR-ARC-01: PAM shall meet this technical requirement: Layers: Browser (web UI) │ HTTPS, JSON Spring Boot application ├─ REST controllers (one per area: grants, recipients, contacts, reports, payment requests, admin) ├─ Services (business rules: alerts, routing, due dates, decisions, email) ├─ Repositories (Spring Data JPA over the existing MySQL tables) ├─ Scheduled jobs (nightly sync, alert refresh, metrics, reminders, mailbox polling) └─ Integration clients (Upstream API, mailbox, outgoing email, SSO) MySQL 8 (schema: pam, 192 tables, unchanged structure)
  - Open decision D-010 (Medium, Schema count and procedure compatibility): Architecture diagram says 192 tables; data section says 194. SQL originated in MariaDB and procedures need review. Raise a question; do not decide.
- TR-ARC-02: PAM shall meet this technical requirement: Keep the database structure: Use 3_Database/pam_mysql_schema.sql as is, plus the small 3_Database/pam_mysql_schema_addendum.sql (TR-DAT-07). Do not rename tables or columns. Map JPA entities to the existing names. New tables may be added only where a requirement needs one.
- TR-ARC-03: PAM shall meet this technical requirement: Read-mostly design: Most screens are read-only queries over tables filled by the nightly sync. Use read-only transactions and paged queries for grids.
- TR-ARC-04: PAM shall meet this technical requirement: Front end: A single-page web app (React suggested) calling the REST API. Shared components: data grid (search, filters, paging, sort, export), alert badge, metric tile with trend, donut chart, trend line chart, tabbed queue, side panel, confirmation pop-up.
  - Target note: Angular SPA; source React suggestion superseded by requested target.
  - Open decision D-008 (High, Angular vs source UI suggestion): Source suggests React; target is Angular. Raise a question; do not decide.
- TR-ARC-05: PAM shall meet this technical requirement: Suggested Spring modules: Spring Web, Spring Data JPA (Hibernate), Spring Security (SAML 2.0 or OIDC), Spring Scheduler (or Quartz) for jobs, Spring Mail (or Microsoft Graph client) for email, Flyway for schema versioning, Apache POI for Excel export, JUnit 5 for tests.

## Technical requirements: Data

- TR-DAT-01: PAM shall meet this technical requirement: Schema: pam_mysql_schema.sql creates database pam with 194 tables (107 foreign keys, 18 unique keys), 2 views and 15 stored procedures. The stored procedures support the old sync; the rebuild should do that work in Java services and may leave the procedures unused.
  - Open decision D-010 (Medium, Schema count and procedure compatibility): Architecture diagram says 192 tables; data section says 194. SQL originated in MariaDB and procedures need review. Raise a question; do not decide.
- TR-DAT-02: PAM shall meet this technical requirement: Tables in scope: About 70 tables are used by the in-scope features; they are listed by area in Data_Dictionary.md. The remaining tables are an older data model (GMPA_…), notes tables (next round) and sandbox tables; leave them in place and unused.
- TR-DAT-03: PAM shall meet this technical requirement: Key relationships:
  - From: Grant (UPV2_GRANT); To: PMS summary (UPV2_PMS_GRANT_SUMMARY); Join: GRANT_PK (one grant, many document numbers)
  - From: PMS summary; To: PMS line items (UPV2_PMS_GRANT_FCO_LINE); Join: GRANT_DOCNUMBER
  - From: Grant; To: SF-425 reports (UPV2_PMS_AGENCY_STATUS_FFR); Join: GRANT_PK
  - From: Grant; To: Applications (UPV2_APPLICATION); Join: GRANT_PK
  - From: Grant; To: Recipient registration (UPV2_RECIPIENT_REGISTRATION); Join: UPV2_GRANT_UEI.UEI
  - From: Grant; To: Assignments (UPV2_SBR_GRANTASSIGNMENT); Join: GRANT_PK
  - From: Assignment; To: Contact (UPV2_SBR_GRANTCONTACT); Join: CONTACT_PK
  - From: Grant; To: Grant program / office / portfolio; Join: Name fields on UPV2_GRANT and link tables UPV2_GRANT_GRANT_PROGRAM, UPV2_GRANT_ACF_PROGRAM_OFFICE, UPV2_GRANT_OGM_PORTFOLIO
  - From: Grant program; To: Payment Review Inbox; Join: UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW / GMPA_GRANT_PROGRAM_PAYMENT_REVIEW
  - From: Payment request (PAM_WF_PAYMENT_REQUEST); To: Grant; Join: GRANT_PK, GRANT_DOCNUMBER
  - From: Payment request; To: History, emails; Join: PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY, PAM_EMAIL_RECEIVED, PAM_EMAIL_SENT
  - From: Alert (GMPA_ALERT); To: Alert type (GMPA_ALERT_TYPE); Join: ALERT_TYPE_ID
- TR-DAT-04: PAM shall meet this technical requirement: Calculated columns: Columns named CALC_… hold values worked out during the sync (for example CALC_PMS_STATUS_READABLE, CALC_TOTAL_REMAINING, CALC_IS_CURRENT_DOC_NUM, CALC_ALERT_…). The rebuild fills them in the sync or alert job using the rules in 03_Business_Rules.md.
- TR-DAT-05: PAM shall meet this technical requirement: Seed data: pam_mysql_seed_data.sql loads reference tables (real values, emails masked) and made-up demo records: 40 recipients, 120 grants with PMS summaries and line items, SF-425s, applications, assignments, contacts, 60 payment requests and sample alerts. Also seeds test users (one per role and feature group), groups and settings with test mode on. Load order: schema, addendum, then seed.
- TR-DAT-06: PAM shall meet this technical requirement: Time zone: Store timestamps in UTC. Apply business rules and display in US Eastern time.
- TR-DAT-07: PAM shall meet this technical requirement: Data model and additions: Use the existing UPV2_* tables as the data model. In Appian, some screens read grant, recipient, PMS, SF-425, application and reference data from records Appian syncs straight from Upstream; the existing tables hold the same fields, mostly under the same names (mapping: 3_Database/Column_Mapping_and_Additions.md). pam_mysql_schema_addendum.sql adds only UPV2_GRANT.FUNDING_OPPORTUNITY_NUMBER, UPV2_PMS_GRANT_SUMMARY.GRANT_DELIMITED_COUNT, and six tables for things Appian keeps internally: users, groups, user-group links, saved filters, grid column choices and settings. Calculated values (days since project start, first/last budget period, new grant, assignment status) are computed in views or services per 03_Business_Rules.md.
- TR-DAT-08: PAM shall meet this technical requirement: Alerts storage: Store active alerts in GMPA_ALERT (one row per alert, ALERT_TYPE_ID → GMPA_ALERT_TYPE). Appian also writes per-record alert tags to the UPV2_SBR_*_Z tables and CALC_ALERT_* columns; the rebuild may fill those too but screens can read GMPA_ALERT alone.
- TR-DAT-09: PAM shall meet this technical requirement: Live data later: For the POC all data is masked or made up. For a production build, the nightly job must load these tables from Upstream (TR-JOB-01), since the older Appian database sync that filled them may no longer run.

## Technical requirements: Scheduled jobs

- TR-JOB-01: PAM shall meet this technical requirement: Nightly data sync from Upstream: A chain of jobs pulls each object from the Upstream API and replaces the matching PAM table. Upstream sends a full refresh, so each job loads into a staging area, validates, then swaps, so a failed run never leaves a half-loaded table.
  - Order: 1; Time (ET): 11:00 PM; Upstream object (API name): (PAM reference: states, regions, Payment Review Inboxes); PAM table: UPV2_ADMIN_REF_STATE, UPV2_ADMIN_REF_REGION, UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW
  - Order: 2; Time (ET): 12:00 AM; Upstream object (API name): AdminAcfProgram; PAM table: UPV2_ADMIN_ACF_PROGRAM_OFFICE (+ CFDA and portfolio links)
  - Order: 2; Time (ET): 12:00 AM; Upstream object (API name): AdminGrantProgram; PAM table: UPV2_ADMIN_GRANT_PROGRAM (+ CFDA links)
  - Order: 2; Time (ET): 12:00 AM; Upstream object (API name): AdminOgmPortfolio; PAM table: UPV2_ADMIN_OGM_PORTFOLIO
  - Order: 2; Time (ET): 12:00 AM; Upstream object (API name): AuditCatalogueOfFederalDomesticAssistanceCfda; PAM table: UPV2_ADMIN_CFDA
  - Order: 2; Time (ET): 12:00 AM; Upstream object (API name): Grant; PAM table: UPV2_GRANT, UPV2_GRANT_UEI, program/office/portfolio links
  - Order: 3; Time (ET): 12:30 AM; Upstream object (API name): PmsGrantSummaryReport; PAM table: UPV2_PMS_GRANT_SUMMARY (+ CAN and subaccount links)
  - Order: 3; Time (ET): 12:30 AM; Upstream object (API name): PmsGrantFcoLine; PAM table: UPV2_PMS_GRANT_FCO_LINE
  - Order: 3; Time (ET): 12:30 AM; Upstream object (API name): PmsAgencyStatusReport; PAM table: UPV2_PMS_AGENCY_STATUS_FFR
  - Order: 3; Time (ET): 12:30 AM; Upstream object (API name): RecipientOrganization, RecipientDetail, grants entity registration; PAM table: UPV2_RECIPIENT_ORGANIZATION, UPV2_RECIPIENT_DETAIL, UPV2_RECIPIENT_REGISTRATION
  - Order: 4; Time (ET): 12:45 AM; Upstream object (API name): GrantAssignment, then GrantContact; PAM table: UPV2_SBR_GRANTASSIGNMENT, UPV2_SBR_GRANTCONTACT (+ UEI and other-name links)
  - Order: 5; Time (ET): 1:00 AM; Upstream object (API name): Application (and funding memo, award action); PAM table: UPV2_APPLICATION (+ review and workflow history)
  - Order: 6; Time (ET): 2:00 AM; Upstream object (API name): (PAM) Refresh alerts and events; PAM table: GMPA_ALERT, UPV2_SBR_…_Z tag tables, UPV2_LOG_AUDIT
  - Order: 7; Time (ET): 3:00 AM; Upstream object (API name): (PAM) Write alert and event history; PAM table: …_Z_EVENT_HISTORY tables, PAM_EVENT_HISTORY
  - Each job writes a row to UPV2_LOG_DATASYNC with start time, end time, status and record counts. Assignments edited in PAM (IS_MANUALLY_DEFINED = 1) must survive the nightly refresh.
  - Open decision D-014 (High, Nightly job sequencing): Load runs until about 3 AM; alert job nominally about 2 AM but must follow load. Raise a question; do not decide.
- TR-JOB-02: PAM shall meet this technical requirement: Alert refresh: After the sync, recalculate every alert (BR-ALR-…), update active alerts, and record raised and cleared events.
  - Open decision D-014 (High, Nightly job sequencing): Load runs until about 3 AM; alert job nominally about 2 AM but must follow load. Raise a question; do not decide.
- TR-JOB-03: PAM shall meet this technical requirement: Metrics snapshots: About 6:15 AM ET: store daily counts per alert metric (GMPA_METRIC). 5:30 to 6:00 AM ET: capture logins, site and record usage, and user management events into NEXUS_USER_LOGIN, NEXUS_USER_ACTIVITY, NEXUS_USER_MANAGEMENT; refresh NEXUS_USER_LICENSE at midnight.
- TR-JOB-04: PAM shall meet this technical requirement: Account reminders: 5:00 AM ET (45-day) and 5:15 AM ET (30-day): inactivity emails (FR-MET-02); switch off in Production.
- TR-JOB-05: PAM shall meet this technical requirement: Payment request notifications: Daily at 8:00 AM ET: Pending Action and Overdue emails (FR-MPA-14, BR-MPA-50, PF-04).
- TR-JOB-06: PAM shall meet this technical requirement: Mailbox polling: Every few minutes: read new PMS payment request emails (TR-INT-03).
- TR-JOB-07: PAM shall meet this technical requirement: Job control: Every job can be turned on or off and re-run by an admin, is safe to run twice, and never overlaps itself.

## Technical requirements: Integrations

- TR-INT-01: PAM shall meet this technical requirement: Single sign-on: HHS AMS SSO with PIV. Spring Security with SAML 2.0 or OIDC. Map the signed-in identity (email) to a PAM user and its groups.
- TR-INT-02: PAM shall meet this technical requirement: Upstream (Palantir Foundry) read API: REST (OpenAPI) with OAuth 2.0 client credentials. Results are paged with a next-page token; the client must follow the token until all pages are read. Base URL, client ID and secret are configuration. For the prototype, the sync can read the same objects from files or from the seed data instead of the live API.
- TR-INT-03: PAM shall meet this technical requirement: Inbound PMS email: PMS sends payment request emails to a PAM shared mailbox. PAM reads new messages (Microsoft Graph or IMAP), parses each into a payment request (FR-MPA-01), stores the original message, and marks it processed. PAM also accepts decision replies by email from reviewers ("decision via email"), recording the decision source as email. Parsing rules, patterns and lookups are in BR-MPA-60 to 66 (from PAM_RULE_parseDataFromEmailBody). Example PMS text: "[Recipient] has requested $27,565.36 from subaccount 02XX01234503 document number 02XX01234503. The funds have expired and approval to pay is required. Approval must be received within three (3) business days or the payment request will be rejected." Decision replies go to a separate decision mailbox and are parsed per BR-MPA-33.
- TR-INT-04: PAM shall meet this technical requirement: Outbound email: SMTP or Microsoft Graph, sent from the PAM mailbox. Used for: payment request decisions to PMS, reminders to owners, emails to recipients from Send Email, and account reminders. Every message is logged before it is sent and retried on failure.
- TR-INT-05: PAM shall meet this technical requirement: Upstream writeback (switch off): PAM can send contact and assignment changes to Upstream (objects WritebackGrantContact and WritebackGrantAssignment), with errors logged to UPV2_ADMIN_WRITEBACK_ERROR_LOG. In this build, save changes to the PAM database only, and keep the Upstream call behind a configuration switch that is off.
  - Open decision D-011 (High, Disabled production functions): Contact/assignment edits and account inactivity are off in production; Upstream writeback stays off. Raise a question; do not decide.
- TR-INT-06: PAM shall meet this technical requirement: Email test mode: Settings pam.mpa.testMode / pam.mpa.testRecipients for MPA email and pam.email.testMode for user-sent email (10). When test mode is on, every outgoing email is sent only to the test recipients, with the intended recipients listed at the top of the body. Default on; production turns it off. (Appian: PAM_BOOL_IS_MPA_TEST_MODE_EMAILING, PAM_TEXT_MPA_TEST_EMAILS)
- TR-INT-07: PAM shall meet this technical requirement: External links: Quick links and the USASpending link per grant (UPV2_GRANT.USASPENDING_URL) open in a new tab.

## User acceptance checks

- UAT-01: PAM shall pass the user acceptance check Every FR acceptance criterion. Pass condition: Passes, with evidence (screenshot or log).
- UAT-02: PAM shall pass the user acceptance check Side-by-side with Appian. Pass condition: For 50 sample grants, every field on Grant Detail matches Appian Test.
- UAT-03: PAM shall pass the user acceptance check Alert counts. Pass condition: Each alert tile count is within 0.5% of Appian Test on the same day's data; any difference explained.
- UAT-04: PAM shall pass the user acceptance check MPA end-to-end. Pass condition: The 7 regression scenarios pass: insufficient info → routed by document number → approved in app; by subaccount + payee → rejected in app; complete info → rejected by email; approved by email after edit; cancelled by email; note-less cancel in app; second decision gets "already submitted".
- UAT-05: PAM shall pass the user acceptance check Due time. Pass condition: 20 test cases across weekdays, weekends, 8 PM boundary and DST changes match BR-MPA-01/02.
- UAT-06: PAM shall pass the user acceptance check Daily notifications. Pass condition: Pending (Friday → "Monday") and Overdue emails list the right requests and recipients.
- UAT-07: PAM shall pass the user acceptance check Return of Funds. Pass condition: Both options, pop-up, banner and PMS email wording exact.
- UAT-08: PAM shall pass the user acceptance check Permissions. Pass condition: Each row of 07 tested with a user in and out of the group.
- UAT-09: PAM shall pass the user acceptance check Saved filters and export. Pass condition: Save, default, star, delete, apply; export matches the grid.
- UAT-10: PAM shall pass the user acceptance check Test mode. Pass condition: No email leaves to a non-test address in Test.
- UAT-11: PAM shall pass the user acceptance check Performance. Pass condition: NFR targets in 04 met with the 40,000-record set.
  - Open decision D-013 (High, Volume, ATO and environment): Masked 40k dataset and rebuilt-system authorization not supplied; current Appian ATO is not transferable. Raise a question; do not decide.
- UAT-12: PAM shall pass the user acceptance check Accessibility. Pass condition: WCAG 2.1 AA / Section 508 checks pass on every page.
- UAT-13: PAM shall pass the user acceptance check Nightly load. Pass condition: Full load completes inside the window; a failed object leaves the previous data in place.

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
