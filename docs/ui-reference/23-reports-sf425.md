# 23 Reports - SF-425s

Image: `screens/23_Reports_SF-425s.png`. Route: Reports > SF-425s. Uses `00-shared.md`.

## Layout

- Page title "SF-425s". Two columns: card "All SF-425s" (left); right stack "SF-425s Alerts", "SF-425 Status Breakdown", "SF-425 Delinquency Alert Trend".

## Card "All SF-425s"

- Grid tabs: ACTIVE, ALL.
- Filters, row 1: Search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, then Export, Saved filters, Refresh.
- Filters, row 2: GMM/MGM, FREQUENCY, STATUS, GMS, GMO.
- Filters, row 3: PO, PAO, ALERT (default "SF-425 Delinquent, SF-425 Delinquent 14+ Days, ...").
- Grid columns: Document Number, Alerts, FAIN, Recipient, Reporting Period, Reporting Frequency, Report Status, GMS, GMO, PO, PAO. Default sort: Alerts, descending.
- Reporting Frequency and Report Status show UPPERCASE (FINAL, REPORT CERTIFIED).

## Right stack

- "SF-425s Alerts": full-width tile "Total Active Grants with SF-425 Alerts" with share line "{n}% of Active Grants", then 2 by 2 tiles: Submissions Overdue, Submissions Overdue 14+ Days, Approvals Overdue, Approvals Overdue 14+ Days.
- "SF-425 Status Breakdown": donut with leader-line labels: Reports Created #507847, Reports Certified #82C272, Reports Pending #00A88F.
- "SF-425 Delinquency Alert Trend": line chart in the same style as the UEI trend (`21-22`). The screenshot is cut off; use one line per SF-425 alert type.
