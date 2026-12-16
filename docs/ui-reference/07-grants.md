# 07 Grants

Image: `screens/07_Grants.png`. Route: Grants. Uses `00-shared.md`.

## Layout

- Page title "Grants".
- Info line: "The metrics below are based on active grants. Hover over the data visualizations to view tooltips containing labels and their associated values."
- Row of 5 metric tiles, then card "Grant Obligation Period Breakdown", then card "All Grants". All full width.

## Metric tiles (one row, equal width)

1. Total Active Grants (no trend line).
2. Grants with Assignment Alerts (trend vs. 30 days ago).
3. Grants with Drawdown Alerts (trend).
4. Grants with SF-425 Alerts (trend).
5. Grants with UEI Alerts (trend).

## Card "Grant Obligation Period Breakdown"

- Left, about 55% width: one horizontal stacked bar, 36px high, segment widths by count, in this order and color: In first 120 days #507847, In between first and last 120 days #82C272, In last 120 days #00A88F, Outside of obligation period end date #0087AC.
- Right: 4 equal columns, each a 24px bold count and under it a colored dot plus the label (10px muted), same order.
- Hover on a segment shows label and count.

## Card "All Grants"

- Title-line button: "Add PAM Note to Selected Grants".
- Filters, row 1: Search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, RECIPIENT, GMM/MGM, STATUS (default "Open, Pending, Re-opened, Unknown", shown with the clear icon), then Export, Saved filters, Refresh.
- Filters, row 2: PROJECT END DATE (range), GMS, GMO, PO, PAO, NOTE TAG, TASK STATUS, ALERT.
- Grid columns: checkbox, FAIN, Alerts, Recipient, Grant Program, Program Office, Project Period, Status, GMS, GMO, PO, PAO. Default sort: FAIN, ascending.
- Status shows UPPERCASE (OPEN). Several names in one role cell go one per line. Alerts stack one per line.
