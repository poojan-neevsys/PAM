# 00 Shared design and components

## Rules for every UI story

- Screenshots are in docs/ui-reference/screens/. Each spec names its screenshot on its "Image:" line. Open it and match it.
- Match layout, section order, labels, casing, colors and spacing. Where the screenshot and the written spec differ, the written spec wins.
- Visual change only. Keep routes, permissions, data rules and filter behavior as they are. Every existing test must still pass.
- The screenshots show real names, emails and phone numbers. Use them for layout only. Never copy a name, email, phone, FAIN, recipient name or count into code, seed data or tests.
- Do not reproduce the Appian logo or the app-switcher icon.
- Build shared parts once (tokens, shell, filter bar, grid, badges, tiles, charts) and reuse them.

Applies to every PAM page. Measured on 1900 px wide screenshots.

## Design tokens

| Token | Value | Use |
|---|---|---|
| brand | #264A64 | top bar, card titles, active tab, selected row, metric numbers, icons |
| page-bg | #F0F0F0 | page background |
| card-bg | #FFFFFF | cards, grids, tiles |
| text | #222222 | page titles, grid header, body text |
| text-muted | #6B6B6B | tile labels |
| text-faint | #9B9C9B | trend lines, placeholder "Any" |
| link | #336A90 | record links (Request ID, FAIN, recipient, names) |
| border | #D4D4D4 | tiles, filter boxes |
| row-line | #E5E5E5 | grid row separators, card title rule |
| button-grey | #DDDDDD bg, #000000 text | secondary buttons such as "Add PAM Note to Selected Grants" |
| danger-text | #E41D3D | "Task Due: date" in Notes |
| test-banner | #008000 | strip above the top bar outside Production |

Font: the system sans-serif stack ("Open Sans", "Segoe UI", Arial, sans-serif). Sizes: page title 20px bold; card title 18px semibold; grid header 11px bold; grid cell 11px; filter label 9px bold uppercase; tile value 20px bold; tile label 11px.

Chart palette, in this order: #507847, #82C272, #00A88F, #0087AC, #005FAA, #26448C, #323B81. Grey segments (Cancelled, NCC Past End Date) use #9D9D9D. Approved uses #2E6276. Line charts: UEI Expired #B50909, UEI Expiring in 120 Days #FFBE2E, UEI Expiring in 60 Days #00BDE3, UEI Expiring in 30 Days #9D9D9D.

## Page shell

- No left sidebar. Remove the current PAM sidebar on every page. Sub-pages are tabs (see Tabs).
- Test banner: an 8px full-width strip #008000 above the top bar with the text "ACF TEST ENVIRONMENT" (9px, white, centered). Show it only when PAM is not running in Production (PAM_DEPLOYMENT_ENVIRONMENT is not production).
- Top bar: full width, 48px high, #264A64.
  - Left: brand area (ACF logo or the text "PAM"), about 140px wide, then the menu.
  - Menu items, white, 11px, UPPERCASE, 24px apart: HOME (with caret), GRANTS, RECIPIENTS, CONTACTS, REPORTS (with caret), then MANAGEMENT for users allowed to see it.
  - The current section is underlined: 2px white line under the label.
  - A caret menu opens a panel in #264A64 below the item, items UPPERCASE white 10px, one per line, the current one bold. The caret points up while open.
  - Right: user avatar circle 28px, #DDDDDD with the user's initials in #264A64; clicking it opens the user menu (name, Settings, Sign out).
- Page title under the top bar: 20px bold #222222, 24px from the top bar, left aligned with the cards.
- Optional info line under the title: an info-circle icon (#264A64) and 10px text, for example "The metrics below are based on active grants."
- Content: 12px side margins, cards 12px apart.

## Card

- White, radius 4px, very light shadow (0 1px 2px rgba(0,0,0,.08)), padding 12px.
- Title 18px semibold #264A64, then a 1px #E5E5E5 rule full width, 12px gap.
- An optional right-aligned button sits on the title line (button-grey style, 11px bold).
- Collapsible cards show a chevron before the title ("Ë… All Recipients").

## Two-column page

Report pages put the main card on the left (about 73% width) and a stack of summary cards on the right (about 26%), with a 12px gap. The right stack is top-aligned.

## Tabs

- Row of UPPERCASE 10px bold labels in #264A64, 6px 8px padding, 12px apart.
- Active tab: #264A64 background, white text, radius 2px.
- Counts follow in brackets where shown, for example "ACTIVE (25)".
- Page-level tabs (Payment Requests Queue, Contacts, Recipient Alerts) sit above the card, with a 1px rule under the tab row on Contacts. Grid-level tabs (ACTIVE / ALL) sit inside the card above the filters.

## Filter bar

- Filters sit in rows above the grid, boxes of equal width that wrap; each page lists the order.
- Search: input with a magnifier icon and italic placeholder "Search using keywords...", then a "SEARCH" button (white, 1px #264A64 border, #264A64 text, 10px bold uppercase).
- Filter box: 1px #D4D4D4 border, 28px high. Inside: the label in 9px bold UPPERCASE #222222, a thin vertical divider, then the value. No value shows "Any" in italic #9B9C9B. A date range shows "Any - Any". A caret sits at the right edge.
- Selected values show bold, comma-separated, cut with an ellipsis, plus a clear icon (circle x) before the caret.
- Right end of the first row: square icon buttons 28px with a 1px #D4D4D4 border: Export (download arrow), Saved filters (funnel with caret), Refresh (circular arrows). A page that has no export omits that button.

## Grid

- No header background. Header 11px bold #222222, 12px padding, a 1px #E5E5E5 line under it. Long headers wrap onto two lines.
- Sort indicator: a thin arrow (â†‘ ascending, â†“ descending) left of the sorted header.
- Rows: 11px text, about 32px high, 1px #E5E5E5 line between rows, no zebra stripes. Multi-value cells put one value per line.
- Record links use #336A90, no underline. Email addresses in side panels use #336A90 with a dotted underline.
- An empty value shows a dash (-).
- Selected row: #264A64 background, white text.
- Selectable grids have a checkbox column first, and "0 selected" under the grid on the left.
- Item count: bold number plus "items" bottom right, for example "5 items".
- No rows: "No items available" centered, 11px.

## Alert badges

Small tags, 9px semibold, 2px 4px padding, radius 2px, one per line when there are several. Colors follow BR-ALR-02 (background / text):

- Red #F4E3DB / #B50909: SF-425 Review 14+ Days, SF-425 Delinquent 14+ Days, Closeout Past Due, UEI Expired, PmtReq Overdue.
- Blue #E7F6F8 / #2E6276: UEI Exp 120 Days, Full Drawdown 120 Days, Carryover Available, No GMS, No GMO, No PO, No PAO, UEI Exp 60 Days, PAA Active 1+ Year, NCC 90 Days Until Close, New Recipient, PmtReq Needs Routing, and any other alert.
- Yellow #FAF3D1 / #7A591A: SF-425 Review, SF-425 Delinquent, No Drawdown 180+ Days, NCC 30 Days Until Close, PAA Active 45+ Days, UEI Exp 30 Days, PmtReq Pending, PmtReq Due Soon.
- Grey #E9E9E9 / #434343: No Drawdown 90 Days, Closeout Period, NCC Past End Date, PAA Past End Date.
- Green #ECF3EC / #005C0F: Closeout Ready.

## Metric tile

- White box, 1px #D4D4D4 border, no radius, padding 10px, min height 84px.
- Label 11px #6B6B6B on top, value 20px bold #264A64 under it.
- Optional third line in 9px italic #9B9C9B: a trend "â†“ 52,967 (73%) vs. 30 days ago" (arrow up or down) or a share "14% of Active Grants".
- Tiles in a row share the width equally. In a right-side card they sit 2 per row; a single summary tile spans the full width above them.

## Charts

- Donut: ring about 40% thick, 140px across in side cards. Legend to the right with a round dot in the segment color and "LABEL (count)", 10px.
- Some donuts label segments with leader lines instead of a legend ("In Progress 20").
- Hover shows a tooltip with the same label and value; clicking a segment filters the page grid (FR-GEN-06).
- Line chart: light grey horizontal grid lines, month labels such as "Oct '26", round point markers, legend below, a download icon top right.

## Side panel (Contacts)

Clicking a row opens a panel on the right (about 40% width) and the list narrows to about 60%. The panel is a card titled "Assignments" with its own search, export, saved filters and refresh. A close icon (square with x) sits above the panel's top-right corner.

## Formats

- Date and time: M/D/YYYY h:mm AM/PM, for example 9/25/2026 1:57 PM. Report pages that show the zone add it: 10/1/2026 12:53 PM EDT.
- Date only: M/D/YYYY. Period: M/D/YYYY-M/D/YYYY.
- Numbers use thousands separators: 23,893.

