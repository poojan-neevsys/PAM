# 03 to 06 Payment Requests Queue

Images: `screens/03_Payment_Requests_Queue_Active.png`, `04_..._Needs_Routing.png`, `05_..._Overdue.png`, `06_..._Archive.png`. Route: Home > Payment Requests. Uses `00-shared.md`.

## Layout

- Page title "Payment Requests Queue".
- Page-level tabs above the card: ACTIVE ({n}), NEEDS ROUTING ({n}), OVERDUE ({n}), ARCHIVE ({n}). Counts are live.
- One full-width card; its title follows the tab: "Active Payment Requests", "Needs Routing Payment Requests", "Overdue Payment Requests", "Archive Payment Requests".

## Active, Needs Routing, Overdue

- Filters, row 1: Search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, then Saved filters and Refresh (no Export).
- Filters, row 2: RECIPIENT, GMM/MGM, GMS, GMO, ALERT.
- Grid columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s).
- Owner(s) is right-aligned, one email address per line.
- Alerts can stack two badges (PmtReq Needs Routing above PmtReq Overdue).
- A request with no grant yet shows a dash in FAIN and Recipient, and in Owner(s).
- Item count bottom right ("5 items").

## Archive

- Filters, row 1: Search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, RECIPIENT, GMM/MGM, then Saved filters and Refresh.
- Filters, row 2: GMS, GMO, ALERT, DECISION, DECISION BY, DECISION ON (range).
- Grid columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s), Decision, Decision By, Decision On. Default sort: Received Date, descending.
- FAIN can hold several values, one per line.
- Decision values: Approved, Rejected, Return of Funds, Cancelled.
