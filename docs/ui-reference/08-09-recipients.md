# 08 and 09 Recipients

Images: `screens/08_Recipients_Active.png` (ACTIVE tab), `screens/09_Recipients_All.png` (ALL tab). Route: Recipients. Uses `00-shared.md`.

## Layout

- Page title "Recipients".
- Info line: "The metrics below are based on Recipients with active grants. Hover over the data visualizations to view tooltips containing labels and their associated values."
- Row of 2 metric tiles (half width each): Total Recipients, Average Grants per Recipient.
- Two cards side by side (half width each): "Business Type Breakdown", "UEI Expiration Status Breakdown".
- Full-width collapsible card "All Recipients" (chevron before the title).

## Card "Business Type Breakdown"

Donut on the left (about 140px), legend on the right with "LABEL (count)" in UPPERCASE: ALASKA NATIVE AND NATIVE HAWAIIAN, COUNTY, CITY, OR TOWNSHIP GOVERNMENT, FOR-PROFIT ORG, INDIAN/NATIVE AMERICAN, NONPROFIT, OTHER, STATE GOVERNMENT. Colors follow the chart palette in this order.

## Card "UEI Expiration Status Breakdown"

Donut and legend: UEIs Expiring in 120 Days #507847, UEIs Expiring in 60 Days #82C272, UEIs Expiring in 30 Days #00A88F, UEI Expired #0087AC.

## Card "All Recipients"

- Grid tabs inside the card: ACTIVE, ALL (no counts), with a rule under them.
- Filters, row 1: Search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, then Export (ACTIVE tab only), Saved filters, Refresh.
- Filters, row 2: STATE/TERRITORY, BUSINESS TYPE, NOTE TAG, TASK STATUS, ALERT (default "UEI Expired, UEI Exp 30 Days, UEI Exp 60 Days, ...", with the clear icon).
- Grid columns: Recipient, State/Territory, Business Type, Active Grants, Closed Grants, UEI, Days from Expiration, Alert. Default sort: Recipient, ascending.
- A recipient without a name shows "[No Recipient Name] for UEI {uei}" as the link text.
- Days from Expiration can be negative.
