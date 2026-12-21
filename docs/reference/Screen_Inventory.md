# PAM Screen Inventory

Screenshots of the current PAM test environment are in `screenshots/`. Data rows are greyed out so no names, emails or grant details are visible; page structure, filters, column headers and tiles are visible. The first build should match these layouts.

## Screenshots provided

| File | Screen | Requirements |
|---|---|---|
| 01_Home_Dashboard.png | Home page | FR-HOME-01 to 06 |
| 02_Home_Nav_Menu.png | Home menu (Home, Payment Requests) | FR-GEN-02 |
| 03_Payment_Requests_Queue_Active.png | Payment Requests queue, Active tab | FR-MPA-03 |
| 04_Payment_Requests_Queue_Needs_Routing.png | Queue, Needs Routing tab | FR-MPA-03 |
| 05_Payment_Requests_Queue_Overdue.png | Queue, Overdue tab | FR-MPA-03 |
| 06_Payment_Requests_Queue_Archive.png | Queue, Archive tab | FR-MPA-03 |
| 07_Grants.png | Grants list | FR-GRT-01 to 04 |
| 08_Recipients_Active.png, 09_Recipients_All.png | Recipients list | FR-REC-01, 02 |
| 10_Contacts_By_Grant.png, 11_…_Assignments_Panel.png | Contacts by grant, with side panel | FR-CON-01 |
| 12_Contacts_By_Recipient.png, 13_…_Assignments_Panel.png | Contacts by recipient, with side panel | FR-CON-02 |
| 14_Contacts_By_Contact.png | Contacts by contact | FR-CON-03 |
| 15_Reports_Carryover.png | Carryover report | FR-RPT-02 |
| 16_Reports_Closeout.png | Closeout report | FR-RPT-03 |
| 17_Reports_Drawdown.png | Drawdown report | FR-RPT-04 |
| 18_Reports_NCC.png | Continuations (NCC) report | FR-RPT-06 |
| 20_Reports_Payment_Requests.png | Payment Requests report | FR-RPT-08 |
| 21_Reports_Recipient_Alerts_UEI.png | UEI alerts report | FR-RPT-09 |
| 22_Reports_Recipient_Alerts_New_Recipient.png | New Recipient report | FR-RPT-10 |
| 23_Reports_SF-425s.png | SF-425 report | FR-RPT-07 |

(Screenshot 19, the Notes report, is left out because Notes is out of scope for this round.)

## Screens without a screenshot

Build these from the written requirements. Screenshots can be added later.

| Screen | Requirements | Closest layout to follow |
|---|---|---|
| Grant Detail (Grant Information, Contacts, History tabs) | FR-GDP-01 to 11 | Summary cards at the top, then stacked tables |
| Recipient Detail | FR-REC-03 | Same pattern as Grant Detail |
| Contact Detail | FR-CON-04 | Summary card plus Related Grants table |
| Payment Request Detail | FR-MPA-04 to 12 | Banner, action buttons, summary, Financial Summary table, original email |
| Approve / Reject / Cancel / Return of Funds / Update Routing / Update Request pop-ups | FR-MPA-06 to 11 | Small confirmation pop-ups |
| Assignments report | FR-RPT-01 | Same as Closeout report |
| Amendments (PAA) report | FR-RPT-05 | Same as NCC report |
| Send Email | FR-EML-01 | Pop-up with template pick list, To/CC, subject, rich-text body |
| Add / Edit Recipient Contact | FR-CON-05, 06 | Form pop-up |
| Edit Grantor Assignment (3 steps) | FR-ASG-01 | Wizard pop-up |
| User Metrics, Payment Review Inboxes, Sync monitor (admin) | FR-MET-01, FR-ADM-02, 04 | Simple grids and charts |

## Page-by-page structure

Global navigation: HOME · GRANTS · RECIPIENTS · CONTACTS · REPORTS.
Common filter bar (most list pages): Keyword search, Portfolio, Region, Grant Program, Program Office, Recipient, GMM/MGM, GMS, GMO, PO, PAO, Alert. Alert filters are multi-select and drive the tiles.

# PART A — Core Application Pages

## A1. Home — Dashboard
- **Nav:** Home
- **Purpose:** Personalized landing scoped to the signed-in user's assigned grants ("metrics below are based on the N Grants assigned to you").
- **Sections:** My Assigned Payment Requests (Request ID, Alerts, FAIN, Recipient, Received Date, Due Date); My Assigned Grants list (FAIN, Alerts, Recipient, Grant Program, Program Office, GMM/MGM, Budget Period End Date, Project Period End Date) with its own filter bar; Quick Links (GrantSolutions, PMS, Grants.gov, SAM.gov, USASpending.gov — external); right-rail alert cards: Drawdowns, Amendments (PAA), and more (each card lists its alert sub-counts).
- **Note:** PAA (Amendments) card alerts: PAA Active 45+ Days, PAA Active 1+ Year, NCC 90 Days Until Close, NCC 30 Days Until Close.

## A2. Home — Nav Menu
- **Nav:** Home (dropdown)
- **Purpose:** Home menu exposes two items: Home and Payment Requests (the MPA queue lives under Home, not Reports).

## A3–A6. Payment Requests Queue (MPA working queue)
- **Nav:** Home → Payment Requests
- **Purpose:** The operational MPA queue (distinct from the read-only Reports → Payment Requests). Tabbed with live counts.
- **Tabs:** Active (N) | Needs Routing (N) | Overdue (N) | Archive (N).
- **Filters:** Keyword, Portfolio, Region, Grant Program, Program Office, Recipient, GMM/MGM, GMS, GMO, Alert. Archive adds Decision, Decision By, Decision On filters.
- **Columns (Active/Needs Routing/Overdue):** Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s).
- **Columns (Archive):** Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s), Decision, Decision By, Decision On.
- **Observed:** Needs Routing rows have no FAIN/Recipient/Owner (unmatched). Owner(s) = routing inbox + reviewer emails. Decision values: Approved, Rejected, Return of Funds. A single Request ID can carry multiple FAINs (e.g., two document numbers). Due dates on archived RoF rows show 8:00 PM (the R20 3rd-business-day cutoff).

## A7. Grants
- **Nav:** Grants
- **Purpose:** All active grants, agency-wide, with portfolio metrics.
- **Tiles:** Total Active Grants; Grants with Assignment Alerts; Grants with Drawdown Alerts; Grants with SF-425 Alerts; Grants with UEI Alerts (each with 30-day trend).
- **Chart:** Grant Obligation Period Breakdown — stacked bar with counts: In first 120 days / In between first and last 120 days / In last 120 days / Outside of obligation period end date.
- **List filters:** common filter bar + Status, Project End Date, Alert.
- **Columns:** FAIN, Alerts, Recipient, Grant Program, Program Office, Project Period, Status, GMS, GMO, PO, PAO.
- **Observed:** Status = OPEN; a row can show multiple GMS names; Alerts badges include UEI Exp 60/120 Days, PmtReq Overdue, SF-425 Delinquent, No GMO.

## A8–A9. Recipients
- **Nav:** Recipients
- **Purpose:** All recipients (organizations) with active grants.
- **Tabs:** Active | All.
- **Tiles:** Total Recipients; Average Grants per Recipient.
- **Charts:** Business Type Breakdown donut (Alaska Native and Native Hawaiian, County/City/Township Government, For-Profit Org, Indian/Native American, Nonprofit, Other, State Government — each w/ count); UEI Expiration Status Breakdown donut (Expiring 120/60/30 Days, Expired).
- **List filters:** Keyword, Portfolio, Region, Grant Program, Program Office, State/Territory, Business Type, Alert.
- **Columns:** Recipient, State/Territory, Business Type, Active Grants, Closed Grants, UEI, Days from Expiration, Alert.
- **Observed:** "[No Recipient Name] for UEI …" rows exist (orphan UEIs). Active tab excludes 0-active-grant recipients; All tab includes them.

## A10–A14. Contacts
- **Nav:** Contacts
- **Purpose:** Grantor and recipient contact/assignment directory. Three views via sub-tabs.
- **A10/A14 — By Grant:** Columns FAIN, GMS, GMO, PO, PAO, AO, PI/PD. Filters: Keyword, Region, Grant Program, Program Office, GMS, GMO, PO, PAO, AO, PI/PD. Clicking a row opens an **Assignments** side panel (Name, Phone, Email, Role) listing that grant's people and their role (GMS/GMO/PO/PAO Assignment, AO, Grant PI/PD).
- **A11–A13 — By Recipient:** Columns Recipient, Active Grants, GMS, GMO, PO, PAO, AO, PI/PD (multiple names stack per cell). Filters: Keyword, Recipient, Region, Grant Program, Program Office. Row opens the same Assignments side panel keyed by FAIN.
- **A13 — By Contact:** Columns Name, Phone, Email, Job Title, Contact Type, Source. Filters: Keyword, Portfolio, Region, Grant Program, Program Office, Contact Type, Recipient, Source. Right rail: Contact Stats (Total Grantor Contacts; Total Recipient Contacts) + Source System Breakdown donut (GMMUserPrimaryAssignment, ManualEntryByDownstreamUser_PAM, ManualEntryByDownstreamUser_RXP, MGMEligibleOrganizations, PAM, PMS, RXP — each w/ count).
- **Observed (rebuild-relevant):** Contact Type = Grantor vs Recipient. Source = provenance of the contact record (which upstream system or manual entry created it); the PAM/RXP manual-entry sources tie to the writeback path. Grantor emails are @acf.hhs.gov; recipient emails are org domains.

---

# PART B — Reports

## B1. Carryover
- **Nav:** Reports → Carryover
- **Purpose:** Grants with available carryover balance.
- **Columns:** FAIN, Recipient, Project Period, Days Until Project Period End Date, Remaining Amount, Status, GMS, GMO, PO, PAO.
- **Tiles:** Grants with Available Carryover (30-day trend).
- **Alert chips:** Carryover Available.

## B2. Closeout
- **Nav:** Reports → Closeout
- **Columns:** FAIN, Alerts, Recipient, Budget Period, Project Period, Days Until Project Period End Date, Status, GMS, GMO, PO, PAO.
- **Tiles:** Grants with Ready Closeouts; Closeout Periods; Past Due Closeouts (each 30-day trend).
- **Alert chips:** Closeout Ready; Closeout Past Due.
- **Note:** Status column observed as UNKNOWN on historical/negative-days rows.

## B3. Drawdown
- **Nav:** Reports → Drawdown · **Tabs:** Active | All
- **Columns:** Document Number, Alerts, FAIN, Recipient, Obligation Period, GMS, GMO, PO, PAO.
- **Tiles:** Total Active Grants with Drawdown Alerts (%); No Drawdowns in First 90/120/180 Days; Full Drawdowns in First 120 Days.
- **Alert chips:** No Drawdown 90/120/180+ Days; Full Drawdown 120 Days.

## B4. Non-Competing Continuations (NCC)
- **Nav:** Reports → NCC · **Tabs:** Active | All
- **Columns:** Application Number, Alerts, FAIN, Recipient, Date Received, Days Since Received, Substatus, GMS, GMO, PO, PAO.
- **Metric:** Total Active NCCs (%).
- **Charts:** NCC Alert Breakdown donut (NCC 90/30 Days Until Close, NCC Past End Date); NCC In-Progress Status Breakdown donut (Work in Progress, Submitted).
- **Alert chips:** NCC Past End Date; NCC 30/90 Days Until Close. Substatus: Review in Progress, Work in Progress, Submitted.

## B6. Payment Requests (report, read-only)
- **Nav:** Reports → Payment Requests · **Tabs:** Active | All
- **Columns:** Request ID (masked), Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s).
- **Tiles:** Total Active Payment Requests; Needs Routing; Overdue; Due Soon.
- **Charts:** Payment Requests Breakdown donut (Cancelled, In Progress, Needs Routing, Overdue, Due Soon, Approved, Rejected); Archived – Decision Breakdown donut.
- **Alert chips:** PmtReq Needs Routing; PmtReq Overdue; PmtReq Due Soon.
- **Note:** Mirror of the Home→Payment Requests queue (A3–A6) but as a report surface.

## B7. Recipient Alerts — UEI
- **Nav:** Reports → Recipient Alerts → UEI
- **Filters:** Keyword, Portfolio, Region, Grant Program, Program Office, State/Territory, Business Type, Alert.
- **Columns:** Recipient, Alert, Active Grants, UEI, Expiration Date, Days from Expiration.
- **Tiles:** Total UEI Alerts; Active UEIs; UEIs Expiring 30/60/120 Days; UEIs Expired.
- **Charts:** UEI Alerts Trend (multi-series line). **Alert chips:** UEI Expired; UEI Exp 30/60/120 Days.

## B8. Recipient Alerts — New Recipient
- **Nav:** Reports → Recipient Alerts → New Recipient
- **Columns:** Recipient, Alert, Active Grants, UEI, Expiration Date, Days from Expiration.
- **Tiles:** Active UEIs; Total New Recipient Alerts. **Alert chips:** New Recipient. (GC-2604 feature surface.)

## B9. SF-425s
- **Nav:** Reports → SF-425s · **Tabs:** Active | All
- **Columns:** Document Number, Alerts, FAIN, Recipient, Reporting Period, Reporting Frequency, Report Status, GMS, GMO, PO, PAO.
- **Tiles:** Total Active Grants with SF-425 Alerts (%); Submissions Overdue; Submissions Overdue 14+ Days; Approvals Overdue; Approvals Overdue 14+ Days.
- **Charts:** SF-425 Status Breakdown donut (Reports Pending/Created/Certified); SF-425 Delinquency Alert Trend.
- **Alert chips:** SF-425 Delinquent; SF-425 Delinquent 14+ Days; SF-425 Review; SF-425 Review 14+ Days.

---

### Cross-cutting patterns (for the rebuild)
- Two page archetypes: (1) list + right alerts/metrics rail (tiles + donut/trend charts); (2) tabbed queues with live counts (Payment Requests).
- Grantor-side roles: GMS, GMO, PO, PAO. Recipient-side roles: AO, PI/PD. Contacts is the join of both.
- Alert chips share one taxonomy (GMPA_ALERT_TYPE) driving both row badges and tile counts.
- Trend tiles ("X (n%) vs. 30 days ago") imply a daily metric snapshot table.
- Contact Source field encodes provenance (GMM/PMS/RXP/PAM/manual) — the hook for the writeback and RXP data lineage.
- Every list panel: keyword search, multi-select filters, download/export icon, filter icon, refresh icon.
