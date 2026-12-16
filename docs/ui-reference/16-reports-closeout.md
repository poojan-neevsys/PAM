# 16 Reports - Closeout

Image: `screens/16_Reports_Closeout.png`. Route: Reports > Closeout. Uses `00-shared.md`.

## Layout

- Page title "Closeout". Two columns: card "All Closeouts" (left), card "Closeout Alerts" (right). No tabs.

## Card "All Closeouts"

- Filters, row 1: Search (placeholder "Search using keywords"), PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, RECIPIENT, then Export, Saved filters, Refresh.
- Filters, row 2: GMM/MGM, GMS, GMO, PO, PAO, ALERT (default "Closeout Ready, Closeout Past Due, ...").
- Grid columns: FAIN, Alerts, Recipient, Budget Period, Project Period, Days Until Project Period End Date, Status, GMS, GMO, PO, PAO.
- Periods wrap onto two lines when needed. Days can be negative. Status shows UPPERCASE.

## Card "Closeout Alerts"

Three full-width tiles stacked, each with a trend line vs. 30 days ago: Grants with Ready Closeouts, Closeout Periods, Past Due Closeouts.
