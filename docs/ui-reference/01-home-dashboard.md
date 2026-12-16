# 01 Home - Dashboard

Image: `screens/01_Home_Dashboard.png`. Route: Home. Uses `00-shared.md`.

## Layout

- Page title "Home".
- Info line: "The metrics below are based on the **{n} Grants** that have been assigned to you." (the count part is bold).
- Two columns: left about 70% (two cards stacked), right about 28% (Quick Links, then alert summary cards).

## Left: card "My Assigned Payment Requests ({n})"

- Grid columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date.
- Request ID, FAIN and Recipient are links.
- A centered "See All" link (underlined) under the grid opens the Payment Requests Queue.

## Left: card "My Assigned Grants"

- Title-line button on the right: "Add PAM Note to Selected Grants" (button-grey).
- Filters, row 1: Search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, then Export, Saved filters, Refresh.
- Filters, row 2: GMM/MGM, BUDGET PERIOD END DATE (range), PROJECT END DATE (range), NOTE TAG, ALERT (preselected, shows "Carryover Available, Close..." with the clear icon).
- Grid columns: checkbox, FAIN, Alerts, Recipient, Grant Program, Program Office, GMM/MGM, Budget Period End Date, Project Period End Date. Default sort: Project Period End Date, descending.
- "0 selected" under the grid. Empty grid shows "No items available".

## Right: card "Quick Links"

One link per line, each followed by an external-link icon, opening in a new tab: GrantSolutions, PMS, Grants.gov, SAM.gov, USASpending.gov.

## Right: alert summary cards

Each card is split by a thin vertical line:

- Left half, centered: a large icon in #264A64, the area name (18px bold #264A64), the count of grants with alerts (20px bold), and "Grants with Alerts".
- Right half: a list of count (bold) and label pairs, one pair per line.

Cards in order:

1. Drawdowns (banknote icon): No Drawdown 90 Days, No Drawdown 120 Days, No Drawdown 180+ Days, Full Drawdown 120 Days.
2. Amendments (PAA) (document with $ icon): PAA Active 45+ Days, PAA Active 1+ Year, NCC 90 Days Until Close, NCC 30 Days Until Close.
3. SF-425s (document icon): Submissions Overdue, Submissions Overdue 14+ Days, and the rest of the SF-425 alert counts. The screenshot is cut off here; keep any further existing cards in the same style.
