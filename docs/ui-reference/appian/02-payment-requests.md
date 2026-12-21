# Appian PAM reference: Home > Payment Requests (Payment Requests Queue)

Source: nexus-test.acf.gov/suite/sites/pam/group/home/page/payment-requests. Images in appian-ref/02-payment-requests/.

## How you get there
- HOME caret menu > PAYMENT REQUESTS. HOME stays the active (underlined) menu item; the page lives under Home.
- Menu hover (nav-hover-grants.png): a hovered top item turns bold with a white underline.

## Page
- Title "Payment Requests Queue", bold, top-left.
- Page-level tabs above the card: ACTIVE (34), NEEDS ROUTING (6), OVERDUE (30), ARCHIVE (83).
  - Active tab: navy pill, white text. Others: navy text, no background. Count in brackets.
  - DUE SOON (n): shown only when at least one request is due soon (user rule). Order: ACTIVE, NEEDS ROUTING, OVERDUE, DUE SOON, ARCHIVE (position of DUE SOON to confirm).
- One card under the tabs; its title follows the tab: "Active Payment Requests", "Needs Routing Payment Requests" (and likewise "Overdue ...", "Due Soon ...", "Archive ..."). Title navy bold, rule under it.

## Filters (5 equal boxes per row)
- Row 1: search box ("Search using keywords...") + SEARCH button; PORTFOLIO; REGION; GRANT PROGRAM; PROGRAM OFFICE; then icon buttons Saved filters (funnel with caret) and Refresh.
  - NO Export button on this page.
- Row 2: RECIPIENT; GMM/MGM; GMS; GMO; ALERT.
- Filters apply on selection (no Apply button).
- Values:
  - PORTFOLIO: FPR - FAMILY PROTECTION & RESILIENCE; SR - SCHOOL READINESS.
  - REGION: Region 1 to Region 10.
  - GMS (and GMO): people as "Full Name (email@acf.hhs.gov)", alphabetical by first name, with the search box at the top.
  - ALERT: only payment alerts, in this order: PmtReq Needs Routing; PmtReq Overdue; PmtReq Due Soon; PmtReq Pending.
- One value picked: "ALERT | PmtReq Due Soon" in bold, then the circle-x clear icon, then the caret.
- Dropdown look: same as Home (faint grey check per row, light grey hover row with border, navy rows when picked, search at top for long lists).

## Grid
- Columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s). No checkbox column.
- Request ID: link, format PA-00000034-20260828.
- Alerts: small stacked badges. "PmtReq Needs Routing" light blue background with blue text; "PmtReq Overdue" light red background with red text. Needs Routing sits above Overdue.
- FAIN: link. Empty when the request has no grant yet.
- Recipient: link, uppercase name. "–" when not routed.
- Received Date / Due Date: M/D/YYYY h:mm AM/PM (8/27/2026 12:20 PM). Due dates after the 8 PM rule show 8:00 PM (12/18/2026 8:00 PM).
- Owner(s): right-aligned column, one email per line; "-" when none.
- Rows grow to fit multi-line owners; thin grey line between rows; no zebra.
- Sorting:
  - Sorted column shows a thin arrow next to its header (Needs Routing tab: up arrow by Due Date, ascending).
  - Hovering a sortable header shows a light grey box around the header cell with the sort arrow at its right edge.
- Footer: light grey bar, bold count + "items" at the bottom right ("6 items").
