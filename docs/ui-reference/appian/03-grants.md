# Appian PAM reference: Grants

Source: Grants page in Appian test (meeting recording). Images in appian-ref/03-grants/.

## Page
- Menu: GRANTS active (bold white with underline).
- Title "Grants", bold, top-left.
- Info line: info-circle icon + "The metrics below are based on active grants. Hover over the data visualizations to view tooltips containing labels and their associated values."
- No page tabs (By Grant / By Recipient / By Contact live only on Contacts).

## Metric tiles (one white card, 5 tiles sharing the width equally)
- Each tile: thin grey border, label (grey, regular) on top, value large bold navy, optional trend line below in small italic grey.
- Tiles and real values from the screenshot:
  - Total Active Grants: 23,452 (no trend line).
  - Grants with Assignment Alerts: 19,802; "↓ 52,789 (73%) vs. 30 days ago".
  - Grants with Drawdown Alerts: 2,286; "↓ 2,546 (53%) vs. 30 days ago".
  - Grants with SF-425 Alerts: 5,022; "↓ 945 (16%) vs. 30 days ago".
  - Grants with UEI Alerts: 12,457; "↓ 1,357 (10%) vs. 30 days ago".
- Trend line format: arrow (↓ or ↑), the count, the percent in brackets, then "vs. 30 days ago". No "Level: Grant" text (ours shows it; remove).

## Grant Obligation Period Breakdown (card)
- Left about 55%: one horizontal stacked bar, about 38px tall, four segments in order:
  1. dark green #507847: In first 120 days
  2. light green #82C272: In between first and last 120 days
  3. teal #00A88F: In last 120 days
  4. blue #0087AC: Outside of obligation period end date
- Right: four large bold counts side by side (2,671; 8,065; 272; 11,008), each with a colored dot and a small grey label under it (label wraps to two lines when long).
- Hovering a segment shows a tooltip; clicking filters the grid (FR-GEN-06).

## All Grants (card)
- Title "All Grants". No "Save Filters As" / "Manage My Filters" links, no Apply button, no "View 0 selected" button.
- Filters, 4 equal boxes per row, icons at the end of row 1:
  - Row 1: search box ("Search using keywords...", wider box) + SEARCH; PORTFOLIO; REGION; GRANT PROGRAM; then Export (download), Saved filters (funnel with caret), Refresh.
  - Row 2: PROGRAM OFFICE; RECIPIENT; GMM/MGM; STATUS (default "Open, Pending, Re-opened" shown bold, with clear icon).
  - Row 3: PROJECT END DATE ("Any - Any"); GMS; GMO; PO.
  - Row 4: PAO; NOTE TAG; TASK STATUS; ALERT.
- Grid columns: checkbox, FAIN, Alerts, Recipient, Grant Program, Program Office, Project Period, Status, GMS, GMO, PO, PAO.
  - Default sort: FAIN ascending (up arrow right after the FAIN header, before Alerts).
  - FAIN: link (01CD004083).
  - Alerts: one small badge per line, for example "UEI Exp 30 Days" (yellow), "PmtReq Overdue" (red), "UEI Exp 60 Days" (blue); "-" when none.
  - Recipient: link, uppercase, wraps to two lines.
  - Grant Program: "CD - HEAD START STATE COLLABORATION", uppercase, wraps.
  - Program Office: "OHS - HEAD START", uppercase, wraps.
  - Project Period: "3/1/2021-2/28/2027".
  - Status: uppercase "OPEN".
  - GMS, GMO, PO, PAO: names only, plain text (not links), wrap to two lines.
- Rows about 52px when cells wrap; thin grey line between rows; no zebra.

## Ours vs Appian (from the localhost screenshot)
- Ours shows Total Active Grants 104 and alerts 0 on demo data; real data needed to compare.
- Ours shows "Level: Grant" in tiles; remove.
- Ours says "No active grants with a budget period" instead of the stacked bar (data or code gap, check on real data).
- Ours: whole page inside one big white card; Appian uses separate cards on the grey page.
- Ours: "Save Filters As...", "Manage My Filters", "Apply Filters", "Clear Filters", "View 0 selected"; Appian has none of these on the page.
- Ours: filter rows overflow to the right; date range shown as two inline inputs.
