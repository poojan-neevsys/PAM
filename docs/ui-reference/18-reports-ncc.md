# 18 Reports - Non-Competing Continuations (NCC)

Image: `screens/18_Reports_NCC.png`. Route: Reports > NCC. Uses `00-shared.md`.

## Layout

- Page title "Non-Competing Continuations (NCC)". Two columns: card "All NCCs" (left); right stack "NCCs Metrics", "NCC Alert Breakdown", "NCC In-Progress Status Breakdown".

## Card "All NCCs"

- Grid tabs: ACTIVE, ALL.
- Filters, row 1: Search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, then Export, Saved filters, Refresh.
- Filters, row 2: RECIPIENT, GMM/MGM, SUBSTATUS, GMS, GMO.
- Filters, row 3: PO, PAO, ALERT (default "NCC Past End Date, NCC 30 Days Until Close, ...").
- Grid columns: Application Number, Alerts, FAIN, Recipient, Date Received, Days Since Received, Substatus, GMS, GMO, PO, PAO. Default sort: Date Received, descending.
- Date Received includes the zone: "10/1/2026 12:53 PM EDT". Substatus shows UPPERCASE (REVIEW IN PROGRESS).

## Right stack

- "NCCs Metrics": full-width tile "Total Active NCCs" with share line "{n}% of all Active Grants".
- "NCC Alert Breakdown": donut with leader-line labels, no legend: NCC 90 Days Until Close, NCC 30 Days Until Close, NCC Past End Date (grey #9D9D9D). Labels are bold 9px with the count after the name.
- "NCC In-Progress Status Breakdown": donut with leader-line labels for each in-progress status (for example WORK IN PROGRESS, SUBMITTED), chart palette.
