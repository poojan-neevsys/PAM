# 21 and 22 Reports - Recipient Alerts

Images: `screens/21_Reports_Recipient_Alerts_UEI.png` (UEI tab), `screens/22_Reports_Recipient_Alerts_New_Recipient.png` (NEW RECIPIENT tab). Route: Reports > Recipient Alerts. Uses `00-shared.md`.

## Layout

- Page title "Recipient Alerts".
- Page-level tabs above the cards: UEI, NEW RECIPIENT.
- Two columns: main card on the left, alert summary on the right.

## UEI tab

- Card "All UEI's".
- Filters, row 1: Search, PORTFOLIO, REGION, GRANT PROGRAM, then Export, Saved filters, Refresh.
- Filters, row 2: PROGRAM OFFICE, STATE/TERRITORY, BUSINESS TYPE, ALERT (default "UEI Expired, UEI Exp 30 Days, UEI Exp 60 Days, ...").
- Grid columns: Recipient, Alert, Active Grants, UEI, Expiration Date, Days from Expiration. Default sort: Recipient, ascending.
- Expiration Date includes the zone: "2/25/2027 7:00 PM EST".
- Right card "UEI Alerts": 2 by 3 tiles: Total UEI Alerts, Active UEIs, UEIs Expiring in 30 Days, UEIs Expiring in 60 Days, UEIs Expiring in 120 Days, UEIs Expired.
- Right card "UEI Alerts Trend" (collapsible): line chart over the last 3 months, lines UEI Expired #B50909, UEI Expiring in 120 Days #FFBE2E, UEI Expiring in 60 Days #00BDE3, UEI Expiring in 30 Days #9D9D9D, legend below, download icon top right.

## NEW RECIPIENT tab

- Card "All New Recipient's".
- Filters as the UEI tab, with ALERT default "New Recipient".
- Grid columns as the UEI tab.
- Right card "New Recipient Alerts": 2 tiles side by side: Active UEIs, Total New Recipient Alerts.
