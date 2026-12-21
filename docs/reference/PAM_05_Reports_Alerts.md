# PAM - Reports and alerts - requirements (Baseline v2, December 6, 2026)

## Background

PAM (Post-Award Manager) supports the Administration for Children and Families (ACF) Office of Grants Management (OGM). It consolidates grant data from GrantSolutions, PMS and SAM.gov, raises alerts, and lets staff decide payment requests, email recipients and update grant assignments. This pack is part of the requirements for rebuilding PAM without Appian, preserving its functional behavior, role permissions, data semantics and key interfaces. Target: Angular single-page UI, Java 21 / Spring Boot 3 services, MySQL 8, keeping the existing schema plus the documented additions.

In scope: Home, Grants, Grant Detail, Recipients, Contacts, reports, payment approvals (MPA), email, assignment and contact changes behind production-off switches, shared grids, alerts, metrics, Management, administration and the nightly data refresh.

Test boundary: synthetic or masked data only; test-mode email and stubs for SSO, Upstream and PMS; no live PMS decisions or agency writes. Items marked [Confirm], known defects and open decisions (D-0NN) stay visible for review; they are not approved answers.

Source: PAM source package, Baseline v2, December 6, 2026 (user_story folder). Requirement IDs are the source IDs. IDs assigned in this document: PERM-nn (rows of the 07 role and permission matrix) and TPL-nn (08 email template bodies). NFR-MNT-04.2 and NFR-MNT-05.2 stand for the RTM trace keys NFR-MNT-04#2 and NFR-MNT-05#2. Not supplied to nStory: 13_User_Stories.md (withheld fallback backlog).

Packs: PAM_01_Payment_Approvals.md (Manage Payment Approvals (MPA), 98 requirements); PAM_02_Shared_UI.md (Shared behavior, grids, saved filters and export, 41 requirements); PAM_03_Home_Grants_Recipients.md (Home, Grants, Grant Detail and Recipients, 46 requirements); PAM_04_Contacts_Assignments_Email.md (Contacts, assignments, email and history, 51 requirements); PAM_05_Reports_Alerts.md (Reports and alerts, 44 requirements); PAM_06_Management_Admin_Jobs.md (Management, metrics, administration and scheduled processing, 42 requirements); PAM_07_NonFunctional_Technical.md (Non-functional, technical and acceptance requirements, 81 requirements); PAM_00_All.md (all 403).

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

## Process flows

- PF-09: PAM shall support the process flow 'Nightly load and alert refresh'. Run the nightly chain: 11 PM reference data; midnight grants and links; 12:30 AM PMS documents and lines; 12:45 AM assignments then contacts; 1 AM applications, recipients and registration; 2 AM alert refresh; 3 AM history; 5:30-6:15 AM usage and alert metrics; 8 AM MPA notifications. Log each job, stage and validate loads, retain prior data on failure, and record raised/cleared alert events. Confirm dependency and timing details before implementation. Source notes: Each step writes a row to UPV2_LOG_DATASYNC (success, counts, start, end). Upstream sends a full refresh; load to staging, validate, then replace, so a failed load never leaves a half-loaded table.
  - Linked requirements: FR-ALR-01

## Business rules: Alerts

- BR-ALR-00: PAM shall enforce this business rule: Alert catalogue: Alert types and IDs (GMPA_ALERT_TYPE, GMPA_INT_ALERT_TYPE_ID_*): No GMO 1, No GMS 2, SF-425 Delinquent 3, SF-425 Delinquent 14+ Days 4, SF-425 Review 5, SF-425 Review 14+ Days 6, UEI Exp 60 Days 7, UEI Exp 30 Days 8, UEI Expired 9, PAA Active 45+ Days 10, PAA Active 1+ Year 11, PAA Past End Date 12, PAA Open 13, NCC 90 Days Until Close 14, NCC 30 Days Until Close 15, NCC Past End Date 16, NCC Open 17, No Draw 120 Days 18, No Draw 90 Days 19, No Draw 180+ Days 20, Full Draw 120 Days 21, No PO 22, No PAO 23, Carryover Available 24, Closeout Ready 25, Closeout Period 26, Closeout Past Due 27, UEI Exp 120 Days 28. Calculated by PAM in addition: New Recipient, UEI Registration Missing, PmtReq Needs Routing, PmtReq Overdue, PmtReq Due Soon, PmtReq Pending. Current display labels (after GC-2621): "Full Drawdown in 120 Days", "No Drawdown in 90 / 120 / 180 Days", "SF-425 Delinquent", "SF-425 Delinquent 14+ Days", "SF-425 Review", "SF-425 Review 14+ Days", "UEI Registration Missing", "UEI Expired", "UEI Expiring in 120 / 60 / 30 Days" (grid tags: "UEI Exp 120 Days" etc.).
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

## Business rules: Metrics

- BR-MET-03: PAM shall enforce this business rule: Level: Drawdown and SF-425 counts exist at document-number and grant level; each tile says which.
  - Used by: FR-RPT-04
- BR-MET-06: PAM shall enforce this business rule: MPA metrics: captured daily with a timestamp: count per status (In Progress, Needs Routing, Overdue, Due in 1 Day, Approved, Rejected, Cancelled), Total Active, and decisions (Decision By, Decision On, Decision); counts must match the Payment Request Alerts report; a failed capture is logged.
  - Used by: FR-ALR-03
- BR-MET-07: PAM shall enforce this business rule: Report date range: Trend charts cover 6 months (Management) or 3 months (reports), starting on the first day of the month N−1 months ago. (Appian: PAM_RULE_getStartDateForReportsData.)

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
