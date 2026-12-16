# 15 Reports - Carryover

Image: `screens/15_Reports_Carryover.png`. Route: Reports > Carryover. Uses `00-shared.md`.

## Layout

- Page title "Carryover". Two columns: card "All Carryovers" (left), card "Carryover Alerts" (right). No tabs.

## Card "All Carryovers"

- Filters, row 1: Search (placeholder "Search using keywords"), PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, RECIPIENT, then Export, Saved filters, Refresh.
- Filters, row 2: GMM/MGM, GMS, GMO, PO, PAO, ALERT (default "Carryover Available").
- Grid columns: FAIN, Recipient, Project Period, Days Until Project Period End Date, Remaining Amount, Status, GMS, GMO, PO, PAO.
- The screenshot shows a document number in Remaining Amount. Show the remaining amount as currency ($1,234.56); flag the source field if it really holds a document number.

## Card "Carryover Alerts"

One full-width tile: "Grants with Available Carryover", with a trend line vs. 30 days ago.
