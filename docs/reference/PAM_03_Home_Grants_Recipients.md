# PAM - Home, Grants, Grant Detail and Recipients - requirements (Baseline v2, December 6, 2026)

## Background

PAM (Post-Award Manager) supports the Administration for Children and Families (ACF) Office of Grants Management (OGM). It consolidates grant data from GrantSolutions, PMS and SAM.gov, raises alerts, and lets staff decide payment requests, email recipients and update grant assignments. This pack is part of the requirements for rebuilding PAM without Appian, preserving its functional behavior, role permissions, data semantics and key interfaces. Target: Angular single-page UI, Java 21 / Spring Boot 3 services, MySQL 8, keeping the existing schema plus the documented additions.

In scope: Home, Grants, Grant Detail, Recipients, Contacts, reports, payment approvals (MPA), email, assignment and contact changes behind production-off switches, shared grids, alerts, metrics, Management, administration and the nightly data refresh.

Test boundary: synthetic or masked data only; test-mode email and stubs for SSO, Upstream and PMS; no live PMS decisions or agency writes. Items marked [Confirm], known defects and open decisions (D-0NN) stay visible for review; they are not approved answers.

Source: PAM source package, Baseline v2, December 6, 2026 (user_story folder). Requirement IDs are the source IDs. IDs assigned in this document: PERM-nn (rows of the 07 role and permission matrix) and TPL-nn (08 email template bodies). NFR-MNT-04.2 and NFR-MNT-05.2 stand for the RTM trace keys NFR-MNT-04#2 and NFR-MNT-05#2. Not supplied to nStory: 13_User_Stories.md (withheld fallback backlog).

Packs: PAM_01_Payment_Approvals.md (Manage Payment Approvals (MPA), 98 requirements); PAM_02_Shared_UI.md (Shared behavior, grids, saved filters and export, 41 requirements); PAM_03_Home_Grants_Recipients.md (Home, Grants, Grant Detail and Recipients, 46 requirements); PAM_04_Contacts_Assignments_Email.md (Contacts, assignments, email and history, 51 requirements); PAM_05_Reports_Alerts.md (Reports and alerts, 44 requirements); PAM_06_Management_Admin_Jobs.md (Management, metrics, administration and scheduled processing, 42 requirements); PAM_07_NonFunctional_Technical.md (Non-functional, technical and acceptance requirements, 81 requirements); PAM_00_All.md (all 403).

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

## Business rules: General

- BR-GEN-01: PAM shall enforce this business rule: Readable PMS status: O → OPEN, P → PENDING, R → REOPENED, C → CLOSED; anything else → UNKNOWN on screens that show a status filter, blank elsewhere. (Appian: UPV2_CALC_PMS_STATUS_READABLE.) Screen labels use title case: Open, Pending, Reopened, Closed, Unknown, "Reopened/Pending", "No Open PMS Data", "No Open PMS Data, Expired Project Period" (labels exist in GMPA_TEXT_LABEL_AWARD_STATUS_*).
  - Used by: FR-GRT-03
- BR-GEN-02: PAM shall enforce this business rule: Active grant: A grant is active unless its PMS status is CLOSED.
- BR-GEN-03: PAM shall enforce this business rule: Remaining amount: For a document number: Remaining = Authorized − Disbursed − Expired when Authorized > 0, never below 0; otherwise 0. (Appian: UPV2_CALC_PMS_REMAINING_AMOUNT.)
- BR-GEN-04: PAM shall enforce this business rule: Current document number: The grant's current document number is the one flagged current (latest budget year; IS_CURRENT_DOCNUMBER). Drawdown alerts use only the current document number.
- BR-GEN-05: PAM shall enforce this business rule: Discretionary: A grant is discretionary when its grant program category is DISCRETIONARY.
- BR-GEN-06: PAM shall enforce this business rule: Data start: PAM holds ACF grants whose project period starts on or after October 1, 2019.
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

## Business rules: Visibility and actions

- BR-MPA-20: PAM shall enforce this business rule: My Assigned Payment Requests = undecided requests whose owner list contains the user's email: Everyone in the payment approval feature group sees the full queue.
  - Used by: FR-HOME-02

## Business rules: Decisions

- BR-MPA-31: PAM shall enforce this business rule: When one document number links to more than one grant, show each grant's PMS status on its own line,: in grant order (Financial Summary and Confirm Update Routing; the pop-up also shows the recipient).
  - Used by: FR-GDP-06

## Business rules: Metrics

- BR-MET-04: PAM shall enforce this business rule: Grant Progress (Last 30 Days): for the user's grants: PAAs Completed (PAA status became COMPLETE), NCCs Completed, SF-425s Completed (SF-425 approved), UEIs Renewed (registration expiration date moved later) - each counted from history events in the last 30 days. [Confirm] against the Test environment.
  - Used by: FR-HOME-03
  - Review status: Confirm
- BR-MET-05: PAM shall enforce this business rule: "% over 30 days": on Home alert cards: share of the card's alerted grants whose alert has been active more than 30 days. [Confirm] against the Test environment.
  - Used by: FR-HOME-04
  - Review status: Confirm

## Validations, banners, pop-ups and messages

- VAL-23: PAM shall implement this UI rule: Field validation. Where: History filters; Field: Start / End Date; Rule: End ≥ Start; Message: "End date must be on or after start date" [Confirm]
- MSG-04: PAM shall implement this UI rule: Success or info message. When: Recipients page; Text: "The metrics below are based on Recipients with active grants."
- MSG-05: PAM shall implement this UI rule: Success or info message. When: Home; Text: "The metrics below are based on the N Grants assigned to you."
- MSG-08: PAM shall implement this UI rule: Success or info message. When: Recipient without name; Text: "[No Recipient Name] for UEI [UEI]"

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
