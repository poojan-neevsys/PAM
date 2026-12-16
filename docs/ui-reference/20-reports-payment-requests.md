# 20 Reports - Payment Requests

Image: `screens/20_Reports_Payment_Requests.png`. Route: Reports > Payment Requests. Uses `00-shared.md`.

## Layout

- Page title "Payment Requests". Two columns: card "All Payment Requests" (left); right stack "Payment Requests Alerts", "Payment Requests Breakdown", "Archived - Decision Breakdown".

## Card "All Payment Requests"

- Grid tabs: ACTIVE, ALL.
- Filters, row 1: Search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, then Export, Saved filters, Refresh.
- Filters, row 2: RECIPIENT, GMM/MGM, GMS, GMO, ALERT (default "PmtReq Needs Routing, PmtReq Overdue, ...").
- Grid columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s). Same cell rules as the Payment Requests Queue (`03-06`).

## Right stack

- "Payment Requests Alerts": 2 by 2 tiles: Total Active Payment Requests, Payment Requests Needs Routing, Payment Requests Overdue, Payment Requests Due Soon.
- "Payment Requests Breakdown": donut with leader-line labels: In Progress #507847, PmtReq Needs Routing #82C272, PmtReq Overdue #00A88F, PmtReq Due Soon (thin), Approved #2E6276, Rejected #0087AC, Cancelled #9D9D9D.
- "Archived - Decision Breakdown": donut with leader-line labels for archived decisions (Approved #2E6276, Cancelled #9D9D9D, Rejected, Return of Funds).
