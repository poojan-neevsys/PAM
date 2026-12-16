# 17 Reports - Drawdown

Image: `screens/17_Reports_Drawdown.png`. Route: Reports > Drawdown. Uses `00-shared.md`.

## Layout

- Page title "Drawdown". Two columns: card "All Drawdowns" (left), card "Drawdown Alerts" (right).

## Card "All Drawdowns"

- Grid tabs: ACTIVE, ALL.
- Filters, row 1: Search (placeholder "Search using keywords"), PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, RECIPIENT, then Export, Saved filters, Refresh.
- Filters, row 2: GMM/MGM, GMS, GMO, PO, PAO, ALERT (default "No Drawdown 90 Days, ...").
- Grid columns: Document Number, Alerts, FAIN, Recipient, Obligation Period, GMS, GMO, PO, PAO. Default sort: Document Number, ascending.
- Document Number is plain text; FAIN and Recipient are links. Obligation Period reads "M/D/YYYY - M/D/YYYY".

## Card "Drawdown Alerts"

- Full-width tile: "Total Active Grants with Drawdown Alerts", with the share line "{n}% of Active Grants".
- Then 2 by 2 tiles: No Drawdowns in First 90 Days, No Drawdowns in First 120 Days, No Drawdowns in First 180 Days, Full Drawdowns in First 120 Days.
