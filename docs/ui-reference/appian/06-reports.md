# Appian PAM reference: Reports

Images in appian-ref/06-reports/.

## Amendment Alerts (PAA) (amendment-alerts-paa.png)
- Menu: REPORTS active. Page title "Amendment Alerts (PAA)".
- Two columns: left card about 73%, right stack about 26%.
- Left card "All Amendments (PAA)":
  - Grid-level tabs inside the card: ACTIVE (navy pill) / ALL, with a rule under them.
  - Filters, 3 per row (narrower because of the two columns), icons at the end of row 1:
    - Row 1: search + SEARCH; PORTFOLIO; REGION; then Export, Saved filters, Refresh.
    - Row 2: GRANT PROGRAM; PROGRAM OFFICE; RECIPIENT.
    - Row 3: GMM/MGM; PAA TYPE; SUBSTATUS.
    - Row 4: GMS; GMO; PO.
    - Row 5: PAO; ALERT (default "PAA Past End Date, PAA Active 1+ Year, PA..." with clear icon).
  - Grid columns: Application Number, Alerts, FAIN (link), PAA Type, Recipient (link), Date Received (default sort descending), Days Since Received, Substatus, GMS, GMO, PO, PAO.
    - Alerts: grey badge "PAA Past End Date".
    - PAA Type uppercase, wraps ("GRANT CLOSEOUT ACTION").
    - Date Received "12/15/2026 9:52 AM EST" (two lines). Days Since Received number or "–".
    - Substatus "(AMENDMENT) APPROVED (PROCESSING)", right side of column, wraps.
    - Long headers wrap ("Application Number", "Date Received", "Days Since Received").
- Right stack:
  - "Amendments (PAA) Metrics": one tile "Total Active Amendments (PAA)" 1,889 with "8% of all Active Grants" (small italic grey).
  - "Amendments (PAA) Alert Breakdown": donut with leader-line labels (no legend): "PAA Past End Date 100" (grey), "PAA Active 45+ Days 713" (yellow), "PAA Active 1+ Year 709" (navy).
  - "Amendments (PAA) In-Progress Status Breakdown" (below, not captured yet).

## SF-425s (sf425s.png)
- Page title "SF-425s". Two columns.
- Left card "All SF-425s": grid tabs ACTIVE / ALL.
  - Filters, 3 per row, icons at the end of row 1:
    - Row 1: search + SEARCH; PORTFOLIO; REGION; then Export, Saved filters, Refresh.
    - Row 2: GRANT PROGRAM; PROGRAM OFFICE; GMM/MGM.
    - Row 3: FREQUENCY; STATUS; GMS.
    - Row 4: GMO; PO; PAO.
    - Row 5: ALERT (default "SF-425 Delinquent, SF-425 Delinquent 14+ I..." with clear icon).
  - Grid columns: Document Number, Alerts, FAIN (link; hover underlines), Recipient (link, uppercase, wraps), Reporting Period, Reporting Frequency (FINAL), Report Status (REPORT CERTIFIED, right-aligned, wraps), GMS, GMO, PO, PAO. Sort arrow (descending) shown between Alerts and FAIN.
  - Badges: red "SF-425 Review 14+ Days".
- Right stack:
  - "SF-425s Alerts" card: full-width tile "Total Active Grants with SF-425 Alerts" 5,022 with "21% of Active Grants"; then a 2x2 grid of tiles: Submissions Overdue 102; Submissions Overdue 14+ Days 3,720; Approvals Overdue 316; Approvals Overdue 14+ Days 6,318.
  - "SF-425 Status Breakdown" card: donut with leader-line labels: Reports Pending 614, Reports Created 10,160, Reports Certified 10,089.
