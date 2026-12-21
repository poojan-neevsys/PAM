# PAM UI gaps against the Appian PAM

- Date: 2026-12-20
- How checked: every page was compared from code (client and server) against the records. A visual check of the running demo app (built from main, freshly seeded demo database, signed in as the seeded administrator and payment-approval test users) was done for Shell, Home, Grants, Payment Requests queue and Contacts By Grant only. All other pages were compared from code only.
- Sources, in order: `docs/ui-reference/appian/00-decisions.md`; `docs/ui-reference/appian/01..08-*.md` with their images in `pam-ui-pack/appian-ref/<page>/` (not in the repo); `docs/reference/02_Functional_Requirements.md`, `03_Business_Rules.md`, `08_Validations_Messages_and_Notifications.md`, `10-mpa-settings.md` (same content as the pack's 10_Pick_Lists_and_Settings.md), `docs/reference/lov/*.csv`.
- Where the records do not say, nothing is listed as a gap ("not specified"). Personal names and emails from the Appian images are written as `<name>` / `<email>`.
- File paths in "Ours now" are relative to the repo root or to `src/`.
- Size: S = one component or function, under about 80 changed lines; M = needs splitting before it becomes a story.

## Gap count

| Page | Gaps |
|---|---|
| SHELL — Shell / top bar | 12 |
| HOME — Home | 44 |
| PRQ — Payment Requests queue | 30 |
| GRT — Grants | 23 |
| REC — Recipients | 21 |
| CON — Contacts | 42 |
| RPT — Reports | 62 |
| MGT — Management | 47 |
| ADM — Administration | 2 |
| GDP — Grant Detail | 33 |
| RDP — Recipient Detail | 12 |
| CDP — Contact Detail | 10 |
| PRD — Payment Request Detail (and its dialogs) | 36 |
| EML — Send Email (and its dialogs) | 26 |
| JOB — Daily emails and jobs | 17 |
| **Total** | **417** |

## SHELL — Shell / top bar

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-SHELL-01 | Environment banner | No banner at all: no green "ACF TEST ENVIRONMENT" strip, no yellow "ACF DEVELOPMENT ENVIRONMENT" strip; the top bar starts at the top of the page (00-decisions.md; 01-home.md "Shell": "DECISION: do not build it"). | `src/layout.ts:14-17` `testBannerBlock()` renders `<div class="test-banner">ACF TEST ENVIRONMENT</div>` on every non-production deployment; emitted by `htmlPage` (`:39`), `homeShell` (`:410`), `contactsShell` (`:415`); styled `:680` (8px #008000 strip). | S |
| G-SHELL-02 | Brand (left of top bar) | "ADMINISTRATION FOR CHILDREN & FAMILIES" logo: white wordmark image (small "ADMINISTRATION FOR" line over a large condensed "CHILDREN & FAMILIES" with a script "&"), inset from the left edge by about the page margin (01-home.md "Shell"; home-full.png, nav-contacts-active.png). | `src/layout.ts:24` two plain text spans "ADMINISTRATION FOR" / "CHILDREN &amp; FAMILIES"; `:516-517` 9px bold uppercase text in a 140px box; `:515` top bar has `padding:0 16px 0 0`, so the brand text sits flush on the left edge (x=0). | S |
| G-SHELL-03 | Current top-level item weight | Current section label is **bold** with a white underline: HOME bold on Home (home-full.png, home-menu-payment-requests.png), CONTACTS bold on Contacts (nav-contacts-active.png), GRANTS bold on Grants (nav-hover-contacts.png). Other items regular weight. (Text of 01-home.md says "regular weight"; see Open questions.) | `src/layout.ts:424` `.topnav a.active{font-weight:400;...}` and `:434` `details.active>summary{font-weight:400;...}`: the current item stays regular weight. | S |
| G-SHELL-04 | Current-item underline shape and position | A short white line (about 2px) directly under the label text, as wide as the label (incl. caret on HOME ˅), not at the bottom edge of the bar (home-full.png, nav-contacts-active.png, nav-hover-grants.png). | `src/layout.ts:422` / `:426`: the underline is `border-bottom:2px` on a 48px-high flex item with 12px side padding, so it sits on the bar's bottom edge and spans label + 24px padding. | S |
| G-SHELL-05 | Hover on a top-level item | Hovering a non-current item shows a thin white underline under its label (nav-hover-contacts.png: CONTACTS underlined while GRANTS is current). 02-payment-requests.md / 04-contacts.md also say hovered item turns bold (see Open questions). | `src/layout.ts:422-426`: no `:hover` rule for `.topnav a` or `.topnav summary`; hovering changes nothing. | S |
| G-SHELL-06 | Caret on menu items | Thin chevron "˅" after HOME, REPORTS, MANAGEMENT; turns to "˄" while the menu is open (01-home.md "Shell"; home-full.png, home-menu-payment-requests.png, management-menu.png). | `src/layout.ts:428-429` a solid CSS triangle (4px borders), flipped when open. Flip matches; glyph is a filled triangle, not a chevron. | S |
| G-SHELL-07 | Dropdown item hover | Navy panel under the item; items uppercase white; the hovered item turns **bold** (management-menu.png: ALERT METRICS bold under the cursor; home-caret-menu-on-contacts.png: HOME bold under the cursor while PAYMENT REQUESTS is regular). Current page item is bold (home-menu-payment-requests.png). | `src/layout.ts:436-437`: only `a[aria-current=page]` is bold; no `:hover` rule on `.topnav .menu a`. | S |
| G-SHELL-08 | Section marking for Payment Review Inboxes | PAYMENT REVIEW INBOXES is an item of the MANAGEMENT menu (05-management.md; management-menu.png). On that page MANAGEMENT is the current section; HOME is not. | `src/layout.ts:138` `sectionFor` returns `'payments'` for `/payment-review-inboxes`, and `:280` marks Home > Payment Requests `on` when `section === 'payments'`; so HOME is underlined and PAYMENT REQUESTS bold on the inboxes page, while `:299` also marks MANAGEMENT: two sections underlined. | S |
| G-SHELL-09 | Page chrome (page background vs one big card) | Grey page background; page title "Home"/"Contacts" sits on the grey page; each card is a separate white card with its own shadow (01-home.md "Ours today ... Whole page sits inside one big white card; Appian has a grey page with separate cards"; home-full.png). | `src/layout.ts:523` global `main{background:var(--card-bg);border-radius:8px;box-shadow:...;padding:24px}`: every `htmlPage`/`homeShell` page (Home renders `<main className="home">`, `src/Home.tsx:317`) is wrapped in one large white card, title included. Changing it touches every page using `main`. | M |
| G-SHELL-10 | Data freshness line above every page | Not present on any Appian page: the page title is the first thing under the top bar (home-full.png, nav-contacts-active.png). FR-GEN-07 only asks for a "Last Updated" date on Grant Detail. | `src/layout.ts:166-169` `freshnessLine()` prints `<p class="data-freshness">Data loaded: M/D/YYYY h:mm AM/PM</p>` (text from `src/dataFreshness.ts:31-36`) at the top of `.content` on every page (`:39`, `:410`, `:415`) when `PAM_DATA_LOADED_AT` is set. | S |
| G-SHELL-11 | Reports menu: User Data Metrics | "User Data Metrics sits under Reports" (00-decisions.md, "Top menu"). (Conflicts with management-menu.png, see Open questions.) | `src/layout.ts:234-246` `REPORT_MENU_ITEMS` has 10 report items (Amendment Alerts … SF-425 Alerts); no User Data Metrics item. User Metrics is only under Management (`:293`). | S |
| G-SHELL-12 | User menu: Settings item | User menu holds "name, settings, sign out" (FR-GEN-02). Appian screens show only the grey avatar with initials (menu not captured). | `src/layout.ts:324` "Settings" is a disabled `<span aria-disabled="true">` (opacity .6, `:438`), not a link. | S |

## HOME — Home

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-HOME-01 | Info line under the title | Navy filled info-circle icon, then "The metrics below are based on the **N Grants** that have been assigned to you." ("N Grants" bold, rest regular, small text), with space between it and the title (01-home.md "Page"; home-full.png). | `src/Home.tsx:327` `<p>The metrics below are based on the {assignedCount} Grants assigned to you.</p>`: no icon, nothing bold, text lacks "that have been". | S |
| G-HOME-02 | My Assigned Payment Requests: card title | "My Assigned Payment Requests" with no count (home-full.png, 0 items). (FR-HOME-02 says title shows the count: see Open questions.) | `src/Home.tsx:335` title is `My Assigned Payment Requests (${paymentRequests.length})`. | S |
| G-HOME-03 | Payment Requests grid: empty state | "No items available" centred in the grid body; no item count (01-home.md "Left card 1"; home-full.png). | `src/Home.tsx:150` `<tr><td colSpan={6}>No items available</td></tr>` with no `grid-empty` class, so it is left-aligned, and the shell grid script (`src/layout.ts:369-387`) counts it as a data row: it becomes a selectable row and a "**1** items" line is added under the table. | S |
| G-HOME-04 | "See All" link look | "See All" centred under the grid, dark text with a **dotted** underline (01-home.md; home-full.png). | `src/Home.tsx:364` centred link with solid `textDecoration:'underline'` in link colour #336A90. | S |
| G-HOME-05 | "Add PAM Note to Selected Grants" button look | Right end of the title line; grey #DDDDDD background, dark bold text, no border, square small button (01-home.md "Left card 2"; home-full.png). | `src/Home.tsx:374` `className="btn-secondary"` → `src/layout.ts:575-580`: white background, #005FAA text, 2px #005FAA border, 4px radius, 8px 16px padding; disabled state (`:577`) turns it #6B6B6B. | S |
| G-HOME-06 | My Assigned Grants title rule | One rule under the whole title line, spanning the card width beneath both the title and the button (home-full.png). | `src/Home.tsx:371-372`: the `h2` (with its `border-bottom`, `layout.ts:489`) is a flex item beside the button, so the rule only runs under the title text. | S |
| G-HOME-07 | Filter order per row | Row 1: search box + SEARCH; PORTFOLIO; REGION; GRANT PROGRAM; then Export, Saved filters, Refresh. Row 2: PROGRAM OFFICE; GMM/MGM; BUDGET PERIOD END DATE; PROJECT END DATE. Row 3: NOTE TAG; ALERT (01-home.md "Left card 2"; my-assigned-grants-filters-grid.png). | `src/Home.tsx:383-398` Row 1: search, Portfolio, Region, Grant Program, **Program Office**, icons; forced break (`:393`); Row 2: GMM/MGM, Budget Period End Date, Project Period End Date, Note Tag, Alert (5 boxes; no third row). | S |
| G-HOME-08 | Filter row layout (column grid) | 4 equal-width boxes per row aligned in columns, row 1's 4th column followed by the three icon buttons; rows 2–3 left-aligned into the same columns (01-home.md; my-assigned-grants-filters-grid.png). | `src/Home.tsx:376` flex-wrap form with 6px gap; boxes `flex:1 1 180px` (`src/gridControls.tsx:32`), search `flex:1 1 240px` (`gridControls.tsx:161`); icons `marginLeft:auto` (`Home.tsx:388`): boxes do not line up in columns, widths vary per row. | S |
| G-HOME-09 | Project end date filter label | "PROJECT END DATE" (01-home.md; my-assigned-grants-filters-grid.png). | `src/Home.tsx:396` label "Project Period End Date" (shown as "PROJECT PERIOD END DATE"). | S |
| G-HOME-10 | Keyword search box look | Bordered input with a magnifier (search) icon, italic grey placeholder "Search using keywords..."; then a separate SEARCH button outside the input (white, navy border and navy text, uppercase) (01-home.md; my-assigned-grants-filters-grid.png). | `src/gridControls.tsx:159-179`: icon is U+2315 "⌕" (not a magnifier); placeholder not italic (`:170` no `fontStyle`); SEARCH button sits inside the same bordered box (`:161`, `:172-177`). | S |
| G-HOME-11 | Icon buttons look | Three square buttons with light grey border, white, navy icons: Export = download arrow onto tray; Saved filters = funnel followed by a small caret; Refresh = circular arrows (01-home.md; my-assigned-grants-filters-grid.png). | `src/Home.tsx:389-391` use `btn-secondary` (global button style `layout.ts:575-580`: 2px #005FAA border, 4px radius, 8px×16px padding) with glyphs "⤓", "⏷" (triangle, no funnel), "⟳". The shared 28px square `FilterIconButtons` (`src/gridControls.tsx:186-230`) is not used. | S |
| G-HOME-12 | Saved filters button behaviour | Funnel button with caret holds the saved-filter actions (no separate links on the page): menu Clear Filters, Save Filters As…, Manage My Filters; saved filters belong to the Home "My Assigned Grants" grid (01-home.md; FR-FLT-01). | `src/Home.tsx:390` plain link to `/saved-filters` with no grid key; that page (`src/SavedFilters.tsx:37-45`, `src/routes/savedFilters.ts:19`) lists "My saved filters for Contacts - By Grant" with "Back to Contacts - By Grant". No Save Filters As / Clear Filters for Home. | M |
| G-HOME-13 | Refresh keeps filters | Refresh reloads the grid without losing filters (FR-GRID-06). | `src/Home.tsx:557` refresh sets `window.location.href='/home'`: all filters, sort and Load More counts are dropped. | S |
| G-HOME-14 | Filters apply on selection | No Apply button; picking a value applies at once and the box updates (01-home.md "Filter dropdown (open)"). | `src/gridControls.tsx:128-134` plain `<select>` with no change handler; `HOME_SCRIPT` (`src/Home.tsx:556-565`) has none either. A picked value only applies when SEARCH is pressed (the only submit, `gridControls.tsx:172`). Only the clear icon submits (`gridControls.tsx:56`). | S |
| G-HOME-15 | Filter dropdown look (open) | Custom panel directly under the box, left-aligned, at least box width, wider for long values (Grant Program ≈2.5× box). Rows ≈28px, 12px text, each with a faint grey checkmark; hover = light grey row with thin border; selected = navy background, white text, white check; ≈11 rows then thin scrollbar (01-home.md; filter-portfolio.png, filter-region.png, filter-program-office.png, filter-grant-program.png, filter-alert-multiselect.png). | `src/gridControls.tsx:128-134`: single-value filters on Home are native `<select>` elements (OS drop list, no checkmarks, no navy selected rows). | M |
| G-HOME-16 | "All" entry in filter lists | Lists contain only the values; empty state shows italic "Any" in the box (filter-gmm-mgm.png: GMM, MGM only). | `src/gridControls.tsx:130` every single-select list starts with an `<option value="">All</option>`. | S |
| G-HOME-17 | Multi-select | Several values can be picked; box shows them bold, comma-separated, cut with "..." ("Carryover Available, Clos..."), then circle-x clear icon, then caret (01-home.md "Filter box (closed)"; filter-alert-multiselect.png; my-assigned-grants-filters-grid.png). | `src/Home.tsx:384-398` every `GridFilterSelect` is single-value (no `multiple`); `HomeFilters` holds one string per filter (`src/Home.tsx:24-36`). | S |
| G-HOME-18 | Server rule: several values per filter | Values inside one filter combine with OR, filters with AND (FR-GRID-02). | `src/routes/home.ts:21-26` reads one value per filter (`searchParams.get`); `:51-60` single equality per filter. | S |
| G-HOME-19 | Search box inside the dropdown | Search input with magnifier and italic placeholder "Search", navy focus border, at the top of long lists: GRANT PROGRAM, PROGRAM OFFICE, NOTE TAG, ALERT. No search box on PORTFOLIO, REGION, GMM/MGM (filter-grant-program.png, filter-program-office.png, filter-note-tag.png, filter-alert-multiselect.png vs filter-portfolio.png, filter-region.png, filter-gmm-mgm.png). | Home passes no `search` prop (`src/Home.tsx:384-398`), so no list has a search box; where used, placeholder is "Search <Label>" (`src/gridControls.tsx:99`, `:124`). | S |
| G-HOME-20 | Filter value source | Every list shows the full value list even when the user has 0 assigned grants (home-full.png user has 0 grants; Region 1–10, 11 program offices, full grant program list all shown). | `src/Home.tsx:384-398` options built from `allGrants` (the user's assigned grants) via `uniq(...)`; Alert from `alertTypes` (`:245`). A user with no grants gets empty lists. | S |
| G-HOME-21 | PORTFOLIO values | "FPR - FAMILY PROTECTION & RESILIENCE", "SR - SCHOOL READINESS" (acronym - name, uppercase) (01-home.md; filter-portfolio.png). Format matches `lov/portfolios.csv` `full_name`. | `src/Home.tsx:384` raw `grant_record.portfolio` text as both value and label. | S |
| G-HOME-22 | REGION values and order | Region 1, Region 2, … Region 10 in numeric order (01-home.md; filter-region.png; `lov/regions.csv`). | `src/Home.tsx:385` raw region values sorted with `localeCompare` (`:193`), so "Region 10" sorts before "Region 2". | S |
| G-HOME-23 | PROGRAM OFFICE values | ANA - NATIVE AMERICANS; CB - CHILDREN'S BUREAU; ECD - EARLY CHILDHOOD DEVELOPMENT; FYSB - FAMILY AND YOUTH SERVICES; OCC - CHILD CARE; OCS - COMMUNITY SERVICES; OCSS - CHILD SUPPORT SERVICES; OFA - OFFICE OF FAMILY ASSISTANCE; OFVPS - FAMILY VIOLENCE PREVENTION AND SERVICES; OHS - HEAD START; OHSEPR - OFFICE OF HUMAN SERVICES EMERGENCY PREPAREDNESS AND RESPONSE (in this order) (01-home.md; filter-program-office.png; `lov/program-offices.csv` `full_name`). | `src/Home.tsx:387` raw `program_office` text (name only, e.g. "CHILD CARE"), alphabetical by name. | S |
| G-HOME-24 | GRANT PROGRAM values | "CODE - NAME" uppercase, alphabetical by code: AABD - AGED, AID TO THE BLIND AND TO THE TOTALLY AND PERMANENTLY DISABLED; ADPTASST - ADOPTION ASSISTANCE; AE - COMMUNITY-BASED ABSTINENCE EDUCATION PROGRAM; AEGP - …; AH - HEAD START; … full list `lov/grant-programs.csv` (01-home.md; filter-grant-program.png). | `src/Home.tsx:386` only the programs on the user's grants (see G-HOME-20); label is the raw stored value. | S |
| G-HOME-25 | GMM/MGM values | GMM, MGM (01-home.md; filter-gmm-mgm.png; `lov/gs-modules.csv`). | `src/Home.tsx:394` options are `g.gmo` = GMO person names (`src/stores/grants.ts:121`, `:138`), not GS module. | S |
| G-HOME-26 | Server rule: GMM/MGM filter | Filters on the grant's GrantSolutions module (the GMM/MGM column). | `src/routes/home.ts:56` matches `g.gmo` (GMO names) instead of `g.gsModule`. | S |
| G-HOME-27 | NOTE TAG values | Title case: Amendment, Carryover, Closeout, Contact, Do Not Pay, FFR, New Grant - Establishment, Other, Payment, Payment Restriction, Payment Restriction Lifted, … (list continues) (01-home.md; filter-note-tag.png). | `src/Home.tsx:397` only tags already used on the user's grants (`grant_note.tag`, `src/stores/grants.ts:122`). | S |
| G-HOME-28 | ALERT values and order | Title case, in this order: Carryover Available, Closeout Past Due, Closeout Ready, Closeout Period, Full Drawdown 120 Days, No Drawdown 180+ Days, No Drawdown 120 Days, No Drawdown 90 Days, NCC Past End Date, NCC 30 Days Until Close, NCC 90 Days Until Close, … (filter-alert-multiselect.png; 01-home.md). | `src/Home.tsx:245` / `:398` alerts present on the user's grants, sorted alphabetically (`localeCompare`, `:193`). | S |
| G-HOME-29 | Date range filters (closed and open) | BUDGET PERIOD END DATE and PROJECT END DATE: one box showing italic "Any - Any"; opens one panel with two calendars FROM (left) / TO (right): input "FROM \| mm/dd/yyyy" / "TO \| mm/dd/yyyy" (small bold uppercase label, italic grey placeholder); ‹ month dropdown, year dropdown ›; header SUN MON TUE WED THU FRI SAT; 6-week grid, other-month days faint grey, today in a light grey box; footer "TODAY" left, "CLEAR" right (navy small uppercase) (01-home.md "Date range filter"; filter-date-range-calendar.png). | `src/Home.tsx:395-396` single-value `GridFilterSelect` listing every distinct end date of the user's grants (raw ISO values, with "All"). | M |
| G-HOME-30 | Server rule: date range | Grants whose end date is between FROM and TO (either side optional). | `src/routes/home.ts:57-58` exact string equality `g.budgetPeriodEnd === filters.budgetEnd` / `g.projectPeriodEnd === filters.projectEnd`. | S |
| G-HOME-31 | Select-all checkbox in grid header | Header row starts with a checkbox (select all) before FAIN (01-home.md; my-assigned-grants-filters-grid.png). | `src/Home.tsx:404` header cell holds only visually-hidden "Select" text; no checkbox. | S |
| G-HOME-32 | Default sort | Project Period End Date, descending (01-home.md; home-full.png). (FR-HOME-05 says FAIN: see Open questions.) | `src/routes/home.ts:29-31` default `'fain'` ascending; `src/Home.tsx:211-212` same default. | S |
| G-HOME-33 | Sort indicator | Thin arrow placed left of the sorted header's label ("↓ Project Period End Date") (01-home.md; my-assigned-grants-filters-grid.png). | `src/Home.tsx:406-408` sets only `aria-sort`; no arrow is drawn (no `[aria-sort]` CSS in `src/layout.ts`). | S |
| G-HOME-34 | My Assigned Grants empty state | "No items available" centred (01-home.md; home-full.png). | `src/Home.tsx:414` `<tr><td colSpan={9}>No items available</td></tr>` without `grid-empty`: left-aligned, and the shell script (`src/layout.ts:369-387`) treats it as a data row and adds "**1** items" under the table. | S |
| G-HOME-35 | Grid footer | Light grey footer bar under the grid with "0 selected" at the bottom-left; nothing else (01-home.md; home-full.png). | `src/Home.tsx:449` `<p role="status">0 selected</p>` as a plain paragraph after the pager text and Load More; no grey bar. | S |
| G-HOME-36 | Extra count texts under the grid | None shown (only the "0 selected" footer) (home-full.png). | `src/Home.tsx:438` pager text `pageRangeLabel` ("1 - 20 of N", or "0 of 0" when empty, `src/Pager.tsx:47-50`), plus the shell script adds "**N** items" after the table (`src/layout.ts:381-387`). | S |
| G-HOME-37 | Alert charts on Home | Left column has only two cards: My Assigned Payment Requests and My Assigned Grants (01-home.md "Page"; home-full.png). No charts on Home in any record (FR-HOME-01..07). | `src/Home.tsx:485` renders `<AlertCharts items={chartItems} />` (donut/bar "Alert Charts") under the grants card; chart data built `:246-266`. | S |
| G-HOME-38 | Column widths | Left column about 70%, right about 28%, small gap (01-home.md "Page"; home-full.png). | `src/Home.tsx:328-329`, `:488` inline `flex:3` / `flex:1` (75/25) with `gap:24`, right column `minWidth:220`. | S |
| G-HOME-39 | Quick Links external-link icon | GrantSolutions, PMS, Grants.gov, SAM.gov, USASpending.gov; navy links, each followed by an external-link icon (box with arrow); one per line (01-home.md "Right column"; home-full.png). | `src/Home.tsx:494` `ExternalLink` (`src/RecordLinks.tsx:12-14`) renders only the text link; no icon. | S |
| G-HOME-40 | Alert card icons | Large navy solid icons: Drawdowns = banknote; Amendments (PAA) = document with "$"; SF-425s = document with lines; UEIs = ID card (01-home.md; alert-cards-drawdown-paa.png, alert-cards-paa-sf425-uei.png). | `src/Home.tsx:95-100` text glyphs "$", "✎", "§", "#" (and "⚑", "↻", "✓" for optional cards) drawn inside an outlined circle SVG (`:504-507`). | S |
| G-HOME-41 | Alert card left part text | Centred: area name bold navy about 20px (Amendments (PAA) wraps to two lines); then the count big bold on its own line; then "Grants with Alerts" regular on the next line (01-home.md; alert-cards-drawdown-paa.png). | `src/Home.tsx:508` name 18px bold; `:510` count and "Grants with Alerts" on one line (`<strong 20px>{total}</strong> Grants with Alerts`). | S |
| G-HOME-42 | "Level: Grant" line | Not on any card (alert-cards-drawdown-paa.png, alert-cards-paa-sf425-uei.png). | `src/Home.tsx:512` prints `countLevelLabel` ("Level: Grant") on Drawdowns and SF-425s (`level: 'grant'`, `:95`, `:97`; text `src/grantMetricTiles.ts:26-28`). | S |
| G-HOME-43 | Sub-count rows look | Four rows: count bold dark (#222-ish, not link colour) and the label regular dark on the line under it (alert-cards-drawdown-paa.png). Clicking a sub-count filters My Assigned Grants (00-decisions.md). | `src/Home.tsx:523` the whole count+label is an `<a>` in link colour #336A90 (`layout.ts:508`). Click target matches; colour does not. | S |
| G-HOME-44 | UEIs card items | UEI Expired; UEI Exp 120 Days; UEI Exp 60 Days; UEI Exp 30 Days (in this order) (01-home.md; alert-cards-paa-sf425-uei.png). | `src/Home.tsx:98` items `['UEI Exp 120 Days', 'UEI Expired']`: two rows, wrong order, 60/30 Days missing. | S |

## PRQ — Payment Requests queue

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-PRQ-01 | Page shell | Title "Payment Requests Queue" and the tab row sit on the grey page; only the grid area is one white card under the tabs (02-payment-requests.md "Page"; queue-active-full.png). | `layout.ts:523` gives every `<main>` a white card (8px radius, shadow, 24px padding); the queue renders inside `<main>` (`PaymentRequestsQueue.tsx:554`), so title, tabs and the inner card all sit in one big white box. | S |
| G-PRQ-02 | DUE SOON tab | Tabs in order ACTIVE, NEEDS ROUTING, OVERDUE, DUE SOON, ARCHIVE; "DUE SOON (n)" shown only when at least one request is due soon (02-payment-requests.md "Page"; FR-MPA-03). | `PaymentRequestsQueue.tsx:152-157` lists only Active, Needs Routing, Overdue, Archive; Due Soon is never offered (comment at 150-151 says it was dropped on purpose). | S |
| G-PRQ-03 | Due Soon card title | "Due Soon Payment Requests" (02-payment-requests.md: card title follows the tab, "Due Soon ..."). | `PaymentRequestsQueue.tsx:164` "Due in 1 Day Payment Requests". | S |
| G-PRQ-04 | Filter grid layout | Active / Needs Routing / Overdue: 5 equal boxes per row (row 1: search box + SEARCH, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, then the two icon buttons; row 2: RECIPIENT, GMM/MGM, GMS, GMO, ALERT). Archive: row 1 search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, RECIPIENT, GMM/MGM (7 equal slots) + icons; row 2 GMS, GMO, ALERT, DECISION, DECISION BY, DECISION ON (02-payment-requests.md "Filters"; queue-active-header-filters.png; 06_Payment_Requests_Queue_Archive.png). | `PaymentRequestsQueue.tsx:487-493` is a 6-column grid + icon column: non-archive rows leave column 6 empty (boxes are 1/6 wide, not 1/5); on Archive row 1 has 7 auto items in 6 columns, so GMM/MGM wraps to a new line under SEARCH (icon group pinned to column 7 row 1, `gridControls.tsx:186-188`). | S |
| G-PRQ-05 | Export icon | "NO Export button on this page"; row 1 ends with Saved filters (funnel with caret) and Refresh only (02-payment-requests.md; queue-active-full.png). | `PaymentRequestsQueue.tsx:594-600` passes `exportHref`, so a download icon is drawn before Saved filters (export route `routes/payments.ts:36-60`). | S |
| G-PRQ-06 | Filter / Clear Filters buttons | No Apply/Filter button and no Clear Filters link (02-payment-requests.md "Filters apply on selection (no Apply button)"; screenshots show none). | `PaymentRequestsQueue.tsx:627-630` renders a "Filter" submit button and a "Clear Filters" link at the end of row 2. | S |
| G-PRQ-07 | Filter apply behavior | Picking/unpicking a value applies the filter at once (02-payment-requests.md). | `gridControls.tsx:68` (FILTER_UPDATE_SCRIPT) only rewrites the box text on checkbox change; the grid changes only after the user presses Filter/SEARCH (form submit, `PaymentRequestsQueue.tsx:757-763`). Only the clear icon auto-submits (`gridControls.tsx:56`). | S |
| G-PRQ-08 | Keyword SEARCH | "Search using keywords..." + SEARCH narrows the grid (02-payment-requests.md; FR-GRID-01). | `routes/payments.ts:70-74` builds `filters` without `keyword`, so `filters.keyword` is always empty and `applyQueueFilters` (`PaymentRequestsQueue.tsx:294-301`) never filters; the typed text is also lost from the box on reload (`PaymentRequestsQueue.tsx:578`). | S |
| G-PRQ-09 | Search box look | Magnifier icon, italic grey placeholder "Search using keywords...", SEARCH button with navy border (queue-active-full.png). | `gridControls.tsx:162` uses the text glyph "⌕"; placeholder is not italic (`gridControls.tsx:170` style has no fontStyle). | S |
| G-PRQ-10 | Dropdown option rows | Each option has a faint grey check mark at the left; hover row light grey with a border; picked rows navy (02-payment-requests.md "Dropdown look"; filter-alert-payment.png, filter-region.png). | `gridControls.tsx:102-107` draws a native checkbox + label per option (`.pam-filter-option`, line 50); no hover box, no navy picked row. | S |
| G-PRQ-11 | Dropdown search box | Search box (magnifier + placeholder "Search") only on long lists (GMS, GMO); short lists (PORTFOLIO, REGION, ALERT) have none (filter-gms-people.png vs filter-portfolio.png, filter-region.png, filter-alert-payment.png). | `gridControls.tsx:95-100` puts a search input with placeholder "Search <Label>" (e.g. "Search Portfolio") on every multi-select. | S |
| G-PRQ-12 | PORTFOLIO values | "FPR - FAMILY PROTECTION & RESILIENCE"; "SR - SCHOOL READINESS" (acronym - name) (filter-portfolio.png). | `seed.ts:751` loads `portfolios.csv` column `name` ("FAMILY PROTECTION & RESILIENCE"), shown as is (`PaymentRequestsQueue.tsx:579`). Label column `full_name` exists in the CSV. | S |
| G-PRQ-13 | REGION order | Region 1, Region 2, ... Region 10 (filter-region.png). | `PaymentRequestsQueue.tsx:422-426` `options()` sorts with plain `localeCompare` → Region 1, Region 10, Region 2, ... | S |
| G-PRQ-14 | ALERT values order | PmtReq Needs Routing; PmtReq Overdue; PmtReq Due Soon; PmtReq Pending (02-payment-requests.md; filter-alert-payment.png). | Values are right (`routes/grantHelpers.ts:239`) but `options()` re-sorts them alphabetically (`PaymentRequestsQueue.tsx:424`): Due Soon, Needs Routing, Overdue, Pending. | S |
| G-PRQ-15 | Saved filters icon | Funnel icon with a small caret (menu button) (02-payment-requests.md "Saved filters (funnel with caret)"; queue-active-full.png). | `gridControls.tsx:214-221` funnel SVG without caret; it is a plain link to the `/saved-filters` page (`PaymentRequestsQueue.tsx:598`). | S |
| G-PRQ-16 | Received column header | "Received Date" (02-payment-requests.md "Grid"; all PRQ PNGs). | `PaymentRequestsQueue.tsx:350` label "Received" (also the export header, `:467`). | S |
| G-PRQ-17 | Received Date value | Date and time received, "8/27/2026 12:20 PM" (queue-active-full.png). | `stores/payments.ts:166` passes `receivedAt.slice(0, 10)` (date only); `formatEtDateTime` (`PaymentRequestsQueue.tsx:234-235`) then prints "8/27/2026 12:00 AM ET" for every row. Sorting by Received Date also loses the time. | S |
| G-PRQ-18 | Date-time suffix | "M/D/YYYY h:mm AM/PM" with no zone text: "8/27/2026 12:20 PM", "12/18/2026 8:00 PM" (02-payment-requests.md; queue-needs-routing.png). | `PaymentRequestsQueue.tsx:248` appends " ET" ("12/18/2026 8:00 PM ET") to Received, Due and Decision On. | S |
| G-PRQ-19 | Empty FAIN cell | FAIN cell is empty when the request has no grant (02-payment-requests.md "FAIN: link. Empty when..."; queue-active-full.png rows PA-...34/37/39). | `PaymentRequestsQueue.tsx:434` shows "–"; `layout.ts:374` would also fill an empty cell with "–". | S |
| G-PRQ-20 | Empty Owner(s) text | "-" (hyphen) when no owner (02-payment-requests.md "Owner(s)... '-' when none"); Recipient uses "–". | `PaymentRequestsQueue.tsx:449, 682` use `GRID_EMPTY_DASH` "–" (en dash, `:104`). | S |
| G-PRQ-21 | Owner(s) fallback | Owner(s) lists the routed owner emails, one per line; "-" when none (02-payment-requests.md). | `stores/payments.ts:164` falls back to the GMS/GMO **names** of the grant when no owner email is stored, so a routed request with no owners shows names, not "-". | S |
| G-PRQ-22 | Default sort per tab | Active: oldest Received Date first (queue-active-full.png rows 8/27 → 9/25); Needs Routing: ascending with arrow shown (queue-needs-routing.png); Archive: Received Date descending, "↓" shown (06_Payment_Requests_Queue_Archive.png; 03-06-payment-requests-queue.md "Default sort: Received Date, descending"). | `stores/payments.ts:192` `ORDER BY RECEIVED_AT DESC` for every tab; with no `order` param the queue keeps that order (`PaymentRequestsQueue.tsx:386-387`), so Active / Needs Routing show newest first. | S |
| G-PRQ-23 | Default sort indicator | The default-sorted column shows its thin arrow on first load (queue-needs-routing.png "↑"; 06 png "↓"). | `PaymentRequestsQueue.tsx:640, 653` shows an arrow only after a header link was clicked (`sort` undefined by default). | S |
| G-PRQ-24 | Sort arrow position | Arrow sits at the right edge of the sorted header cell (sort-header-received-date.png; arrow lands just left of the next header in queue-needs-routing.png). | `PaymentRequestsQueue.tsx:653` puts " ↑/↓" right after the label text. | S |
| G-PRQ-25 | Header hover | Hovering a sortable header shows a light grey box (border) around the header cell with the sort arrow at its right edge (02-payment-requests.md "Sorting"; sort-header-received-date.png). | No hover style: `layout.ts:534-537` styles `button.sort-button` and forces transparent hover; the queue's headers are `<a class="sort-button">` (`PaymentRequestsQueue.tsx:650`). | S |
| G-PRQ-26 | Grid footer | Light grey bar under the grid, bold count + "items" at the bottom right ("6 items") (02-payment-requests.md "Footer"; queue-needs-routing.png). | `PaymentRequestsQueue.tsx:698` plain right-aligned `<p class="grid-count">` (no grey bar, `layout.ts:548`), followed by a `Pager` with « ‹ › » links and a "Rows per page" select (`:700-713`, `Pager.tsx:147-166`). | S |
| G-PRQ-27 | DECISION ON filter (Archive) | Date range box "DECISION ON | Any - Any" (06_Payment_Requests_Queue_Archive.png; 03-06-payment-requests-queue.md "DECISION ON (range)"; FR-RPT-08 "date range, inclusive"). | `PaymentRequestsQueue.tsx:617-624` multi-select listing each distinct decision date-time of the rows. | S |
| G-PRQ-28 | DECISION filter values (Archive) | Approved, Rejected, Return of Funds, Cancelled (03-06-payment-requests-queue.md; `lov/payment-request-decisions.csv`). | `PaymentRequestsQueue.tsx:615` takes values from the rows on screen (missing values when no row has them), sorted alphabetically. | S |
| G-PRQ-29 | Due Soon rule (server) | Due Soon = undecided and due before the same clock time on the next business day, business days Mon-Fri on the ET calendar (BR-MPA-04; 00-decisions.md). | `paymentRequestAlerts.ts:43-49` steps days and checks weekend with `getUTCDay()`; between 7/8 PM ET Friday and midnight ET the UTC day is Saturday, so the window ends Sunday evening ET and a request due Monday 8:00 PM ET gets "PmtReq Pending" instead of "PmtReq Due Soon". | S |
| G-PRQ-30 | Holiday setting (server) | Business days Mon-Fri, no holidays; "holiday setting built but off" (00-decisions.md D-003; `10-mpa-settings.md` `pam.mpa.excludeHolidays`, off). | No setting and no holiday calendar: `mpaRouting/dueTime.ts:1-2, 18-20` and `paymentRequestAlerts.ts:41-42` hard-code Mon-Fri. | M |

## GRT — Grants

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-GRT-01 | Page shell / cards | Title "Grants" and info line on the grey page; separate white cards for the tiles, "Grant Obligation Period Breakdown" and "All Grants" (03-grants.md "Ours vs Appian: Appian uses separate cards on the grey page"; grants-full.png). | `contactsByGrant/page.tsx:82` wraps everything in `<main>` which `layout.ts:523` draws as one white card; the obligation section (`ObligationPeriodChart.tsx:30`) and "All Grants" section (`page.tsx:186`) are plain sections, not cards. | S |
| G-GRT-02 | Info line icon | Info-circle icon + "The metrics below are based on active grants. Hover over the data visualizations to view tooltips containing labels and their associated values." (03-grants.md; grants-full.png). | `contactsByGrant/page.tsx:114` plain `<p>` with the right text but no info icon. | S |
| G-GRT-03 | Metric tiles container | One white card holding 5 equal tiles, each with a thin grey border (03-grants.md "Metric tiles (one white card, ...)"). | `GrantMetricTilesView.tsx:15-16` a bare `<ul>` grid of tiles, no surrounding card. | S |
| G-GRT-04 | "Level: Grant" line | No "Level: Grant" text in any tile ("ours shows it; remove", 03-grants.md). | `GrantMetricTilesView.tsx:8, 22` adds "Level: Grant" under the Drawdown and SF-425 tiles (`grantMetricTiles.ts:26-28`). | S |
| G-GRT-05 | Trend line format | "↓ 52,789 (73%) vs. 30 days ago": arrow, count, percent in brackets with no sign (03-grants.md; grants-full.png). | `metricTrends.ts:68-72` writes the sign inside the brackets: "↓ 52,789 (−73%) vs. 30 days ago". | S |
| G-GRT-06 | Filter grid layout | 4 equal boxes per row; search box wider in row 1; icons Export, Saved filters, Refresh at the end of row 1. Row 1: search + SEARCH, PORTFOLIO, REGION, GRANT PROGRAM; Row 2: PROGRAM OFFICE, RECIPIENT, GMM/MGM, STATUS; Row 3: PROJECT END DATE, GMS, GMO, PO; Row 4: PAO, NOTE TAG, TASK STATUS, ALERT (03-grants.md; grants-full.png). | `contactsByGrant/filterForm.tsx:22, 109-136` one flex-wrap row: boxes are `flex:1 1 180px` (`gridControls.tsx:32`), rows break wherever width runs out and the icons land after ALERT at the end of the last line ("filter rows overflow", 03-grants.md). | S |
| G-GRT-07 | PROJECT END DATE control | One filter box "PROJECT END DATE | Any - Any" with caret, same look as the others (grants-full.png). | `contactsByGrant/filterForm.tsx:9-19` a fieldset with legend and two native date inputs "From" / "To". | S |
| G-GRT-08 | STATUS default text | STATUS shows "Open, Pending, Re-opened" in bold with the clear icon (grants-full.png; 03-grants.md). | `contactsByGrant/filterForm.tsx:122` shows `GRANT_STATUS_DEFAULTS` = "Open, Pending, Reopened" (`stores/grantModel.ts:97`). | S |
| G-GRT-09 | Save Filters As / Manage My Filters | None on the page (03-grants.md "No 'Save Filters As' / 'Manage My Filters' links"). | `contactsByGrant/filterForm.tsx:95-105` renders both links above the filters (`page.tsx:144-145` passes them). | S |
| G-GRT-10 | Saved-filter chips row | No "Filters" row of saved-filter chips above the search box (grants-full.png; saved filters live behind the funnel icon). | `contactsByGrant/filterForm.tsx:74-92` shows a "Filters" row with one chip per saved filter "(applied)". | S |
| G-GRT-11 | Apply / Clear buttons | No Apply button (03-grants.md "no Apply button"); no Clear Filters button in the capture. | `contactsByGrant/filterForm.tsx:139-140` "Apply Filters" button and "Clear Filters" link under the filters. | S |
| G-GRT-12 | Filter apply behavior | A picked value applies at once (no Apply button, 03-grants.md; same control as 02-payment-requests.md "Filters apply on selection"). | Checkbox change only updates the box text (`gridControls.tsx:68`); the grid changes after "Apply Filters"/SEARCH submit. | S |
| G-GRT-13 | "View 0 selected" | No "View 0 selected" button (03-grants.md). | `contactsByGrant/page.tsx:151-155` renders it when the assignment-edit switch is on. | S |
| G-GRT-14 | Grid caption | No caption above the grid header (grants-full.png). | `contactsByGrant/grid.tsx:103` `<caption>Grants</caption>`, shown as grey text (`layout.ts:530`). | S |
| G-GRT-15 | Default sort indicator | Default sort FAIN ascending, thin up arrow right after the FAIN header, before Alerts (03-grants.md; grants-full.png). | Rows are ordered by FAIN (`stores/grants.ts:418, 426`) but `contactsByGrant/grid.tsx:108` header is plain "FAIN" with no arrow. | S |
| G-GRT-16 | Header click sort | Headers are sortable (hover box with arrow, click asc/desc) as on the queue (02-payment-requests.md "Sorting"; FR-GRID-04). | `contactsByGrant/grid.tsx:107-111` plain `<th>` text, no sort links; SQL order is fixed `ORDER BY g.fain, g.id` (`stores/grants.ts:418, 426`). | M |
| G-GRT-17 | Project Period value | "3/1/2021-2/28/2027" (start-end, M/D/YYYY) (03-grants.md; grants-full.png). | `contactsByGrant/grid.tsx:58` shows only `projectPeriodEnd` as stored (no start, no date formatting). | S |
| G-GRT-18 | Status value case | Uppercase "OPEN" (03-grants.md; grants-full.png). | `stores/grants.ts:451` `grantStatusValue` gives "Open"; `contactsByGrant/grid.tsx:60` prints it as is. | S |
| G-GRT-19 | Dropdown option rows | Faint grey check per row, light grey hover row with border, navy picked rows (02-payment-requests.md "Dropdown look", same control). | Native checkboxes (`gridControls.tsx:102-107`). Same fix as G-PRQ-10. | S |
| G-GRT-20 | Dropdown search box | Search box only on long people lists (GMS, GMO, PO, PAO), placeholder "Search" with magnifier (filter-gms-people.png). | Every multi-select gets "Search <Label>" (`gridControls.tsx:95-100`); the `search` flag in `filters.tsx:46-49` is ignored for multi-selects. Same fix as G-PRQ-11. | S |
| G-GRT-21 | Saved filters icon | Funnel with caret (grants-full.png). | Funnel without caret, link to `/saved-filters` (`gridControls.tsx:214-221`; `filterForm.tsx:133`). Same fix as G-PRQ-15. | S |
| G-GRT-22 | Filter box label/value spacing (seen in the running app) | Label, then a thin "|" divider with space each side, then italic grey "Any": "PORTFOLIO | Any" (grants-full.png). | In the browser the label runs straight into the value with no divider or gap: "PORTFOLIOAny", "STATUSOpen, Pending, Re-open..." (shared box `gridControls.tsx:32-46`; same on Home, queue and Contacts). | S |
| G-GRT-23 | Clear icon on empty filters (seen in the running app) | Circle-x clear icon only when a value is picked; an empty box shows only the caret (grants-full.png: only STATUS has the x). | In the browser every empty box shows the grey circle-x before the caret (shared box `gridControls.tsx:84-92`; same on Contacts). | S |

## REC — Recipients

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-REC-01 | Page shell | Title and info line on the grey page; tiles card, two donut cards and the "All Recipients" card are separate white cards (08_Recipients_Active.png). | `RecipientGridView.tsx:74` `<main className="recipients-page">` drawn as one white card (`layout.ts:523`), everything nested inside it. | S |
| G-REC-02 | Tiles container | The two tiles (Total Recipients, Average Grants per Recipient) sit inside one white card strip (08_Recipients_Active.png). | `RecipientMetricsView.tsx:98` bare `<ul>` of two tiles, no card. | S |
| G-REC-03 | Total Recipients number | Thousands separator: "3,505" (08_Recipients_Active.png). | `RecipientMetricsView.tsx:101` prints `metrics.total` raw (3505). | S |
| G-REC-04 | UEI donut colors | UEIs Expiring in 120 Days #507847, in 60 Days #82C272, in 30 Days #00A88F, UEI Expired #0087AC (08-09-recipients.md; donut in 08 png shows dark green / teal / blue). | `RecipientMetricsView.tsx:7, 35` uses the generic palette '#1f6feb', '#2da44e', '#d29922', '#cf222e' for both donuts. | S |
| G-REC-05 | UEI legend labels | "UEIs Expiring in 120 Days", "UEIs Expiring in 60 Days", "UEIs Expiring in 30 Days", "UEI Expired" (08-09-recipients.md). | `recipientMetrics.ts:8` "Expiring 120 Days", "Expiring 60 Days", "Expiring 30 Days", "Expired", forced to UPPERCASE by `RecipientMetricsView.tsx:77`. | S |
| G-REC-06 | Donut click filters grid | Clicking a segment filters the grid on the page (e.g. "UEI Expired" → recipients with that alert); clicking again clears (FR-GEN-06 AC1; screens do not show it). | `RecipientMetricsView.tsx:35-62` segments carry only a `<title>` tooltip; no link or filter. | S |
| G-REC-07 | Filter grid layout | 5 equal boxes per row. Row 1: search + SEARCH, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, then icons; Row 2: STATE/TERRITORY, BUSINESS TYPE, NOTE TAG, TASK STATUS, ALERT (08/09 png; 08-09-recipients.md). | `RecipientGridView.tsx:50, 102-125` one flex-wrap row, boxes `flex:1 1 180px`; rows break by width and the icons follow ALERT. | S |
| G-REC-08 | Export icon on ALL tab | Export (download) icon only on the ACTIVE tab; ALL tab shows Saved filters and Refresh only (09_Recipients_All.png; 08-09-recipients.md "Export (ACTIVE tab only)"). | `RecipientGridView.tsx:118-124` always passes `exportHref`, so ALL also has Export (`routes/recipients.ts:133-162` exports either tab). | S |
| G-REC-09 | Apply / Clear buttons | No Apply button and no Clear Filters link (08/09 png). | `RecipientGridView.tsx:127-128` "Apply Filters" button and "Clear Filters" link. | S |
| G-REC-10 | Filter apply behavior | A picked value applies at once (same filter control as 02-payment-requests.md). | Checkbox change only updates the box text (`gridControls.tsx:68`); grid changes on submit. Same fix as G-PRQ-07. | S |
| G-REC-11 | ALERT default | ALERT opens pre-set to "UEI Expired, UEI Exp 30 Days, UEI Exp 60 Days, ..." in bold with the clear icon, on both ACTIVE and ALL (08/09 png; 08-09-recipients.md). | `routes/recipients.ts:42-53` starts ALERT empty ("the default is not applied"); box shows "Any". | S |
| G-REC-12 | Rule under tabs | Grey rule under the ACTIVE / ALL tab row, above the filters (08-09-recipients.md "with a rule under them"; 08 png). | `.view-tabs` has no border (`layout.ts:598`); `RecipientGridView.tsx:86-97`. | S |
| G-REC-13 | Grid caption | No caption above the header row (08/09 png). | `RecipientGridView.tsx:131` caption "Recipients with at least one active grant" / "All recipients", shown in grey. | S |
| G-REC-14 | Default sort indicator | Default sort Recipient ascending, thin up arrow at the right edge of the Recipient header (08/09 png; 08-09-recipients.md). | Rows are ordered by name in SQL (`stores/recipients.ts` ORDER BY name) but `RecipientGridView.tsx:134` header is plain text, no arrow. | S |
| G-REC-15 | Header click sort | Sortable headers (hover box, asc/desc) as on the other Appian grids (02-payment-requests.md "Sorting"; FR-GRID-04). | `RecipientGridView.tsx:134-141` plain `<th>`s, no sort links; SQL order fixed. | M |
| G-REC-16 | Alert cell | Alert tags as small colored badges (BR-ALR-02: UEI Expired #F4E3DB/#B50909, UEI Exp 30 Days #FAF3D1/#7A591A, UEI Exp 60 Days #E7F6F8/#2E6276, ...), one per line (FR-GEN-04; same badge as the Grants grid). | `RecipientGridView.tsx:155` plain comma-separated text. | S |
| G-REC-17 | Alert order | Several alerts in display order: New Recipient; UEI Expired; UEI Exp 30 Days; UEI Exp 60 Days; UEI Exp 120 Days; UEI Registration Missing; ... (BR-ALR-01). | `routes/recipients.ts:68` and `recipientGrid.ts:162` sort alphabetically. | S |
| G-REC-18 | Nameless recipient link | "[No Recipient Name] for UEI {uei}" is the link text (08-09-recipients.md). | `RecipientGridView.tsx:148` shows that text as plain text (link only when `named`). | S |
| G-REC-19 | Dropdown option rows | Faint grey check per row, hover box, navy picked rows (same control, 02-payment-requests.md). | Native checkboxes (`gridControls.tsx:102-107`). Same fix as G-PRQ-10. | S |
| G-REC-20 | Dropdown search box | Search box only on long lists, placeholder "Search" (filter-gms-people.png vs short lists). | Every multi-select has "Search <Label>" (`gridControls.tsx:95-100`). Same fix as G-PRQ-11. | S |
| G-REC-21 | Saved filters icon | Funnel with caret (08/09 png). | Funnel without caret, link to `/saved-filters` (`RecipientGridView.tsx:122`; `gridControls.tsx:214-221`). Same fix as G-PRQ-15. | S |

## CON — Contacts

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-CON-01 | Page shell / card (all 3 tabs) | Page background grey #F0F0F0; title "Contacts" and the tab row sit on the grey page; each list sits in a white card (radius 4px, shadow 0 1px 2px rgba(0,0,0,.08), padding 12px) with an 18px semibold #264A64 title and a 1px #E5E5E5 rule (PNG by-grant-full, by-contact-full; S "Card", "Page shell"). | By Grant and By Contact render inside the global `main` white card (src/layout.ts:523, radius 8px, shadow, 24px padding), so title, tabs and grid all sit on one white sheet; By Recipient uses a different shell (`contactsShell`, main.recipients-page, src/routes/recipients.ts:367, src/layout.ts:628) with grey page. The three tabs therefore look different from each other. | M |
| G-CON-02 | By Grant card title | Card titled "Contacts List By Grants" (capital B in "By") above the filters (A "BY GRANT"; PNG by-grant-full). | No card and no title on the Contacts view: `allGrantsCard` returns the bare body when `contactsView` (src/contactsByGrant/page.tsx:185). | S |
| G-CON-03 | Tab row rule | A 1px grey rule full width under the BY GRANT / BY RECIPIENT / BY CONTACT row (A "Page"; S "Tabs": "a 1px rule under the tab row on Contacts"). | `.view-tabs` has no border (src/layout.ts:598). | S |
| G-CON-04 | Tab hover | Hovering an inactive tab: light grey box with a thin border (A "Page"; PNG tab-hover-by-recipient, tab-hover-by-contact). | No `:hover` rule for `.view-tabs a` (src/layout.ts:598-600). | S |
| G-CON-05 | Page title on By Contact | Title "Contacts" on every tab (PNG by-contact-full, 14_Contacts_By_Contact). | "Contacts - By Contact" (src/ContactsByContact.tsx:125). | S |
| G-CON-06 | Add Recipient Contact button | Top right of the page, on the title line: light grey outlined button, small UPPERCASE grey text "ADD RECIPIENT CONTACT"; hover shows a dark tooltip "Add Recipient Contact"; only when the contact-edit switch is on (A "Page"; PNG dev-add-recipient-contact-button, dev-add-recipient-contact-tooltip; FR-CON-00). | Plain text link "Add Recipient Contact", no button look, no tooltip: src/contactsByGrant/page.tsx:98, src/ContactsByRecipient.tsx:381, src/ContactsByContact.tsx:127. Switch gating is correct. | S |
| G-CON-07 | Leftover legacy Contacts page | Contacts has only the three tabs (A). | `POST /contacts` validation error still renders the old First Name / Last Name / Email page with radio select, "Apply filters", "Edit Contact" and a By Grant tab pointing to /grants (src/routes/contacts.ts:421-439 → render() :29-57 → src/ContactsPage.tsx:94-245, tab hrefs :135-137). | S |
| G-CON-08 | Grid row hover (By Grant, By Recipient) | Row hover: light grey row background, thin navy outline around the row, thin vertical cell lines appear (A "Shared row behavior"; PNG by-grant-row-hover, by-grant-panel-row-hover, by-recipient-row-hover). | No row hover rule at all (src/layout.ts:539-546; only `tbody tr{background:#FFF}` and the selected rule). | S |
| G-CON-09 | Link hover in selected row | Hovering a link inside the selected (navy) row underlines it in white (A; PNG by-recipient-link-hover-selected). | Selected-row links are white but never underlined (src/layout.ts:540 `text-decoration:none`, :544). | S |
| G-CON-10 | By Grant filter bar layout | Full width, 5 per row, equal-width boxes. Row 1: search + SEARCH, REGION, GRANT PROGRAM, PROGRAM OFFICE, GMS, then Export, Saved filters, Refresh. Row 2: GMO, PO, PAO, AO, PI/PD (aligned under row 1). Panel open: row 1 search + SEARCH, REGION, icons; then pairs GRANT PROGRAM / PROGRAM OFFICE, GMS / GMO, PO / PAO, AO / PI/PD (A "BY GRANT"; PNG by-grant-full, by-grant-panel-open). | Free flex-wrap row (`FILTER_ROW_STYLE` src/contactsByGrant/filterForm.tsx:22, boxes `flex:1 1 180px` src/gridControls.tsx:32, search `flex:1 1 240px` :161): the number per row depends on width, so rows do not break after GMS and do not become pairs when the panel opens. Order of fields is right (src/contactsByGrant/filters.tsx:56-66). | S |
| G-CON-11 | By Recipient filter bar layout | One row: search + SEARCH, RECIPIENT, REGION, GRANT PROGRAM, PROGRAM OFFICE, then Export, Saved filters, Refresh. Panel open: row 1 search + SEARCH, RECIPIENT, REGION, icons; row 2 GRANT PROGRAM, PROGRAM OFFICE (A "BY RECIPIENT"; PNG by-recipient-full, by-recipient-panel-open). | Same free flex-wrap (src/ContactsByRecipient.tsx:70, :215-234); no fixed break when the panel is open. Field order matches (:85-90). | S |
| G-CON-12 | Extra filter controls (By Grant, By Recipient) | Filter area holds only the boxes and the 3 icon buttons; filters apply on choice; saved filters live behind the funnel icon (PNG by-grant-full, by-recipient-full). | By Grant adds a "Filters" chip row, a "Save Filters As… / Manage My Filters" link row, an "Apply Filters" button and a "Clear Filters" link (src/contactsByGrant/filterForm.tsx:74-105, :139-140). By Recipient adds "Apply Filters" and "Clear Filters" — and Clear goes to /recipients, the wrong page (src/ContactsByRecipient.tsx:236-238). | S |
| G-CON-13 | Saved filters icon look | Funnel with a small caret (▾) in a 28px square (PNG by-grant-full, by-contact-full; S "Filter bar": "Saved filters (funnel with caret)"). | Funnel only, no caret (src/gridControls.tsx:214-221; shared component). | S |
| G-CON-14 | By Grant grid: checkbox column | No checkbox column; first column FAIN (PNG by-grant-full). | A select-all checkbox header and a per-row checkbox (disabled for non-MGM) are always drawn, also on Contacts By Grant (src/contactsByGrant/grid.tsx:107, :123-140). | S |
| G-CON-15 | By Grant grid columns | Exactly FAIN (link), GMS, GMO, PO, PAO, AO, PI/PD (A; PNG by-grant-full; FR-CON-01). | Columns come from the Grants grid preference (`gridColumnProps` with GRANT_GRID_ID, src/routes/grants.ts:91; src/routes/grantHelpers.ts:275-285). Default = Alerts, Recipient, Grant Program, Program Office, Project Period, Status, GMS, GMO, PO, PAO; AO and PI/PD are hidden by default (src/gridColumns.ts:16-37). A user's Grants-page column choice also changes this grid. | S |
| G-CON-16 | By Grant column picker | No column picker on Contacts By Grant (PNG by-grant-full). | "Show/Select Grid Columns" link/form under the grid on the Contacts view (src/contactsByGrant/page.tsx:173-180). | S |
| G-CON-17 | By Grant visible caption | No caption text above the grid header (PNG by-grant-full). | `<caption>Grants</caption>` is visible (src/contactsByGrant/page.tsx:157 → grid.tsx:103; caption shown by src/layout.ts:530). Same for By Contact: "Active contacts" / "All contacts" (src/ContactsByContact.tsx:185). | S |
| G-CON-18 | By Grant grid Export | Export icon exports the Contacts List By Grants (its columns FAIN, GMS, GMO, PO, PAO, AO, PI/PD) (A "BY GRANT" icons; D "Export icon"). | Export links to `/grants/export` (src/contactsByGrant/page.tsx:146), which writes the Grants grid with the Grants columns and logs "Grants grid" (src/routes/grants.ts:140-185). | S |
| G-CON-19 | By Recipient grid Export | Export icon exports the Contacts List by Recipients (Recipient, Active Grants, GMS…PI/PD) (A "BY RECIPIENT"). | Export links to `/recipients/export` (src/ContactsByRecipient.tsx:229), the Recipients page export. | S |
| G-CON-20 | By Recipient: Recipient sort indicator | Default sort Recipient ascending, with a thin "↑" at the right end of the Recipient header cell (A; PNG by-recipient-full). | Rows are sorted ascending but the header is plain text, no arrow, not sortable (src/ContactsByRecipient.tsx:244). | S |
| G-CON-21 | By Recipient: [+] expander | Recipient cell holds only the recipient link (PNG by-recipient-full, by-recipient-panel-open). | A "[+]" / "[-]" link precedes every recipient name and expands per-FAIN sub-rows (src/ContactsByRecipient.tsx:266-272, :284-303). See open question Q-CON-02. | S |
| G-CON-22 | By Recipient: nameless recipient | "[No Recipient Name] for UEI <UEI>" shown as a blue link like any recipient (A; PNG by-recipient-full). | Text is right, but it is plain text, not a link (src/ContactsByRecipient.tsx:275). | S |
| G-CON-23 | By Recipient: role cells | Names only, every person listed, one name per line, no "show more" (A "Role columns list every person, one per line (PO can show 4 names)"; PNG by-recipient-full). | Each name is followed by "(email, phone)", names are comma-separated, and after the first name the rest hide behind a "show more" disclosure (src/ContactsByRecipient.tsx:128-131, :134-161, :280). | S |
| G-CON-24 | Assignments panel: extra content | Card titled "Assignments", then only the search row and the grid (PNG by-grant-panel-open, by-recipient-panel-open). | By Grant panel adds "Last Updated: …" and the grant actions (Add Recipient Contact, Edit Grantor Assignment, Send Email) (src/contactsByGrant/panels.tsx:46-47; contacts view does not pass showActions=false, page.tsx:197-204). By Recipient panel adds "Add Recipient Contact" and "Send Email" links (src/ContactsByRecipient.tsx:321-324). | S |
| G-CON-25 | Assignments panel: toolbar | One row: search box + SEARCH, then on the right Export, Saved filters, Refresh square icon buttons (A "Assignments panel"; PNG by-grant-panel-open). | Export is a text link "⬇ Export" above the search row; the row has only Refresh, no Saved filters icon (src/contactsByGrant/panels.tsx:49-55, :63; src/ContactsByRecipient.tsx:326-334). | S |
| G-CON-26 | Assignments panel: columns | By Grant: Name, Phone, Email, Role. By Recipient: FAIN, Name, Phone, Email, Role (A; PNG by-grant-panel-open, by-recipient-panel-open; O). | Both add Start Date and End Date columns (src/contactsByGrant/panels.tsx:75-76, :87-88; src/ContactsByRecipient.tsx:346-347, :359-360). See Q-CON-01. | S |
| G-CON-27 | Assignments panel: Name link | Name is a #336A90 link that opens the Contact Detail page (D "Clicking a contact name opens the Contact Detail page (FR-CON-04)"; A; O "Name is a link to Contact Detail"). | Plain text (src/contactsByGrant/panels.tsx:83; src/ContactsByRecipient.tsx:355). | S |
| G-CON-28 | Assignments panel: Email link | Email is a mailto link, #336A90 with a dotted underline (A; S "Grid"; O). | Plain text (src/contactsByGrant/panels.tsx:85; src/ContactsByRecipient.tsx:357). | S |
| G-CON-29 | By Recipient panel: FAIN sort indicator | FAIN header shows "↑" (sorted ascending) (A; PNG by-recipient-panel-open). | Rows are sorted by FAIN (src/ContactsByRecipient.tsx:193-194) but the header has no arrow (:340). | S |
| G-CON-30 | By Contact layout | "Contacts List" card left (about 73%); right stack (about 26%) with "Contact Stats" card on top and "Source System Breakdown" card under it (A "BY CONTACT"; PNG by-contact-full). | List section and an aside of `flex:0 0 50%` with the two cards side by side (src/ContactsByContact.tsx:136-138, :224-225, :246). The list section is not a card (no `card` class, :138). | S |
| G-CON-31 | By Contact: MY FILTERS chips | Above the filters: "MY FILTERS" small bold label, then saved-filter chips (navy chip, white text); clicking a chip applies it (A; PNG by-contact-full). | No saved-filter chips on By Contact (src/ContactsByContact.tsx:140-183). | S |
| G-CON-32 | By Contact: filter boxes | Dropdown filter boxes (label 9px bold UPPERCASE, divider, italic "Any", caret). Row 1: search + SEARCH, PORTFOLIO, REGION, GRANT PROGRAM, then Saved filters, Refresh. Row 2: PROGRAM OFFICE, CONTACT TYPE, RECIPIENT, SOURCE (A; PNG by-contact-full, 14_Contacts_By_Contact). | Free-text inputs with labels above, each on its own line (src/ContactsByContact.tsx:162-181), Contact Type a native select with "Any / Grantor / Recipient" (:168-175), plus an "Apply filters" button (:182); not the shared GridFilterSelect boxes. | M |
| G-CON-33 | By Contact: extra Organization filter | Filters are exactly PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, CONTACT TYPE, RECIPIENT, SOURCE (PNG by-contact-full). | Adds "Organization" (src/ContactsByContact.tsx:35). See Q-CON-03. | S |
| G-CON-34 | By Contact: no Export | Icons are Saved filters and Refresh only — NO Export (A; PNG by-contact-full). | Export icon shown (src/ContactsByContact.tsx:147-148). | S |
| G-CON-35 | By Contact: Active/All toggle | No Active / All toggle on the page (PNG by-contact-full, 14_Contacts_By_Contact). | "Show: Active / All" radio fieldset (src/ContactsByContact.tsx:153-161). See Q-CON-03. | S |
| G-CON-36 | By Contact grid columns | Name, Phone, Email, Job Title, Contact Type, Source (A; PNG by-contact-full; O). | Name, Phone, Email, Job Title, Contact Type, Organization, Source, Status (with colored dot) (src/ContactsByContact.tsx:188-195, :208-212). See Q-CON-03. | S |
| G-CON-37 | By Contact: Name link + sort arrow | Name is a link to Contact Detail (D; A); default sort Name ascending with "↑" in the header (A; PNG by-contact-full). | Name plain text (src/ContactsByContact.tsx:203); header plain, no arrow (:188); data order is name ascending (src/stores/contacts.ts:393). | S |
| G-CON-38 | By Contact: Email link | Email is a link with a dotted underline (A; PNG by-contact-full). | Plain text (src/ContactsByContact.tsx:205). | S |
| G-CON-39 | By Contact: Job Title value | The contact's job title, UPPERCASE as stored, e.g. "CEO AND EXECUTIVE DIRECTOR"; "–" if none (A; PNG by-contact-full). | Job Title shows the assignment role code (`a.role AS jobTitle`, src/stores/contacts.ts:388, :398-399), while grant_assignment has a real `job_title` column (src/stores/contacts.ts:136). | S |
| G-CON-40 | By Contact paging footer | Bottom right "« ‹ 1 – 25 of 19,172 › »": first/previous, then the range "1 – 25" in bold with an en dash, "of <total>", then next/last; first/previous greyed on page 1; 25 rows per page; no rows-per-page control and no "items" count (A; PNG by-contact-paging-footer). | Pager prints "« ‹ › » 1 - 20 of N" (all arrows first, hyphen, nothing bold) plus a "Rows per page" select (src/Pager.tsx:147-165, :47-50); default 20 rows (src/routes/contacts.ts:136, src/Pager.tsx:10-12); the grid script also adds a "N items" line (src/layout.ts:381-387). | S |
| G-CON-41 | Contact Stats tiles | Two tiles side by side: "Total Grantor Contacts" and "Total Recipient Contacts", values with thousands separators ("1,315", "57,167") (A; PNG by-contact-full). | Three tiles stacked one per row, adding "Average Contacts per Recipient" (src/ContactsByContact.tsx:229-243); values printed raw without separators (:241). | S |
| G-CON-42 | Source System Breakdown donut | Donut mostly dark green, palette in order #507847, #82C272, #00A88F, #0087AC, #005FAA, #26448C, #323B81 (S "Charts"); ~140px in a side card; legend to the right: round dot + "Label (count)", labels wrap, e.g. "GMMUserPrimaryAssignment (39,442)"; hovering a segment shows a small label "MGMEligibleOrganizations 17363" (A; PNG by-contact-full). | d3 palette #1f77b4, #ff7f0e… (src/ContactsByContact.tsx:39); 160px (:49); legend is a table "Source / Contacts" under the donut with square ■ markers (:71-90); no hover label on segments (:54-65). | S |

## RPT — Reports

### Reports: shared report parts (all report pages)

These parts are drawn by shared code, so one fix covers every report page. Page sections below refer back to these rows instead of repeating them.

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-01 | Page shell | Page title sits on the #F0F0F0 page background; each card is a separate white card (title 18px semibold #264A64 with a 1px rule) on the grey page (amendment-alerts-paa.png, sf425s.png, S15-S23; U00 "Page shell", "Card"). | Every page body is wrapped in one white `main` box with 8px radius, shadow and 24px padding, so cards sit on white (layout.ts:523). | S |
| G-RPT-02 | Filter bar buttons | Filters apply when a value changes; there is no "Apply Filters" button, no "Clear Filters" link and no "Save Filters As…" link under the boxes. Saved filters is the funnel-with-caret icon (menu) at the end of row 1 (amendment-alerts-paa.png, sf425s.png, S15-S23; U00 "Filter bar"). | Every report form ends with an "Apply Filters" button, a "Clear Filters" link and a "Save Filters As…" link (ReportGridControls.tsx:107-110); saved filters are listed as a "Filters" line of links above the form (ReportGridControls.tsx:76-85). | M |
| G-RPT-03 | Filter row breaks | Each page breaks its filter boxes into rows in its own way (listed per page below); boxes in a row have equal width; the Export, Saved filters and Refresh icons end row 1 (U00 "Filter bar"). | One fixed grid of 6 equal columns plus an icon column for every report (ReportGridControls.tsx:48-54), so rows always break after the search box + 5 boxes. | S |
| G-RPT-04 | Alerts column cells | One coloured tag per alert, one per line, BR-ALR-02 colours: red #F4E3DB/#B50909 (SF-425 Review 14+ Days, SF-425 Delinquent 14+ Days, Closeout Past Due, UEI Expired, PmtReq Overdue); blue #E7F6F8/#2E6276 (UEI Exp 120 Days, Full Drawdown 120 Days, Carryover Available, No GMS, No GMO, No PO, No PAO, UEI Exp 60 Days, PAA Active 1+ Year, NCC 90 Days Until Close, New Recipient, default); yellow #FAF3D1/#7A591A (SF-425 Review, SF-425 Delinquent, No Drawdown 180+ Days, NCC 30 Days Until Close, PAA Active 45+ Days, UEI Exp 30 Days, PmtReq Pending, PmtReq Due Soon); grey #E9E9E9/#434343 (No Drawdown 90 Days, Closeout Period, NCC Past End Date, PAA Past End Date); green #ECF3EC/#005C0F (Closeout Ready). Order BR-ALR-01. Seen: grey "PAA Past End Date" (amendment-alerts-paa.png), red "SF-425 Review 14+ Days" (sf425s.png). | Alerts are plain comma-joined text on SF-425 (Sf425AlertsReport.tsx:227), PAA (AmendmentAlertsReport.tsx:114), NCC (NccAlertsReport.tsx:108), Drawdown (DrawdownAlertsReport.tsx:95), Closeout (CloseoutAlertsReport.tsx:122), Assignment (AssignmentAlertsReport.tsx:121). Only the Payment Requests report uses the badge component (PaymentRequestsQueue.tsx:116, used at PaymentRequestAlertsReportView.tsx:149), so it can be reused. | S |
| G-RPT-05 | Tag (badge) style | Tags 9px semibold, 2px 4px padding, radius 2px (U00 "Alert badges"; small rectangular tags in amendment-alerts-paa.png and sf425s.png). | `.badge` is 12px, padding 0 8px, radius 8px (layout.ts:486). | S |
| G-RPT-06 | Metric tile style | White box, 1px #D4D4D4 border, **no radius**, padding 10px, min height 84px; label 11px #6B6B6B on top; value 20px bold #264A64 under it; optional third line 9px italic #9B9C9B ("8% of all Active Grants", "21% of Active Grants") (U00 "Metric tile"; amendment-alerts-paa.png, sf425s.png). | Tiles have 8px radius and 16px padding (layout.ts:603); value style matches (layout.ts:606); there is no style for `.tile-label` or `.tile-detail`, so the label is default text and the share line is not italic grey (used at Sf425AlertsReport.tsx:253-255, NccAlertsReport.tsx:136-138). Only Drawdown styles its share line inline (DrawdownAlertsReport.tsx:135). | S |
| G-RPT-07 | Tile number format | Thousands separators: "1,889", "5,022", "3,720", "6,318", "1,301" (amendment-alerts-paa.png, sf425s.png, S15; U00 "Formats"). | Counts printed with `String(n)` / `{t.count}` and no separators: Sf425AlertsReport.tsx:254, :262; AmendmentAlertsReport.tsx:54; NccAlertsReport.tsx:137; DrawdownAlertsReport.tsx:127; CarryoverAlertsReport.tsx:160; CloseoutAlertsReport.tsx:166; RecipientAlertsReport.tsx:61; PaymentRequestAlertsReportView.tsx:182; AssignmentAlertsReport.tsx:64. | S |
| G-RPT-08 | Share line percent | Whole-number percent: "8% of all Active Grants", "21% of Active Grants" (amendment-alerts-paa.png, sf425s.png); BR-MET-01 "whole number". | One decimal place on SF-425 (sf425Alerts.ts:178) and NCC (nccAlerts.ts:102). Drawdown already rounds to whole (drawdownAlerts.ts:115). | S |
| G-RPT-09 | Donut charts | Donut only, with leader-line labels "LABEL count" (bold label, count after it), **no legend** (amendment-alerts-paa.png "PAA Past End Date 100", "PAA Active 45+ Days 713", "PAA Active 1+ Year 709"; sf425s.png "Reports Pending 614", "Reports Created 10,160", "Reports Certified 10,089"; U18 "Labels are bold 9px with the count after the name"). Clicking a segment filters the grid (FR-GEN-06). | Shared chart draws a 160px donut **plus** a horizontal bar chart **plus** a legend list "LABEL: value" **plus** the note "Hover over the data visualizations…" (AlertCharts.tsx:93-118, CHART_NOTE at AlertCharts.tsx:8). No leader lines. | M |
| G-RPT-10 | Sort indicator | A thin arrow on the default-sorted column header (↓ descending, ↑ ascending): "Date Received ↓" (amendment-alerts-paa.png), arrow between Alerts and FAIN (sf425s.png), "Document Number ↑" (S17), "Recipient ↑" (S21, S22), "Date Received ↓" (S18) (U00 "Grid"). | Report headers are plain `<th>` with no arrow and no sort control on every report (for example Sf425AlertsReport.tsx:209-221, AmendmentAlertsReport.tsx:95-108). | S |
| G-RPT-11 | Period format | "M/D/YYYY-M/D/YYYY" (U00 "Formats"); S16 shows "1/1/2021–" then the end date on the next line; U17 "M/D/YYYY - M/D/YYYY". | Periods read "start to end" on Carryover (CarryoverAlertsReport.tsx:129), Closeout (CloseoutAlertsReport.tsx:127, :132) and Drawdown (DrawdownAlertsReport.tsx:101), and in the exports (routes/reports.ts:188, :292). | S |

### Reports menu and landing page

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-12 | Notes item | Notes is out of scope for the POC (DEC "Out of scope for POC: Notes…"); FR-RPT menu list "(Notes Report is out of scope.)". Menu items, in order: Amendment Alerts, Assignment Alerts, Carryover Alerts, Closeout Alerts, Drawdown Alerts, NCC Alerts, Payment Request Alerts, Recipient Alerts, SF-425 Alerts (FR-RPT, section 10). | "Notes" is listed between NCC Alerts and Payment Request Alerts in the Reports menu and on the landing page (layout.ts:242). | S |
| G-RPT-13 | User Data Metrics item | "User Data Metrics sits under Reports" (DEC, top-menu bullet). | No User Data Metrics item in REPORT_MENU_ITEMS (layout.ts:234-245); no route for it in routes/reports.ts. | S |

### Amendment Alerts (PAA)

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-14 | Page title | "Amendment Alerts (PAA)" (A06; amendment-alerts-paa.png). | "Amendment Alerts" (AmendmentAlertsReport.tsx:46). | S |
| G-RPT-15 | Page layout | Two columns: left card "All Amendments (PAA)" about 73%; right stack about 26%: "Amendments (PAA) Metrics", "Amendments (PAA) Alert Breakdown", "Amendments (PAA) In-Progress Status Breakdown" (A06). | One column: a "Amendments (PAA) Metrics" section with tiles and both donuts first, then tabs, filters and grid with no card (AmendmentAlertsReport.tsx:44-133). | M |
| G-RPT-16 | Grid tabs | Grid-level tabs ACTIVE (navy pill) / ALL **inside** the left card, with a rule under them (A06). | Tabs sit outside any card, under the charts (AmendmentAlertsReport.tsx:61-72). | S |
| G-RPT-17 | Filters (set and rows) | Row 1: search + SEARCH; PORTFOLIO; REGION; then Export, Saved filters, Refresh. Row 2: GRANT PROGRAM; PROGRAM OFFICE; RECIPIENT. Row 3: GMM/MGM; PAA TYPE; SUBSTATUS. Row 4: GMS; GMO; PO. Row 5: PAO; ALERT (A06; amendment-alerts-paa.png). | Only PAA Type, Substatus, Status (All tab only) and Alert (AmendmentAlertsReport.tsx:84-89); the route reads only those (routes/reports.ts:480-485). Portfolio, Region, Grant Program, Program Office, Recipient, GMM/MGM, GMS, GMO, PO, PAO are missing. | M |
| G-RPT-18 | ALERT default | ALERT opens on "PAA Past End Date, PAA Active 1+ Year, PA…" (cut) with a clear icon (A06); FR-RPT intro "Each page opens with its alert filter pre-set to the page's alerts"; BR-ALR-01 order Past End Date, Active 1+ Year, Active 45+ Days. | No default: `alert: multiParam(...)` (routes/reports.ts:484). | S |
| G-RPT-19 | SUBSTATUS default | SUBSTATUS shows "Any" on the Active tab (amendment-alerts-paa.png). | On the Active tab the box shows "SUBMITTED (POST AWARD)" as selected but the rows are not filtered by it (display only) (routes/reports.ts:486-489, :531). | S |
| G-RPT-20 | Column order | Application Number, Alerts, FAIN (link), **PAA Type, Recipient** (link), Date Received, Days Since Received, Substatus, GMS, GMO, PO, PAO (A06). | …FAIN, **Recipient, PAA Type**… (AmendmentAlertsReport.tsx:96-107; export routes/reports.ts:220-222). | S |
| G-RPT-21 | Alert names (rule) | Alerts are named "PAA Past End Date", "PAA Active 45+ Days", "PAA Active 1+ Year" in the grid tag, ALERT filter and donut labels (A06; amendment-alerts-paa.png; BR-ALR-01; lov/alert-types). | Rows and the donut use the unprefixed names "Active 45+ Days", "Active 1+ Year", "Past End Date" (amendmentAlerts.ts:6; nightlyAlertRefresh/rules.ts:131, :167), while the ALERT choices come from the reference list with the "PAA " prefix (routes/reports.ts:538). Picking a listed alert matches no row (amendmentAlerts.ts:109). | S |
| G-RPT-22 | Date Received format | "12/15/2026 9:52 AM EST" (date, time and zone; wraps to two lines) (A06). | Date only, no time or zone: `formatDisplayDate` (AmendmentAlertsReport.tsx:118). | S |
| G-RPT-23 | Substatus cell | Right side of the column, uppercase, wraps: "(AMENDMENT) APPROVED (PROCESSING)" (A06). | Left-aligned plain value (AmendmentAlertsReport.tsx:120). | S |
| G-RPT-24 | Default sort | Date Received descending, ↓ shown (A06). | No sort in amendmentAlerts.ts; rows follow grant order; no arrow (see G-RPT-10). | S |
| G-RPT-25 | Metrics card tiles | "Amendments (PAA) Metrics": one tile "Total Active Amendments (PAA)" (example 1,889) with "8% of all Active Grants" in small italic grey (A06). | Two tiles "Total Active Amendments" and "Completed in the Last 30 Days", no share line (amendmentAlerts.ts:127-128; AmendmentAlertsReport.tsx:50-57). | S |
| G-RPT-26 | Alert donut | Title "Amendments (PAA) Alert Breakdown"; segments "PAA Past End Date" grey, "PAA Active 45+ Days" yellow, "PAA Active 1+ Year" navy (exact hex not given in the record) (A06). | Title "PAA Alert Breakdown" (AmendmentAlertsReport.tsx:58); colours by palette position: Active 45+ Days #507847, Active 1+ Year #82C272, Past End Date #9D9D9D (chartPalette.ts:16-19). | S |
| G-RPT-27 | Status donut title | "Amendments (PAA) In-Progress Status Breakdown" (A06). | "PAA In-Progress Status Breakdown" (AmendmentAlertsReport.tsx:59). | S |

Shared parts that also apply here: G-RPT-01 to G-RPT-10.

### Assignment Alerts

No Appian or secondary screen exists; compared with FR-RPT-01 only.

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-28 | Filters (set) | "Filters: common set plus GMS, GMO, PO, PAO, Alert" (FR-RPT-01); the common set on the other reports starts with PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE (FR-RPT-08, U15-U23). | No Portfolio filter; list starts at Region (assignmentAlerts.ts:29-40). | S |

Shared parts that also apply here: G-RPT-01 to G-RPT-07, G-RPT-09, G-RPT-10.

### Carryover

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-29 | Page title | "Carryover" (S15; U15). | "Carryover Alerts" (CarryoverAlertsReport.tsx:84). | S |
| G-RPT-30 | Carryover Alerts card | One full-width tile "Grants with Available Carryover" (example 1,301) with the trend "↑ 71 (1%) vs. 30 days ago" (S15; U15). | Two tiles: a full-width "Total Remaining Amount" ($) first, then "Grants with Available Carryover" at half width (CarryoverAlertsReport.tsx:154-162). | S |

Shared parts that also apply here: G-RPT-01, G-RPT-02, G-RPT-06, G-RPT-07, G-RPT-11.

### Closeout

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-31 | Filters work | Row 1: search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, RECIPIENT, icons; row 2: GMM/MGM, GMS, GMO, PO, PAO, ALERT (default "Closeout Ready, Clos…") (S16; U16). Filters narrow the grid; search and saved filters work as on the other reports (FR-RPT intro, FR-GRID, FR-FLT). | Boxes are drawn but are not inside a form and are never read: no submit, the search value is always "" and the route passes no filters, keyword or controls (CloseoutAlertsReport.tsx:35-99; routes/reports.ts:397-409). Portfolio, Region, Grant Program, Program Office and GMM/MGM have no choices (CloseoutAlertsReport.tsx:38-43). | M |
| G-RPT-32 | Export icon | Export (download arrow) icon at the end of row 1 (S16; U16 "then Export, Saved filters, Refresh"). | Export is left out on purpose ("this report has no export") (CloseoutAlertsReport.tsx:82-93); the route has no export branch (routes/reports.ts:397-409). | S |

Shared parts that also apply here: G-RPT-01, G-RPT-02, G-RPT-04 to G-RPT-07, G-RPT-11.

### Drawdown

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-33 | Cards and columns | Left white card "All Drawdowns" about 73%, right white card "Drawdown Alerts" about 26% (S17; U17; U00 "Two-column page"). | Two `<section>`s without the `card` class (no white card, no title rule) in a 3fr/1fr grid (DrawdownAlertsReport.tsx:47-48, :116). | S |
| G-RPT-34 | Filters (set) | Row 1: search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, RECIPIENT, icons. Row 2: GMM/MGM, GMS, GMO, PO, PAO, ALERT (S17; U17). | Only PO and PAO (DrawdownAlertsReport.tsx:72-73); route reads only `po` and `pao` (routes/reports.ts:424-427). | M |
| G-RPT-35 | ALERT default | ALERT opens on "No Drawdown 90 Da…" (cut; U17 "No Drawdown 90 Days, ...") with clear icon (S17). | No ALERT box at all (see G-RPT-34). | S |
| G-RPT-36 | Default sort | Document Number ascending, ↑ shown (S17; U17). | No sort in drawdownAlerts.ts; rows follow the grants' FAIN order from the store (stores/grants.ts:117). | S |

Shared parts that also apply here: G-RPT-01, G-RPT-02, G-RPT-04 to G-RPT-07, G-RPT-10, G-RPT-11.

### Non-Competing Continuations (NCC)

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-37 | Filters (set and rows) | Row 1: search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, icons. Row 2: RECIPIENT, GMM/MGM, SUBSTATUS, GMS, GMO. Row 3: PO, PAO, ALERT (S18; U18). | Row 1 Alert, row 2 Substatus, row 3 Status (All tab only) (NccAlertsReport.tsx:73-83); route reads only alert, substatus, status (routes/reports.ts:562-566). Portfolio, Region, Grant Program, Program Office, Recipient, GMM/MGM, GMS, GMO, PO, PAO missing. | M |
| G-RPT-38 | ALERT default | "NCC Past End Date, NCC 30 Days Until Close, ..." with clear icon (S18; U18). | No default (routes/reports.ts:563). | S |
| G-RPT-39 | Alert names (rule) | "NCC 90 Days Until Close", "NCC 30 Days Until Close", "NCC Past End Date" in tags, filter and donut labels (U18; BR-ALR-01). | Rows and donut use "90 Days Until Close", "30 Days Until Close", "Past End Date" (nccAlerts.ts:6) while ALERT choices are the prefixed reference names (routes/reports.ts:614), so a picked alert matches no row (nccAlerts.ts:84). | S |
| G-RPT-40 | Date Received format | "10/1/2026 12:53 PM EDT" (U18; U00 "Formats"). | Raw stored value (NccAlertsReport.tsx:111). | S |
| G-RPT-41 | Default sort | Date Received descending, ↓ shown (S18; U18). | No sort in nccAlerts.ts; no arrow. | S |
| G-RPT-42 | NCCs Metrics tile | Tile "Total Active NCCs" showing the count, share line "{n}% of all Active Grants" (S18; U18). | Label "Total Active NCCs (%)", value is a percent, detail "(x of y NCCs active)"; the percent is active NCCs over all NCCs, not over active grants (nccAlerts.ts:99-104; NccAlertsReport.tsx:134-139). | S |

Shared parts that also apply here: G-RPT-01 to G-RPT-10.

### Notes

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-43 | Notes report | Out of scope for the POC (DEC); no Notes report in the FR-RPT menu list. | The Notes report page, export and saved filters are live (routes/reports.ts:830-851; NotesReport.tsx:58-108) and listed in the menu (layout.ts:242, see G-RPT-12). | S |

### Payment Requests (report)

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-44 | Page title | "Payment Requests" (S20; U20). | "Payment Request Alerts" (PaymentRequestAlertsReportView.tsx:74). | S |
| G-RPT-45 | Filters (set and rows) | Row 1: search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, icons. Row 2: RECIPIENT, GMM/MGM, GMS, GMO, ALERT (S20; U20). | Portfolio, Region, Grant Program, Program Office, GMM/MGM, **Status**, GMS, GMO, Alert; no RECIPIENT (PaymentRequestAlertsReportView.tsx:103-111; routes/reports.ts:746-755). | S |
| G-RPT-46 | ALERT default | "PmtReq Needs Routing, Pmt…" (cut; U20 "PmtReq Needs Routing, PmtReq Overdue, ...") with clear icon (S20). | No default (routes/reports.ts:755). | S |
| G-RPT-47 | Alerts tiles | Card "Payment Requests Alerts", 2 by 2 equal tiles: "Total Active Payment Requests", "Payment Requests Needs Routing", "Payment Requests Overdue", "Payment Requests Due Soon" (S20; U20). | Labels "Total Active Payment Requests", "Needs Routing", "Overdue", "Due Soon" (paymentRequestAlertsReport.ts:203-206); the Total tile spans full width (PaymentRequestAlertsReportView.tsx:180). | S |
| G-RPT-48 | Breakdown donut | "Payment Requests Breakdown": In Progress #507847, PmtReq Needs Routing #82C272, PmtReq Overdue #00A88F, PmtReq Due Soon (thin), Approved #2E6276, Rejected #0087AC, Cancelled #9D9D9D (U20). | Labels "Needs Routing", "Overdue", "Due Soon" (no "PmtReq "), plus "Return of Funds"; colours by palette position, so Approved #005FAA and Rejected #26448C (paymentRequestAlertsReport.ts:11-20; chartPalette.ts:2, :16-19). | S |
| G-RPT-49 | Archived donut | "Archived - Decision Breakdown": Approved #2E6276, Cancelled #9D9D9D, Rejected, Return of Funds (U20). | Approved takes palette position 0 (#507847) (paymentRequestAlertsReport.ts:23; chartPalette.ts:19). | S |

Shared parts that also apply here: G-RPT-01 to G-RPT-03, G-RPT-06, G-RPT-07, G-RPT-09.

### Recipient Alerts (UEI / New Recipient)

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-50 | Page tabs | Page-level tabs "UEI", "NEW RECIPIENT" above the cards, uppercase 10px bold #264A64, active tab navy pill with white text (S21, S22; U21-22; U00 "Tabs"). | A bulleted `<ul>` of two plain links "UEI", "New Recipient" (RecipientAlertsReport.tsx:147-156). | S |
| G-RPT-51 | Cards and columns | Left white card ("All UEI's" / "All New Recipient's") and right white cards ("UEI Alerts", "UEI Alerts Trend" / "New Recipient Alerts"), 73% / 26% (S21, S22; U00). | Sections use class `recipient-alerts-card`, which has no style (no white card, no title rule); the right rail is a fixed 360px flex item (RecipientAlertsReport.tsx:14-16, :160, :220, :227, :234). | S |
| G-RPT-52 | Filter rows | Row 1: search, PORTFOLIO, REGION, GRANT PROGRAM, icons. Row 2: PROGRAM OFFICE, STATE/TERRITORY, BUSINESS TYPE, ALERT (S21; U21-22). | Same order but the 6-column grid puts PROGRAM OFFICE and STATE/TERRITORY on row 1 (RecipientAlertsReport.tsx:21-29; ReportGridControls.tsx:48-54). | S |
| G-RPT-53 | Alert names | ALERT default "UEI Expired, UEI Exp 30 Days, UEI Exp 60 Days, ..." (S21; U21-22); tag names per BR-ALR-01/02: UEI Expired, UEI Exp 30 Days, UEI Exp 60 Days, UEI Exp 120 Days, UEI Registration Missing. | "UEI Expired", "UEI Expiring in 30 Days", "UEI Expiring in 60 Days", "UEI Expiring in 120 Days", "UEI Registration Missing" (recipientAlerts.ts:17-30), used for the default (RecipientAlertsReport.tsx:178-180) and the Alert column. | S |
| G-RPT-54 | Expiration Date format | "2/25/2027 7:00 PM EST" (U21-22). | yyyy-mm-dd (recipientAlerts.ts:144). | S |
| G-RPT-55 | Trend line colours | UEI Expired #B50909, UEI Expiring in 120 Days #FFBE2E, UEI Expiring in 60 Days #00BDE3, UEI Expiring in 30 Days #9D9D9D (U21-22). | Fixed list by position #005FAA, #C0392B, #2E7D32, #7B1FA2 (RecipientAlertsReport.tsx:31, :90); the right map exists in chartColor but is not used (chartPalette.ts:7-12). | S |
| G-RPT-56 | Trend card chrome | "UEI Alerts Trend" card is collapsible, download icon top right, legend below, round point markers, light grey grid lines, month labels like "Oct '26" (U21-22; U00 "Charts"). | Not collapsible, no download icon, no markers or grid lines, square legend glyphs, month label "Oct 2026" (recipientAlerts.ts:67-69), and an extra values table (RecipientAlertsReport.tsx:76-131). | S |

Shared parts that also apply here: G-RPT-01, G-RPT-02, G-RPT-04 to G-RPT-07.

### SF-425s

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-57 | Filter rows | 3 per row: Row 1 search + SEARCH, PORTFOLIO, REGION, icons. Row 2 GRANT PROGRAM, PROGRAM OFFICE, GMM/MGM. Row 3 FREQUENCY, STATUS, GMS. Row 4 GMO, PO, PAO. Row 5 ALERT (A06; sf425s.png). | Rows of 4 / 5 / 3: [Portfolio, Region, Grant Program, Program Office], [GMM/MGM, Frequency, Status, GMS, GMO], [PO, PAO, Alert] (Sf425AlertsReport.tsx:19-38, :171-203). | S |
| G-RPT-58 | ALERT default | "SF-425 Delinquent, SF-425 Delinquent 14+ I…" (cut) with clear icon (A06; U23 "SF-425 Delinquent, SF-425 Delinquent 14+ Days, ..."). | No default (routes/reports.ts:639). | S |
| G-RPT-59 | Report Status cell | Right-aligned, uppercase, wraps: "REPORT CERTIFIED" (A06). | Left-aligned (Sf425AlertsReport.tsx:232). | S |
| G-RPT-60 | Columns of the page | Left card about 73%, right stack about 26% (A06 "Two columns"; U00). | Own flex layout, rail `flex: 0 1 25%` with 260px minimum, not `.report-cols` (Sf425AlertsReport.tsx:43-45, :143-148). | S |
| G-RPT-61 | Trend chart | "SF-425 Delinquency Alert Trend": line chart, one line per SF-425 alert type, same style as the UEI trend (download icon, legend below, markers, month labels "Oct '26"), 3-month window (U23; FR-RPT-07; BR-MET-07 "3 months (reports)"). | One chart "SF-425 Review Alert Trend" with a single summed series "SF-425 Review alerts" over the last 30 days, day labels yyyy-mm-dd, no download icon or markers, plus a values table (sf425Alerts.ts:206-232; Sf425AlertsReport.tsx:73-131, :268). | M |

Shared parts that also apply here: G-RPT-01 to G-RPT-10.

### User Data Metrics (under Reports)

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RPT-62 | Page | A "User Data Metrics" page under REPORTS (DEC). Content not specified. | No page or route (routes/reports.ts has none; layout.ts:234-245 has no item). | S |

### Open questions (User Data Metrics)
- See the Reports menu section: content, title and audience are not recorded anywhere.

## MGT — Management

### Management menu

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-MGT-01 | Hover state | Hovered item turns bold (A05; management-menu.png). | Only the current page's item is bold; no hover rule (layout.ts:436-437). | S |

### Alert Metrics

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-MGT-02 | Title and card | No page title above; one white card titled "Alert Metrics" holding the filters and grid (A05; alert-metrics.png). | Page `<h1>` "Alert Metrics" and no card around filters and grid (AlertMetricsPage.tsx:122-123, :129-189). | S |
| G-MGT-03 | Trend chart | No chart on the page (alert-metrics.png shows card title, filter row, grid). | A "6-month trend" card with a line per alert type above the filters (AlertMetricsPage.tsx:124-128, :17-94). | S |
| G-MGT-04 | Filter row | One row: search + SEARCH; DATE "Any - Any" (date range); CATEGORY ("Any"); SUB-CATEGORY ("Any", searchable list with a "Search" box); then Export, Saved filters, Refresh icons (A05; alert-metrics.png, alert-metrics-subcategory-open.png). | Stacked labelled fields: single-day `<input type="date">` "Date", selects "All categories" / "All sub-categories", text box "Search Category or Sub-Category", button "Apply filters", link "Clear filters"; no Export, Saved filters or Refresh (AlertMetricsPage.tsx:129-160). | M |
| G-MGT-05 | Date format | M/D/YYYY, for example "12/2/2026" (A05). | yyyy-mm-dd as stored (AlertMetricsPage.tsx:179; alertMetrics.ts:70). | S |
| G-MGT-06 | Count column | Header and cells right-aligned, thousands separators ("17,404", "1,301") (A05; alert-metrics.png). | Left-aligned, no separators (AlertMetricsPage.tsx:173, :182). | S |
| G-MGT-07 | Default sort | Date descending, ↓ at the right of the Date header cell (A05). | Rows are newest first (alertMetrics.ts:65) but no arrow is shown (AlertMetricsPage.tsx:170). | S |
| G-MGT-08 | Category values (rule) | Category is the alert group, for example "Application Alerts - NCC", "Application Alerts - PAA", "Grants - Application Alerts", "Grants - Assignment Alerts", "Grants - Carryover Alerts"; NCC and PAA alerts appear under both an application-level and a grant-level category with different counts (alert-metrics.png: "PAA Active 1+ Year" 708 under Application Alerts - PAA and 516 under Grants - Application Alerts). | Category = the alert's catalogue display label (for example "No GMO", "UEI Expiring in 120 / 60 / 30 Days") (alertMetrics.ts:69-72; alertCatalogue.ts:71-76); one row per alert type per day, no application/grant level split. | M |
| G-MGT-09 | Sub-Category values (rule) | Sub-Category list (alphabetical, searchable): All Drawdown Alerts, Approved, Cancelled, Carryover Available, Closed, Closeout Available, Closeout Past Due, Closeout Ready, Due Soon, Full Drawdown in 120 Days, In Progress, …, Reopened, SF - 425 Delinquent, SF-425 Delinquent, SF-425 Delinquent 14+ Days, SF-425 Review, SF-425 Review 14+ Days, UEI Expired, UEI Expiring in 120 Days, UEI Expiring in 30 Days, UEI Expiring in 60 Days, UEI Registration Missing; grid shows "No GMO", "No GMS", "No PAO", "No PO", "NCC 30 Days Until Close", "PAA Active 45+ Days" (A05; alert-metrics-subcategory-open.png, alert-metrics-subcategory-scrolled.png). Payment request statuses (Approved, Cancelled, Due Soon, In Progress…) are part of the metrics (BR-MET-06). | Sub-Category = the stored alert type name only (alertMetrics.ts:62-72), so names are the catalogue names ("UEI Exp 30 Days", "No Draw 90 Days", "Full Draw 120 Days"; alertCatalogue.ts:24-51) and no payment request status rows exist. | M |
| G-MGT-10 | Row order in a day | Within one date: Category ascending, then Sub-Category ascending (alert-metrics.png). | `ORDER BY METRIC_DATE DESC, name ASC` (alertMetrics.ts:65), that is by sub-category only. | S |

### Dashboard Metrics

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-MGT-11 | Page title | "Metrics Dashboard" (A05; dashboard-metrics-post-award-tab.png). | "Dashboard Metrics" (DashboardMetricsPage.tsx:47). | S |
| G-MGT-12 | Tabs | Underline tabs (not pills), normal case: "Post-Award Metrics", "User Metrics"; active tab bold with a navy underline; thin grey line under the tab row (A05). | No tabs (DashboardMetricsPage.tsx:44-79). | S |
| G-MGT-13 | Chart card layout | Charts in a 2-column grid of white cards. Each card: bold title (about 13px), grey subtitle line, download icon top right, data labels on every point/bar, legend at the bottom (A05). | A "PAM totals" tile list and two table-plus-bar lists "Grants by program office", "Active alerts by type" (DashboardMetricsPage.tsx:48-76; BarList at :6-40). No chart cards. | M |
| G-MGT-14 | Post-Award card 1 | Title "Avg Avg # Active Grants with Grantor Assignment Alerts" (sic); subtitle "Resolve GMM Grants in GS vs. MGM Grants in PAM"; lines No GMS Assigned (pink, circle), No GMO Assigned (purple, diamond), No PO Assigned (blue, square), No PAO Assigned (teal, triangle); months Jul '26 to Dec '26 (A05; dashboard-metrics-post-award-tab.png). | Not built. | S |
| G-MGT-15 | Post-Award card 2 | "Avg # Active Grants with Drawdown Alerts"; subtitle "No drawdown & Full drawdrawn may need a nudge or checkpoint"; lines No Draw 90 Days, No Draw 120 Days, No Draw 180 Days, Full Draw 120 Days (A05). | Not built. | S |
| G-MGT-16 | Post-Award card 3 | "Avg # Active Grants with Carryover Alerts"; subtitle "Discretionary Grants not closed and not last budget period with remaining funds"; one line (A05). | Not built. | S |
| G-MGT-17 | Post-Award card 4 | "Avg # Active Grants with Closeout Alerts"; subtitle "Relative to end date in days (Ready: < 90, Period: 90-365, Past Due: > 365)" (A05). | Not built. | S |
| G-MGT-18 | User Metrics card 1 | "User License Distribution"; subtitle "By assigned licence group (Currently 120 of 160 total licenses assigned; 40 remaining)" (numbers are data); blue bars per group OGM, OGM Tech, PO-ANA, PO-FYSB, PO-OTIP, PO-THV; legend "# Licenses Assigned per Group" (A05; dashboard-metrics-user-metrics-tab.png). | Not built. | S |
| G-MGT-19 | User Metrics card 2 | "User Account Status"; subtitle "By assigned licence group, Active vs. Inactive Users"; stacked bars, teal "Active User Account", yellow "Inactive User Account", value labels in segments (A05). | A similar stacked bar exists on the User Metrics page "User Account metrics" tab with green #2da44e / grey #9D9D9D and legend "Active (top segment)" / "Inactive (bottom segment)" (UserMetricsPage.tsx:30-33, :43-103, :352-353). | S |
| G-MGT-20 | User Metrics card 3 | "User Logins per Month"; subtitle "Summary of login counts to PAM"; line (A05). | Only a per-day logins line on User Metrics (UserMetricsPage.tsx:105-173) and a monthly table (:183-205). | S |
| G-MGT-21 | User Metrics card 4 | "Distinct User Logins per Month"; subtitle "Summary of login counts to PAM by distinct users"; line (A05). | Only per-day distinct users on User Metrics (UserMetricsPage.tsx:152-158). | S |

### User Metrics

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-MGT-22 | Page title | No page title; the tab row is the first thing under the top bar (user-metrics-user-accounts.png). | `<h1>` "User Metrics" (UserMetricsPage.tsx:638). | S |
| G-MGT-23 | Tabs (set, order, default) | Pill tabs USER ACCOUNTS, USER LOGINS, USER ACTIVITY, with a rule under the row (A05; user-metrics-*.png). USER ACCOUNTS is first and shown when the page opens (user-metrics-user-accounts.png). | Four tabs User Accounts, User Account metrics, User Activity, User Logins (userMetrics.ts:32-39); default tab is User Account metrics (userMetrics.ts:42-44). | S |
| G-MGT-24 | Summary above tabs | Nothing above the tabs (user-metrics-*.png). | A "6-month trend" card (logins per day chart and monthly table) is drawn above the tabs on every tab (UserMetricsPage.tsx:177-208, :274). | S |
| G-MGT-25 | Grid cards | Each tab shows one white card titled "User Accounts" / "User Logins" / "User Activity" with a navy title and rule (A05). | `<section>` with an `<h2>`, no card (UserMetricsPage.tsx:288-289, :447-448, :546-547). | S |
| G-MGT-26 | User Accounts filters | Search + SEARCH; STATUS box default "Active" (bold) with clear icon; Export, Saved filters, Refresh at the far right (A05). | Select "Status" (Active / Inactive / All), text box "Search by Username", button "Apply"; no icons (UserMetricsPage.tsx:291-306). | S |
| G-MGT-27 | User Accounts columns | Username (link, dotted underline), Status, **Last Login Date & Time** ("12/16/2026 3:17 PM EST"), Portfolio Groups (uppercase, one per line), Role Groups, All Groups (one per line); "–" when empty (A05). | Username plain text, Status, Portfolio Groups, Role Groups, All Groups; no Last Login column; groups comma-joined; empty lists show blank, not "–" (UserMetricsPage.tsx:315-339). | S |
| G-MGT-28 | User Logins filters | Search; TIMESTAMP "Any - Any" (range); USERNAME; STATUS default "Succeeded"; Export, Saved filters, Refresh (A05). | Single-day date "Timestamp", select "Username" ("All usernames"), select "Status" with an extra "All statuses" choice, "Apply"; no search, no icons (UserMetricsPage.tsx:549-575; userMetrics.ts:341-346). | S |
| G-MGT-29 | User Logins headers | Username, "Log In Date & Time" (sorted ↓), "Last Activity Date & Time", "Log Out Date & Time", User Activity Duration, Session Duration, Logout Reason, Status, Source IP, Location, Browser Info, User UUID, Session UUID; long headers wrap to two lines (A05). | "Login Date & Time", "Last Activity Date Time", "Logout Date & Time" (UserMetricsPage.tsx:583-585); no sort arrow. | S |
| G-MGT-30 | User Logins date-times | "12/16/2026 3:17 PM EST" (A05; user-metrics-user-logins.png). | ISO timestamps (UserMetricsPage.tsx:610-612; userMetrics.ts:442, :454-455). | S |
| G-MGT-31 | User Logins captured fields (rule) | Logout Reason "SESSION_EXPIRATION"; Location "Portal"; Source IP, Browser Info, User UUID, Session UUID filled (user-metrics-user-logins.png). | Logout Reason is "Sign out" or blank; Source IP, Location, Browser Info, User UUID, Session UUID always blank ("PAM does not record") (userMetrics.ts:427-453). | M |
| G-MGT-32 | User Activity filters | Search; TIMESTAMP "Any - Any" (range); USERNAME; ACTION; RECORD TYPE NAME; Export, Saved filters, Refresh (A05; user-metrics-user-activity.png). | Single-day Timestamp, Username, **Environment**, **Site URL Stub**, Record Type Name, "Search User Activity", "Apply"; no ACTION filter, no icons (UserMetricsPage.tsx:451-497). | S |
| G-MGT-33 | User Activity header | "Action Type" (A05). | "Type" (UserMetricsPage.tsx:505). | S |
| G-MGT-34 | Action Type values (rule) | View Record List, View Site Record View, View Record Dashboard, View Site Interface (A05). | "Export", "Page visit", "Record visit" (userMetrics.ts:222). | M |
| G-MGT-35 | User Activity timestamp | "12/16/2026 3:17 PM EST", sorted ↓ (A05). | Raw stored time (UserMetricsPage.tsx:527; userMetrics.ts:265); no arrow. | S |

### Payment Review Inboxes (with Add Inbox and Update Inbox Address dialogs)

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-MGT-36 | Add button | Button "ADD GRANT PROGRAM ROUTING" at the top right, on the title row; light grey outlined, small uppercase (A05; payment-review-inboxes.png). | Link "Add Grant Program Routing" (role button) in a paragraph under the title (PaymentReviewInboxes.tsx:32-38). | S |
| G-MGT-37 | Grid card | White card "All Payment Review Inboxes" (A05). | `<section>` with an `<h2>`, no card (PaymentReviewInboxes.tsx:39-40). | S |
| G-MGT-38 | Filter row | Search + SEARCH button; GRANT PROGRAM filter box ("Any"); Saved filters and Refresh at the far right; no Export (A05). | Visible label "Search", text box, a "▼" submit button titled "Filter", and a "↻" refresh link; no SEARCH button, no GRANT PROGRAM filter, no Saved filters (PaymentReviewInboxes.tsx:42-51). | S |
| G-MGT-39 | Column header | "Payment Review Inbox" (A05). | "Owner Emails" (PaymentReviewInboxes.tsx:59). | S |
| G-MGT-40 | Grant Program value | "CODE - NAME" uppercase, for example "AABD - AGED, AID TO THE BLIND AND TO THE TOTALLY AND PERMANENTLY DISABLED", "AH - HEAD START" (A05; payment-review-inboxes.png; lov/grant-programs.csv `code` column). | Shows the stored `grant_program` value as is (PaymentReviewInboxes.tsx:70; paymentReviewInbox.ts:213); the grant data holds plain names (for example "Clean Water" in pam.db). | S |
| G-MGT-41 | Email order in a row | Case-insensitive alphabetical (payment-review-inboxes.png row AE: `acf-…`, `bernard…`, `David…`, `sanjay…`). | `ORDER BY grant_program, email` (binary, so capitalised addresses sort first) (paymentReviewInbox.ts:172, :214). | S |
| G-MGT-42 | Edit icon | Pencil-square icon at the far right of each row; tooltip "Update this Grant Program Routing" (A05; POP-17). | "✎" glyph with title "Update Inbox Address" (PaymentReviewInboxes.tsx:80-86). | S |
| G-MGT-43 | Dialogs are modals | "Add Inbox" and "Update Inbox Address" open as modal dialogs over the grid with a × close at the top right; footer CANCEL (outlined, left) and SAVE (navy, right) separated by a rule (A05; add-inbox-dialog.png, update-inbox-address-dialog.png). | Each form is a separate full page (`?add=1`, `?edit=`) rendered without the grid; no × close; "Cancel" link and "Save" button side by side (PaymentReviewInboxes.tsx:128-249; routes/paymentInboxes.ts:30-47, :68-76). | M |
| G-MGT-44 | Update dialog header | Label "Grant Program" bold, then the program name in normal weight (A05; update-inbox-address-dialog.png). | Label in a plain `<span>`, program name in `<strong>` (reversed weights) (PaymentReviewInboxes.tsx:180-182). | S |
| G-MGT-45 | Email rows | A table with header "Email"; one text box per email, each with a red × in its own right column; no per-row labels, no hint text, no row-limit text (A05; update-inbox-address-dialog.png). | Fieldset legend "Email", hint "Use an address in the … domain.", a visible label "Owner email N" above every box, red ✕ button inline, and "Up to 50 email addresses." (PaymentReviewInboxes.tsx:133, :186-228). | S |
| G-MGT-46 | Add New Email control | Link "+ Add New Email" with a plus-circle icon, under the rows (A05). | Submit button "+ Add New Email" in the default button style (PaymentReviewInboxes.tsx:224-226). | S |
| G-MGT-47 | Allowed email domain (rule) | Only government addresses: pattern `…@acf.hhs.gov` (VAL-12), message "Email must be a valid email address and have an "acf.hhs.gov" domain"; setting `pam.mpa.inbox.allowedDomain` = acf.hhs.gov (SET; A05 "Only government email addresses are allowed as owners"). | Domain read from `PAM_ALLOWED_EMAIL_DOMAIN` (the sign-in setting) with fallback "neevsys.com" (paymentReviewInbox.ts:18, :58-60). | S |

### Payment request email thread

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|

No gap found: the screenshot shows only intake-mailbox behaviour, and every visible part matches.

## ADM — Administration

### Administration menu

Rebuild-only and kept as is (DEC). No Appian screen; compared with FR-ADM-01..04 only.

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|

No gaps.

### User access (users and groups)

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|

No gaps against FR-ADM-01.

### Admin Settings

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-ADM-01 | Settings listed | Admins can view and change the settings in the settings list (FR-ADM-02), which names: pam.mpa.processing, pam.mpa.acceptingEmails, pam.mpa.testMode, pam.mpa.testRecipients, pam.mpa.intakeAddress, pam.mpa.decisionAddress, pam.mpa.deadLetterMailbox, pam.mpa.allowedSenderDomains, pam.mpa.inbox.allowedDomain, pam.mpa.dueHourET, pam.mpa.businessDaysToDue, pam.mpa.excludeHolidays, pam.mpa.reminderTime, pam.mpa.reminderWindowHours, pam.mpa.queueRefreshSeconds, pam.email.testMode, pam.email.bcc, pam.email.noReply, pam.support.mailbox, pam.email.batchSize / waitMinutes / subjectCharCutoff, pam.feature.contactEdit, pam.feature.assignmentEdit, pam.feature.upstreamWriteback, pam.writeback.retryLimit, pam.feature.inactivityEmails, pam.accounts.warningDays / disableDays, pam.metrics.capture, pam.metrics.trendDays / trendDays.uei, pam.reports.trendMonths, pam.grid.maxLoadMore, pam.export.maxRows, pam.history.excludedGrantEvents, pam.history.excludedRecipientEvents, pam.sync.batchSize, pam.sync.retryLimit / waitMinutes, pam.quickLinks, pam.job.[name].enabled (SET section 2). | 12 settings: pam.feature.contactEdit, pam.feature.assignmentEdit, pam.feature.upstreamWriteback, pam.feature.usageCapture, pam.support.mailbox, pam.email.bcc, pam.email.testAdmins, pam.export.maxRows, pam.feature.inactivityEmails, pam.mpa.processing, pam.mode.test, pam.job.alertReceivers (settings.ts:36-136). Most SET keys are missing; three keys are not in SET. | M |

### Email Templates

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|

No gaps against FR-ADM-03.

### Data load monitor

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-ADM-02 | Switch and re-run for every job | "Every job has an on/off switch, can be re-run by an admin" (FR-JOB-07); "re-run a job" (FR-ADM-04). | Only nightly-chain jobs get Turn on/off and Re-run; any other listed job shows "–" in State and Action (dataLoadMonitor.ts:65-77). | S |

## GDP — Grant Detail

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-GDP-01 | Page title | "FAIN: 01CH011663 \| Grant Program: CH \| Program Office: OHS", large (about 24px), normal weight (07 Header; grant-detail-top.png). | contactsByGrant/page.tsx:88 renders "FAIN: {fain} \| Grant Program: {program}" with no "\| Program Office: {office}" part; h1 is 20px bold (layout.ts:525). | S |
| G-GDP-02 | Extra heading and Last Updated | No second heading under the title; no "Last Updated" (07 "Requirements vs the real screen": FR-GDP-03 Last Updated kept off; grant-detail-top.png shows tabs straight under the title). | contactsByGrant/page.tsx:210 adds h2 "Grant Detail - {FAIN}" and :212 adds "Last Updated: {date}" / "Not available". | S |
| G-GDP-03 | SEND EMAIL button | Button at top right, text "SEND EMAIL": white background, navy border, small navy uppercase text; hover adds a light shadow (07 Header; send-email-button-hover.png). | contactsByGrant/panels.tsx:158 is a plain text link "Send Email" (no button class, no border, mixed case). | S |
| G-GDP-04 | Record tabs | Tabs "Grant Information", "Contacts", "History" in normal case, in one row under the title; active tab = navy filled pill with white text and a small pointer under it; inactive = plain dark text (07 Header; grant-detail-top.png). | contactsByGrant/page.tsx:214-222 renders a bulleted `<ul>` of plain links, current tab only marked with aria-current; no pill, no pointer, no styling. | S |
| G-GDP-05 | Two-column layout | Main cards left about 73% width, right rail about 26% (07 "Grant Information tab"). | contactsByGrant/types.tsx:152-154 main is flex 1; rail is fixed `flex: 0 1 320px` (GrantDetailRightRail.tsx:84), so the split is not 73/26. | S |
| G-GDP-06 | Card look and collapse | Every section is a white card with a navy bold title and a grey rule under it. PAM Notes, Financial Summary, Financial Report and Post-Award Amendments (PAA) are collapsible with a chevron "v" before the title; Grant Summary has no chevron (07; grant-detail-top.png, financial-report-and-history.png). | Sections are plain `<section><h2>` without the `.card` class: FinancialSummaryView.tsx:35-36, contactsByGrant/sections.tsx:41-42, :139-140, :196-197; none collapsible (only PAM Notes is a `<details>`, sections.tsx:85). | S |
| G-GDP-07 | Grant Summary card: place, layout, fields | First card in the main column, 3 columns of label (bold) with value under it. Column 1: FAIN; Current Document Number; Current PMS Budget Period ("7/1/2024 - 8/31/2026"); Overall Project Period ("7/1/2020 - 8/31/2026"). Column 2: GS Module ("GMM"); Grant Program ("CH - HEAD START PROJECTS"); ACF Program Office ("OHS - HEAD START"); OGM Portfolio ("SR - SCHOOL READINESS"). Column 3: Funding Opportunity Number ("HHS-2020-ACF-OHS-CH-R01-1746"); ACF Region ("Region 1"); USA Spending Link (07 Grant Summary card; grant-detail-top.png). | GrantDetailRightRail.tsx:86-103 draws "Grant Summary" in the right rail as a one-column `<dl>` with only FAIN, Current Document Number, Current PMS Budget Period, Overall Project Period, Funding Opportunity Number. GS Module, Grant Program, ACF Program Office, OGM Portfolio, ACF Region and USA Spending Link are missing (contactsSection.tsx:152-161 builds only those 7 values). | M |
| G-GDP-08 | USA Spending Link | In Grant Summary column 3: label "USA Spending Link", value a link with text "Open in new tab" (dotted underline), opens in a new tab (07; grant-detail-top.png). | RecordLinks.tsx:24 link text "USASpending"; placed in the Recipient Details card (GrantDetailRightRail.tsx:150-152), no label. | S |
| G-GDP-09 | Financial Summary grid tabs | Two tab buttons "ACTIVE" and "ALL" (uppercase); selected one is navy filled with white text, the other plain navy text (07 Financial Summary; grant-detail-top.png). | FinancialSummaryView.tsx:7 labels "Active"/"All"; :49-55 renders two bare links with no space or separator between them and no tab styling. | S |
| G-GDP-10 | Financial Summary extra totals | Card shows only the tabs and the grid (grant-detail-top.png). | FinancialSummaryView.tsx:37-48 adds a `<dl>` "Total Award Amount", "Total Obligated", "Total Drawn Down", "Available Balance" above the tabs. | S |
| G-GDP-11 | Financial Summary default sort | Default sort Document Number descending, shown by a "↓" arrow in the header (07; grant-detail-top.png). | Rows in insert order: stores/grants.ts:18 `ORDER BY id`; no sort indicator in the header (FinancialSummaryView.tsx:86). | S |
| G-GDP-12 | Obligation Period text | "7/1/2024 - 8/31/2026" (M/D/YYYY, " - " separator, wraps to two lines) (07; grant-detail-top.png). | financialSummary.ts:90-93 builds "{start} to {end}" from the raw stored yyyy-mm-dd values (e.g. "2024-07-01 to 2026-08-31"). | S |
| G-GDP-13 | Financial Summary item count | Footer at bottom right: "**8** items" (count bold) (07; financial-report-and-history.png). | FinancialSummaryView.tsx:127-129 ends after the table; no count. | S |
| G-GDP-14 | Financial Summary empty state | Grid empty text "No items available" (08 MSG-07, [Confirm]; screen not captured). | FinancialSummaryView.tsx:79 "No document numbers to show." | S |
| G-GDP-15 | Financial Report card title | "Financial Report" (financial-report-and-history.png). | contactsByGrant/sections.tsx:42 "SF-425 Financial Reports". | S |
| G-GDP-16 | Financial Report grid tabs | "ACTIVE" / "ALL" tab buttons, same style as G-GDP-09 (financial-report-and-history.png). | contactsByGrant/sections.tsx:43-46 links "Open" / "All". | S |
| G-GDP-17 | Financial Report columns | In order: Document Number, Alerts, Reporting Period, Reporting Frequency, Report Due Date, Report Submit Date, Agency Review Date, Report Status (Report Status right-aligned) (07; financial-report-and-history.png). | contactsByGrant/sections.tsx:11-21: Document Number, Alerts, Report Type (SF-425), Reporting Period, Frequency, Due Date, Submit Date, Agency Review Date, Status; :64 fills the extra column with "SF-425". | S |
| G-GDP-18 | Financial Report ACTIVE rows | ACTIVE lists a submitted report too: row 01CH01166305 / 8/31/2026 / FINAL / due 11/29/2026 / submitted 11/24/2026 / "REPORT CERTIFIED" with "SF-425 Review 14+ Days" (financial-report-and-history.png). Exact rule not written (see open questions). | stores/sf425.ts:58 Open = `submitted = 0`, so submitted/certified reports appear only under All. | S |
| G-GDP-19 | Financial Report default sort | Document Number descending with "↓" arrow (07; financial-report-and-history.png). | stores/sf425.ts:58 `ORDER BY due_date, id`; no sort indicator. | S |
| G-GDP-20 | Financial Report alerts per report | Alerts are per report row: rows of the same document 01CH01166305 show "SF-425 Delinquent 14+ Days", "SF-425 Review 14+ Days" or "–" each (financial-report-and-history.png). | stores/sf425.ts:81 gives every report row all alerts of its document number, so sibling reports show the same badges. | M |
| G-GDP-21 | Financial Report item count | Footer "**8** items" bottom right (financial-report-and-history.png). | contactsByGrant/sections.tsx:74-76 no count. | S |
| G-GDP-22 | PAA card title and tab | Title "Post-Award Amendments (PAA)"; grid tab "ALL" (navy filled) (07; financial-report-and-history.png; rest not captured). | contactsByGrant/sections.tsx:140 "Post-Award Amendments"; :143 text link "Show completed" / "Hide completed". | S |
| G-GDP-23 | Alerts card title | "Alerts" (grant-detail-top.png). | GrantDetailRightRail.tsx:107 "Grant Alerts". | S |
| G-GDP-24 | Alert card icon | Each row: light red background, red left border, red filled circle with a white "!" (07 Right rail; grant-detail-top.png); colours BR-ALR-03 error: background #FFF5F5, icon exclamation-circle #DE0037. | PaymentRequestDetail.tsx:77-81, :103 draws the emoji "❗" (a bare red exclamation mark, no circle). Colours match. | S |
| G-GDP-25 | Grantor Primary Assignments rows | One bordered white row per role (grey border, rounded): role code bold on the left (GMS, GMO, PO, PAO), name right-aligned on the same row (07; grant-detail-top.png). | GrantDetailRightRail.tsx:114-133 a `<dl>` with role on one line and comma-joined name links under it; no row boxes, no right alignment. | S |
| G-GDP-26 | Recipient Details labels | "Recipient" (link, uppercase name), "State/Territory", "EIN" (07; grant-detail-top.png). | GrantDetailRightRail.tsx:144 label "State". | S |
| G-GDP-27 | Rail history feed controls | Above the feed: button "New To Old" with a sort icon and button "Filters" with a funnel icon (07 Right rail; financial-report-and-history.png). | GrantDetailRightRail.tsx:169-190 "Recent Activity" list with no sort or filter controls. | M |
| G-GDP-28 | Rail history event card | Each event a light grey card: gear icon (system event), bold "System", time "Sep 24, 2026 2:00 AM" under it, then the text on its own lines (financial-report-and-history.png). | GrantDetailRightRail.tsx:176-179 one bullet line "{M/D/YYYY h:mm AM ET} **{event type}** by {user} - {detail}"; no icon; an empty user prints "by " instead of "System"; date format differs. | S |
| G-GDP-29 | Event change text | "DocNumber changed from [01CH01166304] to [01CH01166305]." / "PMS Status changed from [RE-OPENED] to [OPEN]." (values in square brackets, ending period) (07; financial-report-and-history.png). | GrantDetailRightRail.tsx:74-78 "{field} changed from {old} to {new}" (no brackets, no period); also used by the History tab (GrantHistory.tsx:203). | S |
| G-GDP-30 | Rail history paging | 5 events per page, pager "1 - 5 of 18" with < and > arrows at bottom right (07; financial-report-and-history.png). | GrantDetailRightRail.tsx:12 shows the latest 10 (GRANT_ACTIVITY_LIMIT), no pager. | S |
| G-GDP-31 | Contacts tab: Primary Assignments cards | Cards in order GMS, GMO, PO, PAO, AO, PI/PD; each shows name (link), email, phone and assignment start/end dates (FR-GDP-10; no Appian shot). | contactsByGrant/contactsSection.tsx:29-37 cards show role, name, email, phone; no start/end dates. | S |
| G-GDP-32 | Contacts tab: Upcoming and Expired grid columns | Name, Phone, Email, Role, Start Date, End Date, Status (Upcoming, Expired), Source (FR-GDP-10). | contactsByGrant/contactsSection.tsx:51-58 order Status, Role, Name, Phone, Email, Start Date, End Date, Source. | S |
| G-GDP-33 | Contacts tab: Grant Associations grid | "Other contacts linked to the grant": Name, Phone, Email, Role, Source (FR-GDP-10). | contactsByGrant/contactsSection.tsx:79-110 and routes/grantHelpers.ts:355-373 list the recipient's other grants (FAIN, Program Office, Status, Project Period End). | M |

## RDP — Recipient Detail

No Appian capture exists for this page (FR-REC-03..05: "Screen capture: none"). Screen_Inventory.md:38 says "Same pattern as Grant Detail".

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-RDP-01 | Send Email action | Action "Send Email" (FR-REC-03), as the Grant Detail header button pattern (Screen_Inventory.md:38; GDP: "SEND EMAIL" top right). | RecipientDetail.tsx:42-48 frame has only the h1 and tabs; no Send Email, though routes/email.ts:56 supports `?recipient=`. | S |
| G-RDP-02 | Right rail layout | Right rail with Recipient Alerts, UEI Status, Recent Activity beside the main cards (FR-REC-03; Screen_Inventory.md:38 same pattern as Grant Detail). | RecipientDetail.tsx:90-160 one column: Summary card, UEI Status card, Related Grants; no rail. | M |
| G-RDP-03 | Recipient Alerts card | Rail card "Recipient Alerts": alert cards (BR-ALR-03 colours/icons, BR-ALR-01 order) (FR-REC-03). | Missing (RecipientDetail.tsx:90-160). | S |
| G-RDP-04 | UEI Status card fields | Fields: UEI, status, expiration date, "Days from UEI Expiration" (FR-REC-03); dates M/D/YYYY (NFR-USE-05, displayFormat.ts). | RecipientDetail.tsx:106-116: no UEI field; labels "UEI Registration Status", "UEI Expiration Date", "Days from Expiration"; expiration date printed raw via orEmptyDash (:112), not M/D/YYYY. | S |
| G-RDP-05 | Recent Activity card | Rail card "Recent Activity": latest recipient events, newest first (FR-REC-03). | Missing on Recipient Information (RecipientDetail.tsx:90-160). | S |
| G-RDP-06 | Recipient Summary card | Title "Recipient Summary"; fields: Recipient name, UEI, State, Business Type, Active Grants, Closed Grants, EIN, Last Modified (FR-REC-03). | RecipientDetail.tsx:91-105 title "Summary"; fields Recipient, UEI, State/Territory, Business Type, EIN; Active Grants, Closed Grants, Last Modified missing. | S |
| G-RDP-07 | Related Grants columns | FAIN, Alerts, Grant Program, Project Period, PMS Status, GMS, GMO, PO, PAO (FR-REC-03). | RecipientDetail.tsx:136-140 FAIN, Status, Grant Program, Program Office, Alert. | M |
| G-RDP-08 | Related Grants alert cells | Alert tags with BR-ALR-02 colours (grid tag colours), as on every grid. | RecipientDetail.tsx:152 plain comma-joined text. | S |
| G-RDP-09 | Contacts tab: Recipient Contacts grid | Columns Name, Phone, Email, Job Title, Active Grants, Source (FR-REC-04). | RecipientDetail.tsx:176-179 (shared ContactGrid) Name, Email, Roles, Active Grants. | S |
| G-RDP-10 | Contacts tab: Grantor Contacts grid | Columns Name, Phone, Email, Role, Active Grants (FR-REC-04). | Same ContactGrid, RecipientDetail.tsx:176-179: Name, Email, Roles, Active Grants. | S |
| G-RDP-11 | Contacts tab: Add Recipient Contact | "Add Recipient Contact" button (FR-REC-04), behind pam.feature.contactEdit, off (D-011; PERM-14). | RecipientDetail.tsx:199-205 no button (none even with the switch on). | S |
| G-RDP-12 | Record tabs style | Same pattern as Grant Detail (Screen_Inventory.md:38): normal case "Recipient Information", "Contacts", "History"; active = navy pill with pointer (07 Header). | GrantHistory.tsx:232 uses `.view-tabs`, styled uppercase 10px bold (layout.ts:598-600). | S |

## CDP — Contact Detail

No Appian screenshot of Contact Detail exists (PAM_04_Contacts_Assignments_Email.md: "Screen capture: none; layout from the written specification"). Expected values come from FR-CON-04 / 04b, BR-ASG-02/03, LOV and S.

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-CDP-01 | Contact Summary: Job Title | The contact's Job Title (FR-CON-04 "Contact Summary: Job Title, …"; the field entered in Add Recipient Contact, FR-CON-05 step 2). | Shows the assignment role codes joined, e.g. "AO, PI/PD" (`jobTitle: uniq(recipientRows.map((r) => r.role))`, src/stores/contacts.ts:509; shown at src/ContactDetail.tsx:48), although `job_title` is stored on grant_assignment (src/stores/contacts.ts:136). | S |
| G-CDP-02 | Contact Summary: Department | The contact's Department (FR-CON-04; FR-CON-05 field "Department"). | Shows the program offices of the contact's grants (`departments: uniq(...programOffice)`, src/stores/contacts.ts:511; src/ContactDetail.tsx:53); the stored `department` column is not read. | S |
| G-CDP-03 | Comment card | Recipient contact shows a "Comment" card with the contact's comment (FR-CON-04; FR-CON-06 AC2: Comment is editable for every recipient contact). | Static text "No comments." always (src/ContactDetail.tsx:84-87); the stored `comment` (src/stores/contacts.ts:136, :231) is never shown, so an edit saved via Edit Recipient Contact never appears. | S |
| G-CDP-04 | Edit button when switch is off | Edit is hidden when pam.feature.contactEdit is off ("Since release R19 the Add Recipient Contact and Edit Contact actions are hidden in Production", FR-CON-00; PERM-15 "Same switch"). | A disabled "Edit" button plus the text "Contact editing is currently turned off." (src/ContactDetail.tsx:74-79). | S |
| G-CDP-05 | Role values | Role labels from the LOV: GMS Assignment, GMO Assignment, PO Assignment, PAO Assignment (grantor-roles.csv), Grant PI/PD (recipient-roles.csv); AO shown as "AO" on the Appian panels (PNG by-grant-panel-open). | Raw codes "GMS", "PI/PD", "AO" in Primary Assignments and Grant Associations (src/ContactDetail.tsx:123, :163); the label helper `assignmentRoleLabel` (src/contactsByGrant/filters.tsx:18) is not used. | S |
| G-CDP-06 | Project Period | The grant's project period, as M/D/YYYY-M/D/YYYY (FR-CON-04 column "Project Period"; S "Formats": "Period: M/D/YYYY-M/D/YYYY"). | The assignment's own start and end dates joined with " - " in stored yyyy-mm-dd form (src/stores/contacts.ts:497-498, :504, :521), although the grant record holds its project period (projectPeriodStart / projectPeriodEnd, src/stores/grantModel.ts:35). | S |
| G-CDP-07 | Date formats | Dates M/D/YYYY (Start Date, End Date); Last Updated as date-time M/D/YYYY h:mm AM/PM (S "Formats"). | Printed as stored strings (src/ContactDetail.tsx:61, :128-129; values from src/stores/contacts.ts:505-506, :514). | S |
| G-CDP-08 | Active / All toggle look | Grid-level tabs "ACTIVE" / "ALL" inside the Primary Assignments card above the grid (S "Tabs": "Grid-level tabs (ACTIVE / ALL) sit inside the card above the filters"); switching needs no extra button. | A "Show" fieldset with two radio buttons and an "Apply" button (src/ContactDetail.tsx:91-105). | S |
| G-CDP-09 | Cards | Contact Summary, Comment, Primary Assignments and Grant Associations are white cards with 18px semibold #264A64 titles and a 1px #E5E5E5 rule, on the grey #F0F0F0 page (S "Card"; Screen_Inventory.md: "Summary card plus …"). | Plain `<section>`s inside the global white `main` sheet (src/ContactDetail.tsx:41-183, src/layout.ts:523); no `card` class. | S |
| G-CDP-10 | Visible captions | Grid shows header, rows, nothing above the header (S "Grid"). | Visible captions "Active assignments" / "All assignments" and a second "Grant Associations" under the same-named heading (src/ContactDetail.tsx:107, :149; caption visible via src/layout.ts:530). | S |

## PRD — Payment Request Detail (and its dialogs)

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-PRD-01 | Page title | Title is the Request ID only, bold, e.g. "PA-00000110-20261215" (08D Page frame; detail-*.png). | `PaymentRequestDetail.tsx:412` renders `Payment Request ${row.requestNumber}`; `routes/payments.ts:166` also uses "Payment Request …" as the shell title. | S |
| G-PRD-02 | Section order | Order top to bottom: title; one row with page tabs (left) and action buttons (right); then the banners, full width; then the two columns (08D Page frame; all detail-*.png). | Banners section is rendered first (`PaymentRequestDetail.tsx:414-488`), the tabs + actions row after it (`:490-552`). | S |
| G-PRD-03 | Page tabs hover | Pill tabs REQUEST INFORMATION, EMAILS, NOTES, HISTORY; active = navy filled; hover on an inactive tab = light grey box with border (08D; detail-overdue-needs-routing.png shows HISTORY hovered). | Tabs uppercase with active fill (`layout.ts:598-600`), but no hover box style for inactive tabs. | S |
| G-PRD-04 | Action button look | Buttons at top right are light grey outlined, small uppercase buttons in one row (e.g. "APPROVE  REJECT  UPDATE ROUTING  UPDATE REQUEST  CANCEL") (08D; detail-in-review-routed.png). | Actions are plain `<a role="button">` links (`PaymentRequestDetail.tsx:512-549`); no style rule for `a[role=button]` exists in `layout.ts` (button styles at `layout.ts:575-580` target `button`/`.btn` only), so they render as text links. | S |
| G-PRD-05 | Action button tooltip | Hover on CONFIRM RETURN OF FUNDS shows tooltip "Confirm Return of Funds - Process a Return of Funds" (08D; detail-return-of-funds-actions.png). Tooltips of the other buttons: not specified. | No `title`/tooltip on any action (`PaymentRequestDetail.tsx:523-527`). | S |
| G-PRD-06 | Actions when Request Reason is empty | Routed / In Review with Request Reason "–": APPROVE, REJECT, UPDATE ROUTING, UPDATE REQUEST, CANCEL (detail-in-review-routed.png; DEC "reason not Return of Funds"). No CONFIRM RETURN OF FUNDS. | `PaymentRequestDetail.tsx:281-283` returns Approve, Reject, **Confirm Return of Funds**, Update Routing, Update Request, Cancel for an empty reason. | S |
| G-PRD-07 | Overdue banners | Overdue and not routed: only the red banner "Approval is overdue (as per three business day rule by 8 PM ET). Please cancel this request and follow up with the Requestor to resubmit if necessary." — no yellow needs-routing banner (detail-overdue-needs-routing.png; 08D Actions by state). | `paymentRequestAlerts.ts:299-301` pushes the yellow needs-routing banner first, then `:311-313` adds the red one, so an overdue Needs Routing request shows both. | S |
| G-PRD-08 | Due banner colour | "Approval due in N business days." is a yellow warning banner with the warning triangle, same style as the needs-routing banner (08D Banners; detail-needs-routing.png, detail-in-review-routed.png). | Tone `blue` (`paymentRequestAlerts.ts:321`). | S |
| G-PRD-09 | Banner style (all states) | Detail-page card style: warning = background #FFFBF4, exclamation-triangle icon #FFA800, amber left bar; error = background #FFF5F5, exclamation-circle icon #DE0037, red left bar; success = background #ECF3EC, check icon #005C0F, green left bar; text in normal dark body colour (BR-ALR-03 colours, which match detail-needs-routing.png, detail-overdue-needs-routing.png, detail-return-of-funds-finalized.png). | `PaymentRequestDetail.tsx:19-39` uses the grid-tag palette (BR-ALR-02: #FAF3D1/#7A591A, #E7F6F8/#2E6276, #F4E3DB/#B50909, #ECF3EC/#005C0F) with the text tinted in that colour and no icon (`:422-431`). | S |
| G-PRD-10 | Alert cards on the page | Detail page shows no alert cards; state is shown only by the banners (all detail-*.png). | `AlertCards` rendered in the banners area (`PaymentRequestDetail.tsx:416-420`) and again inside Grant Summary (`:606-610`), e.g. "Payment Request Needs Routing", "Payment Request Overdue". | S |
| G-PRD-11 | Return of Funds finalized banner | Green success banner with check icon, four lines: **"Return of Funds Selected"** / "Note: <chosen response>" (e.g. "Note: ACF will not reopen the document number. Please process funds as miscellaneous receipts.") / "By: <user email>" / "On: 12/17/2026" (detail-return-of-funds-finalized.png; 08D Banners). | Blue banner (`PaymentRequestDetail.tsx:433-443`, `bannerStyle('blue')`); response line has no "Note: " prefix; no "By:" and no "On:" lines (decision stamp is read only for Approved/Rejected/Cancelled, `routes/payments.ts:131-136`). | S |
| G-PRD-12 | Status Tracker look | Card titled "Status Tracker"; four circles on one line. Done: green filled circle with white check, green label, green line to the next step. Current: navy filled circle, navy bold label. Problem step: orange circle with "!", navy bold label. Future: grey circle, grey label, grey line (08D Status Tracker; detail-*.png). | Coloured filled boxes (`layout.ts:637-642`), no circles/icons/connecting line; no visible "Status Tracker" heading (only `aria-label`, `PaymentRequestDetail.tsx:556-568`). | S |
| G-PRD-13 | Status Tracker labels per state | Not routed: "Request Received" ✓ – "Needs Routing" (!) – "In Review" – "Decision". Routed, waiting: "Request Received" ✓ – "Routed" ✓ – "In Review" (current) – "Decision". Return of Funds done: "Request Received" ✓ – "Routed" ✓ – "Reviewed" ✓ – "Return of Funds Finalized" ✓, all green (08D Status Tracker; detail-return-of-funds-finalized.png). | Fixed labels `['Request Received', 'Needs Routing / Routed', 'In Review', 'Decision']` (`PaymentRequestDetail.tsx:194`); a decided request is at "Decision" as *current*, earlier steps completed (`:205-207`, `:220-223`); no "Routed", "Reviewed" or "Return of Funds Finalized" label. | S |
| G-PRD-14 | Request Summary card | Card "Request Summary", one row of four label/value pairs in order: Received Date, Due Date, Request Reason, Requested Amount (08D; detail-*.png). | Vertical `<dl>` with extra rows "Status" (`PaymentRequestDetail.tsx:575-576`) and "Other Detail" (`:583-584`); not a card. | S |
| G-PRD-15 | Date format on the page | Received Date "12/15/2026 12:37 PM", Due Date "12/18/2026 8:00 PM" — no zone suffix (08D Request Summary; detail-needs-routing.png). | `formatEtDateTime` appends " ET" (`PaymentRequestsQueue.tsx:248`), used at `PaymentRequestDetail.tsx:578,580` → "12/18/2026 8:00 PM ET". | S |
| G-PRD-16 | Empty value | Missing Request Reason / Requested Amount shows "–" (08D Request Summary; detail-in-review-routed.png, detail-overdue-needs-routing.png). Empty CC in Original Email shows nothing after "CC:". | `shown()` prints "Not available" (`PaymentRequestDetail.tsx:291-292`); Original Email To/Cc fall back to "Not available" (`:678,680`). | S |
| G-PRD-17 | Financial Summary card | Only when the request is routed to a grant. Row 1: Budget Period ("10/1/2024 - 9/30/2025"), PMS Status ("OPEN"), CAN (one per line, e.g. "G9925CS" / "G9926CS"), Remaining Amount. Row 2: Authorized Amount, Charged Amount, Disbursed Amount (under CAN), Expired Amount. Currency "$84,784,693.00" (08D Financial Summary; detail-in-review-routed.png, detail-return-of-funds-actions.png). | Always shown; placeholder text "The FR-GDP-06 financial columns are not available yet." and a FAIN / Document Number table (`PaymentRequestDetail.tsx:640-665`). | M |
| G-PRD-18 | Original Email Request card | Card "Original Email Request": bold inline labels "From:", "Sent:" ("12/15/2026 12:37 PM EST"), "To:", "CC:", "Subject:", each value on the same line as plain text; then bold "Body:" and the body as sent (08D; detail-needs-routing.png). | Two-column `<dl>` (`PaymentRequestDetail.tsx:671-683`), label "Cc" not "CC", From shown as "Name <link>" (`:295-304`), no "Body:" label (`:684`), not a card. | S |
| G-PRD-19 | Right column by routing state | Not routed: right column has only the "Notes" card (notes icon + "No notes to display"). Routed: right column has "Payment Request Owner(s)" card then "Grant Summary" card, no Notes card (08D Page frame; detail-needs-routing.png vs detail-in-review-routed.png). | Notes card always on the right, text only, no icon (`PaymentRequestDetail.tsx:805-810`); Owners and Grant Summary always in the left column (`:590-635`). | S |
| G-PRD-20 | Owner(s) card | Title "Payment Request Owner(s)", bold label "Owner(s)", then each owner email on its own line as plain text (08D; detail-in-review-routed.png). | Heading "Owners", bulleted mailto links, empty text "No owners assigned." (`PaymentRequestDetail.tsx:590-601`). | S |
| G-PRD-21 | Grant Summary card | Vertical label/value list in order: FAIN (link), Current Document Number, Current PMS Budget Period ("3/1/2026 - 2/28/2027"), Overall Project Period ("3/1/2025 - 2/28/2030"), Grant Program ("CSE - CHILD SUPPORT ENFORCEMENT - STATES"), Grant Type ("Discretionary" / "Non-Discretionary"), GMM/MGM ("GMM"), OGM Portfolio, … (rest cut off in screenshot) (08D; detail-in-review-routed.png). | Table with columns FAIN, Recipient, Grant Program, Document Number (`PaymentRequestDetail.tsx:603-635`); no budget period, project period, grant type, GMM/MGM, OGM Portfolio. | M |
| G-PRD-22 | Dialog frame (all dialogs) | Modal over the page: navy bold title with a rule under it, "×" close at top right, body, footer above a rule with the secondary action outlined at left (CANCEL / BACK) and the primary action navy filled at right (NEXT / CONFIRM), uppercase (update-routing-dialog.png, confirm-update-routing.png, return-of-funds-dialog.png). | Each dialog is a separate full page `<main><section role="dialog">` with an `<h1>`, Cancel as a plain link and the submit button inline (`UpdateRoutingDialog.tsx:76-215`, `ReturnOfFundsDialog.tsx:98-171`, `ApproveDialog.tsx:34-56`, `RejectDialog.tsx:18-91`, `CancelDialog.tsx:16-55`, `UpdateRequestDialog.tsx:29-117`). | M |
| G-PRD-23 | Update Routing title | Title "Update Routing" (update-routing-dialog.png; 08D Update Routing dialog). | "Update Routing Info" (`UpdateRoutingDialog.tsx:78`; page title `routes/paymentUpdates.ts:119`). | S |
| G-PRD-24 | Routing option label | Bold "Select Routing Option *" (required asterisk), radios "Document Number" / "Sub Account and Payee Account Numbers" (update-routing-dialog.png). | Legend "Routing option" without asterisk (`UpdateRoutingDialog.tsx:86`). | S |
| G-PRD-25 | Routing input fields | Only the field(s) for the chosen option: "Document Number *" text box for Document Number; the two account-number boxes for the other option (08D; update-routing-dialog.png). Labels of the two account boxes: not specified. | All three boxes always shown, labels without "*" ("Document Number", "Subaccount Number", "Payee Account Number") (`UpdateRoutingDialog.tsx:115-171`). | S |
| G-PRD-26 | Confirm Update Routing content | Title "Confirm Update Routing". Text "Based on your provided Document Number, the Payment Request will be routed to the following grant and recipient:". Centered box "Your Provided Document Number" + value. Card "Linked Information" in three columns: Grant Number (one per line, e.g. "2601INSCSS" / "2501INSCSS") and Budget Period; PMS Status and Recipient; Owner(s) (one email per line). BACK left, CONFIRM right (confirm-update-routing.png; 08D). | Title "Confirm Updated Routing Info" (`UpdateRoutingDialog.tsx:25`); no intro text; `<dl>` Document Number / "FAIN(s)" comma-joined / Recipient, then a FAIN / Recipient / PMS Status table (`:34-59`); no Budget Period, no Owner(s); `RoutingMatch` carries only fain, recipient, pmsStatus (`mpaUpdateRouting.ts:67-77`). | M |
| G-PRD-27 | After Update Routing confirm | "Action completed" toast (08D Update Routing dialog). | Plain 303 redirect to the detail page, no message (`routes/paymentUpdates.ts:187`). | S |
| G-PRD-28 | Return of Funds dialog text | Two paragraphs: "Please confirm the return of funds for this payment request. PMS will be notified of the decision at email address <requester email>." and "If you need to undo or change your return of funds decision, contact PMS directly through Outlook as it cannot be changed via PAM. (Tip: Check your inbox and Reply All as you will be CC'd on the decision email back to PMS.)" (return-of-funds-dialog.png; 08D). | Single line "PMS will be notified once the decision is made." (`ReturnOfFundsDialog.tsx:123`, `paymentRequestAlerts.ts:124`). | S |
| G-PRD-29 | Return of Funds dialog fields | Bold "Response to Request" with the two radios only; no other field (return-of-funds-dialog.png). | Adds a "Decision Note" textarea (`ReturnOfFundsDialog.tsx:149`, `ApproveDialog.tsx:20-28`). | S |
| G-PRD-30 | Return of Funds CONFIRM state | CONFIRM is disabled (grey) until a response is chosen (return-of-funds-dialog.png; 08D). | Confirm always enabled (`ReturnOfFundsDialog.tsx:151`); an empty choice is caught only after submit ("A value is required", `routes/paymentUpdates.ts:303-305`). | S |
| G-PRD-31 | Return of Funds first step (missing values) | When Request Reason or Requested Amount is empty, the Update Request form opens first: Request Reason dropdown (BR-MPA-30 list), Other Reason (2–32 chars, only for Other), Requested Amount, "A value is required" on each empty field, then Next (FR-MPA-08/FR-MPA-06; BR-MPA-22). | Own form with free-text "Request Reason", "Other Detail", "Subaccount Number", "Payee Account Number" text boxes (`ReturnOfFundsDialog.tsx:90-116`); only emptiness is checked (`routes/paymentUpdates.ts:219-224`). | S |
| G-PRD-32 | Approve / Reject first step | "Approve → if Request Reason or Requested Amount is empty, the Update Request form opens first … → Next → Confirm Approval" (FR-MPA-08; Reject "Same as Approve", FR-MPA-09). With both values set, Confirm Approval (or the rejection reason) opens directly. | Update Request form is always shown first, also when both values are valid (`routes/paymentDecisions.ts:101-103` Approve, `:288` Reject). | S |
| G-PRD-33 | Update Request dropdown placeholder | Dropdown placeholder "--- Select ---" (08V §3 "Other labels"). | "Select a reason" (`UpdateRequestDialog.tsx:52`). | S |
| G-PRD-34 | Server rule: actions by state | Needs Routing (not overdue): only Update Routing, Update Request, Cancel; reason Return of Funds: no Approve/Reject (DEC; FR-MPA-05). | `requestActionAllowed` allows Approve/Reject on any undecided, not-overdue request with reason and amount set, including Needs Routing and reason Return of Funds (`mpaDecision/actions.ts:67-73`); only the button list hides them. | S |
| G-PRD-35 | Server rule: who may act | D-002: anyone in the payment approval group can act on any open request (DEC Open decisions). | Cancel is owners-only (`routes/paymentDecisions.ts:388`); Confirm Return of Funds is owners-only (`mpaDecision/update.ts:104-105`). A Needs Routing request has no owners, so nobody can cancel it, although Cancel is its only action once overdue. | S |
| G-PRD-36 | Due-time settings | Due = 8:00 PM ET on the 3rd business day; settings `pam.mpa.dueHourET` = 20, `pam.mpa.businessDaysToDue` = 3, `pam.mpa.excludeHolidays` built but off (DEC "D-003; holiday setting built but off"; 10-mpa-settings.md:63-65; lov/app-settings.csv rows 11-13). | Hour and day count hard-coded (`mpaRouting/dueTime.ts:26`, `:82`); no holiday setting or calendar anywhere (`dueTime.ts:2-3`, `paymentRequestAlerts.ts:41-42` comments only). | M |

## EML — Send Email (and its dialogs)

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-EML-01 | Opens as a modal | Modal over the grant page: grey page behind, white dialog, title "Send Email" (about 24px) top left, "×" close top right, grey rule under the title (07 Send Email dialog; send-email-template-list.png). | SEND EMAIL navigates to a separate page (contactsByGrant/panels.tsx:158 → routes/email.ts:30, 272); no ×, no backdrop. | M |
| G-EML-02 | Dialog title text | "Send Email" (send-email-template-list.png). | SendEmail.tsx:310 h1 "Send Email - {FAIN or recipient name}". | S |
| G-EML-03 | Template default | "Select Template" dropdown starts on "--- Select a Template ---" in italics (07; send-email-template-list.png). | SendEmail.tsx:330-336 has no placeholder option; routes/email.ts:92 defaults to "custom", so the form opens on "Custom Blank". | S |
| G-EML-04 | Template options and order | "--- Select a Template ---", then "Custom Blank", then only this grant's alert templates, e.g. "Grant FFR SF-425 Submission Overdue"; open list highlights the option navy with white text (07; send-email-template-list.png, send-email-template-custom-selected.png). | SendEmail.tsx:331-335 lists the alert templates first by stored name (seed.ts:193 "SF-425 Submission Overdue") and "Custom Blank" last. | S |
| G-EML-05 | Template choice applies at once | Choosing an option fills Subject and Message right away; no extra button (send-email-template-custom-selected.png, send-email-sf425-template.png). | SendEmail.tsx:326-339 a separate GET form with an "Apply template" button that reloads the page. | S |
| G-EML-06 | State before a template | Subject is hidden; Message is a grey disabled area with italic "Select a template to create and edit your message."; the "Select ... Contacts (On Grant)" links are not shown yet (07; send-email-template-list.png). | Subject always shown (SendEmail.tsx:361-365); editor always editable (:413-429); both contact links always shown (:376-397). | S |
| G-EML-07 | Subject field | Label "Subject *"; placeholder "Enter Subject Text" (italic grey) (07; send-email-custom-blank.png). | SendEmail.tsx:362-363 label matches; no placeholder. | S |
| G-EML-08 | From field | Label "From"; read-only grey box holding the signed-in user's email (07; send-email-custom-blank.png). | SendEmail.tsx:366-369 plain paragraph text, no box. | S |
| G-EML-09 | To / CC boxes and chips | "To *" and "CC *": grey box listing chips "<name> \| <email>", one chip per line, light grey chips with a thin grey border and small radius (07; send-email-custom-blank.png). | SendEmail.tsx:170-178, 249-257 rounded 12px pills (#f0f0f0, border #8a8a8a) above a free-text input (:373, :388) and the hint "Separate each email address with a semi-colon (;)" (:374, :389). | S |
| G-EML-10 | To pre-fill source | To is pre-filled with all recipient contacts of the grant (from the grant's Contacts tab); the picker shows 7 contacts with Role "–" (07; recipient-contacts-picker.png). | routes/email.ts:81 takes only assignments with role AO or PI/PD, so recipient contacts without those roles are left out. | S |
| G-EML-11 | No BCC row | Dialog shows From, To, CC only; no BCC field (send-email-custom-blank.png). BCC of the shared mailbox still applies (BR-EML-04). | SendEmail.tsx:399-402 shows "BCC" and the mailbox address. | S |
| G-EML-12 | Contact picker dialogs | Link under To "Select Recipient Contacts (On Grant)" and under CC "Select Grantor Contacts (On Grant)", dotted underline (send-email-contact-links.png). Each opens a dialog: title "Recipient Contacts for <RECIPIENT NAME>" / "Grantor Contacts for <RECIPIENT NAME>", "×" close; grid with select-all checkbox, Name (link, sorted ascending, "↑"), Email (dotted underline), Role ("–" if none); footer "N selected" left, "N items" right; buttons at the bottom (two left, one right; labels cut off) (07; recipient-contacts-picker.png, grantor-contacts-picker.png). | SendEmail.tsx:259-295 an inline `<details>` disclosure (summary styled solid underline #1a5ea8, :271) with plain checkbox rows "{name} ({role}) - {email}"; no dialog, title, grid, sort, counts or buttons. | M |
| G-EML-13 | Grantor picker contents and lock | Lists the grant's grantor staff (8 in the shot, more than GMS/GMO/PO/PAO) plus the signed-in user; only the signed-in user is ticked, and that box is greyed (cannot be removed): "1 selected", "8 items" (07; grantor-contacts-picker.png). | routes/email.ts:83-88 offers only GMS, GMO, PO, PAO plus the sender (role "Signed-in user"); the sender's checkbox is enabled and can be unticked (SendEmail.tsx:280-287). | S |
| G-EML-14 | Message toolbar | Icon buttons in groups: B, I, U, S (strike) \| link icon \| numbered list, bullet list \| table icon; info icon "ⓘ" at the far right; active style = navy filled (B in send-email-custom-blank.png) (07). | SendEmail.tsx:182-191, 406-412 text buttons "B", "I", "U", "S", "Link", "1.", "•", "Table" as secondary buttons; no groups, no info icon. | S |
| G-EML-15 | Custom Blank body | Editable message that starts with the user's signature in bold inside the editor: "<name>" / "<email>" (two bold lines); no other text (07; send-email-custom-blank.png). | routes/email.ts:265 empty body for custom; the signature is drawn outside the editor (SendEmail.tsx:435-441) and the closing "If you have any questions, please contact your Grants Management Team. Thank you," is also drawn outside it (:432-434). | S |
| G-EML-16 | No pop-up on Custom Blank | Choosing "Custom Blank" shows no pop-up (send-email-template-custom-selected.png, send-email-custom-blank.png). | SendEmail.tsx:341-348 shows the POP-10 dialog "You have selected the Custom Email template. Review and fill in the message body before sending." with OK, on select and on load (:239). | S |
| G-EML-17 | SF-425 template body | "Hello," / "This is a courtesy message to inform you that your Federal Financial Report (FFR) SF-425 for grant 01CH011663 is overdue." / "Please submit your financial report as soon as possible through Payment Management Services (PMS) to resolve compliance issues." with "Payment Management Services (PMS)" a link (email-templates/sf-425-submission-overdue.html: https://pmsapp.psc.gov/pms/app/login) / "The following FFR SF-425 submission(s) is/are overdue:" / table / "If you have any questions, please contact your Grants Management Team." / "Thank you," — paragraphs separated by blank lines (07; send-email-sf425-template.png, send-email-sf425-body.png). | seed.ts:193-200 body starts "This is a notice that your ..." (no "Hello,", "notice" not "courtesy message"), no PMS link, ###FFRItems### inline in the same sentence; body drawn as plain text lines (SendEmail.tsx:426-428). | S |
| G-EML-18 | SF-425 items table | A bordered 4-column table under the sentence: Award Number \| Reporting Period \| Reporting Frequency \| Report Due Date; Award Number = document number (e.g. 01CH01166304) (07; send-email-sf425-table.png). | SendEmail.tsx:108-111 pipe-separated text ("Award Number \| Reporting Period \| ..."), one line per report. | S |
| G-EML-19 | SF-425 items: which rows, order | 6 rows = every report with an SF-425 alert, including the submitted one with "SF-425 Review 14+ Days": (04, 8/31/2026, SEMI-ANNUAL, 9/30/2026), (04, 8/31/2026, FINAL, 11/29/2026), (05, 6/29/2026, FINAL, 9/27/2026), (05, 6/29/2026, FINAL, 10/27/2026), (05, 8/31/2026, SEMI-ANNUAL, 9/30/2026), (05, 8/31/2026, FINAL, 11/29/2026): Document Number ascending, then Reporting Period, then Due Date (send-email-sf425-table.png vs financial-report-and-history.png). | stores/sf425.ts:19 only `submitted = 0 AND due_date < today`, `ORDER BY due_date, id`. | S |
| G-EML-20 | SF-425 items: date format | Reporting Period and Report Due Date as M/D/YYYY ("8/31/2026", "9/30/2026") (send-email-sf425-table.png). | SendEmail.tsx:110 prints the stored values as is; due_date is stored yyyy-mm-dd (stores/sf425.ts:19 compares it with an ISO date). | S |
| G-EML-21 | Footer buttons | "CANCEL" outlined, bottom left; "SEND" navy filled, bottom right; uppercase; footer under a grey rule (07; send-email-template-list.png). | SendEmail.tsx:445-448 "Cancel" / "Send" in mixed case; no rule. | S |
| G-EML-22 | Cancel / × behaviour | Closes the dialog; the user stays on Grant Detail (07: modal over the grant page). | SendEmail.tsx:307, 446 Cancel goes to the /grants or /recipients list. | S |
| G-EML-23 | Sent confirmation dialog | Small "Action completed" toast at the top; dialog with a large green circle and white thumbs-up, title "Email Sent", text "Your email was successfully sent to <names>." then "A copy has also been sent to your inbox."; grey rule; "CLOSE" navy button bottom right (07 After Send; email-sent-confirmation.png). | routes/email.ts:238-244 a new page: h1 "Email sent", 'Your email "{subject}" was sent.', "Email sent to {addresses}", link "Confirm"; no toast, icon or dialog. | S |
| G-EML-24 | Names in confirmation | Display names (not addresses), comma-separated, CC names first then To names, ending with a period: "…sent to <name>, <name>, … <name>." (email-sent-confirmation.png). | routes/email.ts:242 addresses joined with "; ", To first then CC (in test mode the test list). | S |
| G-EML-25 | After CLOSE | Back on the same Grant Detail page, with the new email in its History (07 After Send). | routes/email.ts:243 "Confirm" goes to the /grants (or /recipients) list. | S |
| G-EML-26 | Add Recipient Contact link on no-contacts message | Add Recipient Contact follows pam.feature.contactEdit, off (FR-GDP-01 AC2; D-011; PERM-14). | SendEmail.tsx:321 and :381 always show "Add Recipient Contact" / "Add a recipient contact" links, even with the switch off. | S |

## JOB — Daily emails and jobs

| ID | Part | Appian (expected, exact values) | Ours now (file:line) | Size |
|---|---|---|---|---|
| G-JOB-01 | N-01 recipients per email | One assignment email with all recipients in To (email-assignment-n01.png shows a single email with several To addresses). | One email per recipient (`mpaRouting/route.ts:203-207`; `mpaRouting/emails.ts:116` `to: [to]`). | S |
| G-JOB-02 | N-01 body formatting | "Hello," / intro paragraph ending "…A decision is due within three (3) business days." with "(3) business days." in bold / field lines with **bold** labels each on its own line: "Payment Request ID:", "Date Received:", "Date Due By:", "Grant #:", "Document #:", "Recipient Name:", "Requested Amount:" (email-assignment-n01.png; 08D Emails). | Bulleted `<ul><li>` list with unbold labels; intro all plain (`mpaRouting/emails.ts:99-103`). | S |
| G-JOB-03 | N-01 date values | Date Received "12/15/2026 12:37 PM EST"; Date Due By as date, time and zone (screen shows "12/18/2026 12:37 PM EST", see open question) (email-assignment-n01.png). | Date only, "YYYY-MM-DD" (`mpaRouting/route.ts:192` `dayKey`, `:194` `etDateString`). | S |
| G-JOB-04 | N-01 Grant # separator | Several grants joined with ";" and no space: "2601INSCSS;2501INSCSS" (email-assignment-n01.png). | Joined with ", " (`mpaRouting/route.ts:50`). | S |
| G-JOB-05 | N-01 Requested Amount | Currency "$12,545.00" (email-assignment-n01.png). | Raw text matched by `/\$[0-9.,]*/` (e.g. "$12545") (`mpaIntake/parse.ts:65`, passed at `mpaRouting/route.ts:198`). | S |
| G-JOB-06 | N-01 Recipient Name | The grant's recipient, e.g. "DEPARTMENT OF CHILD SERVICES" (email-assignment-n01.png; same value as Confirm Update Routing "Recipient"). | At intake: the transport field `recipientName` (`mpaIntake/parse.ts:151`, used via `mpaIntake/process.ts:37-41` → `route.ts:197`), not the grant record; only Update Routing passes the grant recipient (`routes/paymentUpdates.ts:166`). | S |
| G-JOB-07 | N-01 action links | Links sit inside the sentences: "**Approve** or **Reject** this request by clicking on the preceding links. The decision will be communicated to PMS and a confirmation email will be generated." (Approve, Reject = links); "**Cancel** if this request was created (1) erroneously, …" (Cancel = link); "Additionally, you can **view this request here**." (link) (email-assignment-n01.png; 08D). | Two plain paragraphs, then a separate paragraph of three links "Approve Reject Cancel", then "You can view this request here." with only "here" linked (`mpaRouting/emails.ts:104-107`). | S |
| G-JOB-08 | N-01 original email block | Horizontal rule, then bold labels "From:" (link), "Sent:" ("12/15/2026 12:37 PM EST"), "To:" (link), "CC:", "Subject:", then the body; no "Original email" heading (email-assignment-n01.png; 08D "the original email quoted under a rule"). | `<b>Original email</b>` heading, unbold labels, Sent is the raw stored timestamp (`mpaRouting/emails.ts:109-112`; `route.ts:160`). | S |
| G-JOB-09 | N-02 pre-filled decision body | "===================================================" / "\*\*\*DO NOT EDIT THIS MESSAGE\*\*\*" / "The following information will be sent to PAM for processing:" / "Decision: …" / "Payment Request ID: …" / "Decision Key (DO NOT EDIT): …" / "===================================================" (08V N-02; FR-MPA-13; n-02-decision-reply-pre-filled.html). | "\*DO NOT EDIT THIS MESSAGE\*" (one asterisk each side) and no "=====" lines (`mpaRouting/emails.ts:47-53`). | S |
| G-JOB-10 | N-03 body layout | Paragraphs: "Hello," / "We received … for routing. Please update the routing information for Payment Request ###ID###." / "Please note that … regardless of its routing status." / "Cancel if … until further notice." / "If you have any questions, please contact <PAM_SUPPORT_MAILBOX>." / "Thank you, PAM Support Team"; original email Sent formatted as on N-01 (n-03-needs-routing.html; 08V N-03). | Whole text in one `<p>` (`mpaRouting/emails.ts:152-159`, `:182`); Sent raw timestamp (`route.ts:160`). | S |
| G-JOB-11 | Daily emails: one per window | "One email per window (Pending, Overdue) listing all matching requests; To = all their owners, deduplicated, plus the dead-letter mailbox if any is Needs Routing" (08D Workflows 5; BR-MPA-50; email-overdue-notification.png shows one email to two addresses). | One email per owner, each listing only that owner's requests (`mpaDailyNotifications.ts:376-391`, `groupRowsByOwner` `:288-299`). | S |
| G-JOB-12 | N-06 intro text | "The following Payment Requests are set to become overdue [Tomorrow \| Monday]. As a reminder, Payment Requests must be completed within three (3) business days from the day the request was received. You are assigned to one or more of the following Payment Requests. Please complete before expiration." (08V N-06; n-06-pending-action-daily.html). | "The following Payment Requests are due within one (1) business day, by tomorrow / by Monday. As a reminder, …" (`mpaDailyNotifications.ts:327-328`). | S |
| G-JOB-13 | N-07 Assigned GMO column | The request's assigned GMO email, as a mailto link (one address, e.g. "<email>") (email-overdue-notification.png; 08D Overdue email). | All stored owners (GMS, GMO and inbox addresses) comma-joined (`mpaDailyNotifications.ts:324`, `:351`). | S |
| G-JOB-14 | N-07 body formatting | Dark horizontal rule above "Hello," and below "PAM Support Team"; bold "overdue, as three (3) business days have elapsed" and bold "follow up with the Requestor to resubmit if necessary"; each sentence its own paragraph ("The following …", "You are assigned …", "No further notifications …"); table header bold with a rule under it (email-overdue-notification.png). | One plain `<p>` for the intro, bare `<table>` with no rules, no bold (`mpaDailyNotifications.ts:343-356`). | S |
| G-JOB-15 | Due Soon / due-in-1-day window | Due Soon = due after now and before the same clock time on the next business day (BR-MPA-04); Appian computes the offset from today's ET weekday: Friday +3, Saturday +2, else +1 (process-due-in-1-day-expression.png; 08D Workflows 5). | `dueSoonWindowEnd` steps whole UTC days and tests `getUTCDay()` (`paymentRequestAlerts.ts:43-49`): on Friday or Saturday after 8 PM EDT / 7 PM EST the UTC day is already the next day, so the window ends Sunday evening ET instead of Monday, and a request due Monday 8:00 PM is tagged Pending, not Due Soon. | S |
| G-JOB-16 | Daily notifications run on their own | Separate process "PAM Payment Approval Trigger Daily Notifications" at 8:00 AM (08D Workflows 5; process-trigger-daily-notifications.png; FR-JOB-04, TR-JOB-05); not part of the D-014 chain (data load, alerts, history, metrics). | Step `MPA_NOTIFICATIONS` in the nightly chain without `independent: true` (`nightlyChain/steps.ts:232-237`), so it is skipped whenever any dependent load step failed that night (`nightlyChain/run.ts:63`). | S |
| G-JOB-17 | Nightly chain order | D-014: data load → alerts → history → metrics. TR-JOB-01 rows 6–7: "(PAM) Refresh alerts and events" 2:00 AM, then "(PAM) Write alert and event history" 3:00 AM; PF-09 same. | `HISTORY` (an Upstream GRANT_HISTORY load) runs at 03:00 *before* `ALERT_REFRESH` (`nightlyChain/steps.ts:207-218`); no history-writing step after the alert refresh. | S |

## Already matches

### SHELL — Shell / top bar

**Shell / top bar**

- Navy top bar #264A64, sticky at top (`layout.ts:515`); stays visible on scroll as in home-right-column-scrolled.png.
- No app-grid icon, no "appian" wordmark; grey avatar circle with initials at far right (`layout.ts:322-325`, `:445`) per 00-decisions.md.
- Menu order HOME ˅, GRANTS, RECIPIENTS, CONTACTS, REPORTS ˅, MANAGEMENT ˅, then ADMINISTRATION (admins only, kept by decision) (`layout.ts:278-320`).
- Labels uppercase, white (`layout.ts:422`, `:426`).
- HOME menu items "HOME" and "PAYMENT REQUESTS" (Payment Requests only for the payment approval group, FR-GEN-02 AC1) (`layout.ts:278-282`); HOME stays the underlined section on the Payment Requests queue (02-payment-requests.md).
- MANAGEMENT menu items and order: ALERT METRICS, USER METRICS, DASHBOARD METRICS, PAYMENT REVIEW INBOXES (`layout.ts:292-299`; management-menu.png).
- Dropdown panel is navy with white uppercase items, opens under its item, caret flips while open (`layout.ts:429`, `:435-436`).
- Menus close on outside click / Esc (`layout.ts:397-403`) — not specified by Appian, no conflict.

### HOME — Home

**Home**

- Page title "Home", 20px bold (`layout.ts:525`).
- My Assigned Payment Requests columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date (`Home.tsx:339-344`); oldest first (FR-HOME-02, `Home.tsx:142-144`); "See All" centred and opens the Payment Requests queue (`Home.tsx:364`); no filters on that card.
- My Assigned Grants columns and order: checkbox, FAIN, Alerts, Recipient, Grant Program, Program Office, GMM/MGM (shows GS module), Budget Period End Date, Project Period End Date (`Home.tsx:130-139`, `:418-430`).
- "Add PAM Note to Selected Grants" on the title line, right side (`Home.tsx:371-375`).
- No Status, GMS, GMO, PO, PAO, Task Status filters on Home; no Apply Filters button, no Save Filters As / Manage My Filters links, no "View 0 selected" button (01-home.md "Ours today" items fixed).
- Closed filter box: label small bold uppercase, thin divider, italic grey "Any", caret right; clear icon only when a value is picked (`gridControls.tsx:32-41`, `:139-150`).
- Keyword search matches FAIN, Recipient, Grant Program (FR-HOME-05; `routes/home.ts:47-50`); placeholder text "Search using keywords...".
- Right column order: Quick Links, then Drawdowns, Amendments (PAA), SF-425s, UEIs (`Home.tsx:489-534`); right column scrolls with the page.
- Quick Links labels and order; open in a new tab (FR-HOME-06; `quickLinks.ts`, `RecordLinks.tsx:9`).
- Alert card split: left half, thin vertical divider, right half with four count/label rows (`Home.tsx:502-515`).
- Drawdowns items: No Drawdown 90 Days; No Drawdown 120 Days; No Drawdown 180+ Days; Full Drawdown 120 Days. Amendments (PAA) items: PAA Active 45+ Days; PAA Active 1+ Year; NCC 90 Days Until Close; NCC 30 Days Until Close. SF-425s items: Submissions Overdue; Submissions Overdue 14+ Days; Approvals Overdue; Approvals Overdue 14+ Days (`Home.tsx:95-97`, `:112`).
- Sub-count click filters My Assigned Grants to that alert (`Home.tsx:268-274`) per 00-decisions.md.
- "% over 30 days" line kept (00-decisions.md / FR-HOME-04 / BR-MET-05) even though the screens do not show it (see Open questions).
- Optional cards (Assignments, Carryover & Closeout, Payment Requests) shown only when the user has those alerts (`Home.tsx:315`) per 00-decisions.md.
- Export of My Assigned Grants with the grid columns, limit check and activity record (`routes/home.ts:63-84`).

### PRQ — Payment Requests queue

**Payment Requests queue**

- Page title "Payment Requests Queue"; HOME stays the active menu for the page (`layout.ts:138, 280`).
- Tab labels UPPERCASE with live count in brackets, active tab navy pill / others navy text (`PaymentRequestsQueue.tsx:556-568`, `layout.ts:598-600`).
- Card titles for Active, Needs Routing, Overdue, Archive (`PaymentRequestsQueue.tsx:160-166`), navy semibold with rule.
- Filter labels and their order within the rows (PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE / RECIPIENT, GMM/MGM, GMS, GMO, ALERT; Archive adds RECIPIENT, GMM/MGM in row 1 and DECISION, DECISION BY, DECISION ON in row 2).
- Filter box look: 9px bold uppercase label, thin divider, italic grey "Any", picked values bold, grey circle-x clear icon then caret (`gridControls.tsx:32-46, 84-92`). — in code only: in the running app the divider and gap do not show and the clear icon shows on empty boxes (see G-GRT-22, G-GRT-23).
- GMS/GMO list people as "Full Name (email)", alphabetical by first name, with a search box (`PaymentRequestsQueue.tsx:535-539, 610-611`).
- ALERT filter offers only the four PmtReq values (`routes/grantHelpers.ts:224-239`).
- Columns and order Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s); Archive adds Decision, Decision By, Decision On; no checkbox column.
- Request ID link format "PA-00000034-20260828" (`mpaIntake/routingEmails.ts:94`).
- Alert badges: "PmtReq Needs Routing" light blue #E7F6F8 / #2E6276, "PmtReq Overdue" #F4E3DB / #B50909, stacked, Needs Routing above Overdue (`PaymentRequestsQueue.tsx:79-99, 116-145`).
- FAIN and Recipient are links; several FAINs one per line; Recipient "–" for unrouted requests (`:670-678`).
- Owner(s) right-aligned, one email per line (`:681-683`).
- Thin grey row lines, no zebra (`layout.ts:531, 545`).
- "No items available" empty grid (`Pager.tsx:192-196`).
- Due time rule: 8:00 PM ET on the 3rd business day (4th when received at/after 8 PM ET), Mon-Fri (`mpaRouting/dueTime.ts:76-90`).
- Overdue only when now > due (`paymentRequestAlerts.ts:79-80`), Needs Routing tag from status, one time tag (BR-MPA-70).
- Header click sorts ascending then descending (`PaymentRequestsQueue.tsx:640-651`).
- Tab counts equal tab rows; counts and list refresh after actions and every 30 s (`PaymentRequestsQueue.tsx:540, 731-777`).

### GRT — Grants

**Grants**

- GRANTS menu active; page title "Grants"; info line text; no page tabs (`contactsByGrant/page.tsx:102-117`).
- Five tiles in order Total Active Grants (no trend), Assignment, Drawdown, SF-425, UEI alerts, equal width; label grey, value bold navy; trend small italic grey (`GrantMetricTilesView.tsx`, `MetricTrend.tsx:7`).
- Obligation card title, bar about 55% wide, 36px, segment order and colors #507847, #82C272, #00A88F, #0087AC, four large bold counts with colored dot and small grey label; hover tooltip; click filters the grid (`ObligationPeriodChart.tsx:7-12, 38-80`).
- "All Grants" card title; Export, Saved filters, Refresh icons present (`filterForm.tsx:129-135`).
- Filter sequence matches Appian reading order (`contactsByGrant/filters.tsx:35-53`).
- Grid columns and order: checkbox, FAIN, Alerts, Recipient, Grant Program, Program Office, Project Period, Status, GMS, GMO, PO, PAO (`grid.tsx:81-83, 107-111`); default order FAIN ascending.
- FAIN and Recipient are links; role cells are plain names, one per line; other cells plain text (`grid.tsx:142-173`).
- Alerts as small colored badges, one per line, "–" when none (BR-ALR-02 colors via `AlertBadges`).
- No "Add PAM Note to Selected Grants" button (matches grants-full.png).
- Thin grey row lines, no zebra.

### REC — Recipients

**Recipients**

- Title "Recipients"; info line with icon and text "The metrics below are based on Recipients with active grants. Hover over the data visualizations to view tooltips containing labels and their associated values." (`RecipientMetricsView.tsx:94-97`).
- Two half-width tiles "Total Recipients", "Average Grants per Recipient"; label grey, value bold navy.
- Two half-width cards "Business Type Breakdown", "UEI Expiration Status Breakdown": donut about 140px left, legend right "LABEL (count)" uppercase, segment tooltips.
- Collapsible "All Recipients" card with chevron before the title, open by default (`RecipientGridView.tsx:80-85`).
- Grid tabs ACTIVE, ALL, no counts, active tab navy pill; Active default.
- Filter labels and order (PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, STATE/TERRITORY, BUSINESS TYPE, NOTE TAG, TASK STATUS, ALERT) (`RecipientGridView.tsx:11-22`).
- Grid columns and order: Recipient, State/Territory, Business Type, Active Grants, Closed Grants, UEI, Days from Expiration, Alert; default sort Recipient ascending (SQL).
- Days from Expiration can be negative (`recipientGrid.ts:52-59`); Active tab = at least one not-closed grant (BR-GEN-11).
- Search matches Recipient and UEI (FR-REC-02).

### CON — Contacts

**Contacts**

- Top-menu "Contacts" opens Contacts By Grant (src/layout.ts:286) and is underlined on every Contacts route incl. /contact-detail (src/layout.ts:142).
- Tab labels and order BY GRANT, BY RECIPIENT, BY CONTACT; active tab navy #264A64 with white text, 10px bold uppercase (src/contactsByGrant/panels.tsx:104-124, src/layout.ts:598-600).
- Row click on By Grant / By Recipient (outside links) opens the Assignments panel; selected row navy #264A64 with white text and white links (src/contactsByGrant/grid.tsx:117-121, src/ContactsByRecipient.tsx:264, src/layout.ts:350-358, :543-545).
- Panel opens beside the list, list ~60% / panel ~40%; square-with-x close icon above the panel's top-right corner (src/layout.ts:472-477, src/contactsByGrant/panels.tsx:128-136).
- Panel title "Assignments"; role labels GMS Assignment, GMO Assignment, PO Assignment, PAO Assignment, AO, Grant PI/PD (src/contactsByGrant/filters.tsx:8-15); order GMS, GMO, PO, PAO, AO, PI/PD then name A-Z (src/stores/assignmentModel.ts:137-141, src/gridColumns.ts:41-49); "–" for missing values; bold count + "items" bottom right.
- By Recipient panel grouped/sorted by FAIN, FAIN is a link to Grant Detail (src/ContactsByRecipient.tsx:193-194, :353).
- By Grant filter list and order (Region, Grant Program, Program Office, GMS, GMO, PO, PAO, AO, PI/PD) and By Recipient filter list and order (Recipient, Region, Grant Program, Program Office) (src/contactsByGrant/filters.tsx:56-66, src/ContactsByRecipient.tsx:85-90).
- Filter box look: 28px, 1px #D4D4D4, 9px bold uppercase label with divider, italic #9B9C9B "Any", caret; search box with magnifier, placeholder "Search using keywords...", SEARCH button (src/gridControls.tsx:32-51, :159-180).
- By Grant: FAIN link, role cells names only one per line, "–" when empty, no sort arrow by default (src/contactsByGrant/grid.tsx:72-78, :142-144).
- By Recipient: card title "Contacts List by Recipients" (lower-case "by"), columns Recipient, Active Grants, GMS, GMO, PO, PAO, AO, PI/PD, default sort Recipient ascending, "[No Recipient Name] for UEI <UEI>" text (src/ContactsByRecipient.tsx:211, :244-248, :48-50).
- By Contact: card titles "Contacts List", "Contact Stats", "Source System Breakdown"; tile style (label 11px #6B6B6B, value 20px bold #264A64, 1px #D4D4D4, min 84px); Contact Type values Grantor / Recipient (LOV contact-types.csv).
- Add Recipient Contact shown only when pam.feature.contactEdit is on (FR-CON-00).

### RPT — Reports

**Reports: shared report parts (all report pages)**

- Search box placeholder "Search using keywords..." with a SEARCH button (gridControls.tsx:168-176).
- Filter boxes are the bordered "LABEL | Any" boxes with caret and clear icon (GridFilterSelect, gridControls.tsx:70).
- Export, Saved filters and Refresh icons sit at the end of row 1 (ReportGridControls.tsx:98-104).
- Grid header 11px bold, no background, 1px #E5E5E5 rule; rows 11px; record links #336A90 without underline (layout.ts grid rules).
- Empty value shows "–" (emptyValue.ts:3); empty grid "No items available" (Pager.tsx:192).
- Two-column report layout 73% / 26% with 12px gap exists as `.report-cols` (layout.ts, used by Carryover, Closeout, NCC, Payment Requests).

**Reports menu and landing page**

- REPORTS is a caret menu that opens a navy panel with white uppercase 10px items, current item bold (layout.ts:250-256, :435-437).
- The other nine items are in the FR order (layout.ts:235-245).

**Amendment Alerts (PAA)**

- Column set (12 columns) and header texts; FAIN and Recipient are links (AmendmentAlertsReport.tsx:96-116).
- Days Since Received shows "–" when empty (AmendmentAlertsReport.tsx:119).
- Tab labels render ACTIVE / ALL (uppercase via `.view-tabs`).
- Donut segments filter the grid; clicking again clears (routes/reports.ts:506-522).

**Assignment Alerts**

- Tiles: Total Assignment Alerts; No GMO Assigned; No GMS Assigned; No GMO and GMS Assigned; No PO; No PAO (assignmentAlerts.ts:49-56).
- Columns: FAIN, Alerts, Recipient, Grant Program, GMM/MGM, GMS, GMO, PO, PAO, plus the Edit Assignment action behind its switch (AssignmentAlertsReport.tsx:105-129).
- ALERT opens pre-set to the report's alerts (routes/reports.ts:74).
- Active / All tabs (AssignmentAlertsReport.tsx:70-81).

**Carryover**

- Cards "All Carryovers" (left) and "Carryover Alerts" (right) in `.report-cols` (CarryoverAlertsReport.tsx:85-151).
- Filter rows: row 1 search, PORTFOLIO, REGION, GRANT PROGRAM, PROGRAM OFFICE, RECIPIENT, icons; row 2 GMM/MGM, GMS, GMO, PO, PAO, ALERT (CarryoverAlertsReport.tsx:20-21, :99-101).
- ALERT opens on "Carryover Available" (CarryoverAlertsReport.tsx:78).
- Columns: FAIN, Recipient, Project Period, Days Until Project Period End Date, Remaining Amount, Status, GMS, GMO, PO, PAO (CarryoverAlertsReport.tsx:109-118); Remaining Amount as currency per U15.

**Closeout**

- Page title "Closeout"; cards "All Closeouts" and "Closeout Alerts" (CloseoutAlertsReport.tsx:77-154).
- Columns and order: FAIN, Alerts, Recipient, Budget Period, Project Period, Days Until Project Period End Date, Status, GMS, GMO, PO, PAO; Status uppercase; days can be negative (CloseoutAlertsReport.tsx:105-136).
- Three stacked tiles with trend: Grants with Ready Closeouts, Closeout Periods, Past Due Closeouts (closeoutAlerts.ts:16-18; CloseoutAlertsReport.tsx:155-171).

**Drawdown**

- Page title "Drawdown"; ACTIVE / ALL tabs (DrawdownAlertsReport.tsx:13-16, :46-61).
- Columns: Document Number (plain), Alerts, FAIN (link), Recipient (link), Obligation Period, GMS, GMO, PO, PAO (DrawdownAlertsReport.tsx:80-106).
- Tiles: full-width "Total Active Grants with Drawdown Alerts" with "{n}% of Active Grants" (whole percent), then 2 by 2: No Drawdowns in First 90 / 120 / 180 Days, Full Drawdowns in First 120 Days (drawdownAlerts.ts:112-137).

**Non-Competing Continuations (NCC)**

- Page title "Non-Competing Continuations (NCC)"; card "All NCCs" with ACTIVE / ALL tabs inside; right stack "NCCs Metrics", "NCC Alert Breakdown", "NCC In-Progress Status Breakdown" in `.report-cols` (NccAlertsReport.tsx:44-144).
- Columns and order (Status only on the All tab per FR-RPT-06) (NccAlertsReport.tsx:90-101).
- "NCC Past End Date" segment grey #9D9D9D (chartPalette.ts:18; once the label carries "Past End Date").

**Notes**

- Not compared further: out of scope by decision.

**Payment Requests (report)**

- Card "All Payment Requests" with ACTIVE / ALL tabs inside; right card "Payment Requests Alerts" then the two donuts in `.report-cols` (PaymentRequestAlertsReportView.tsx:76-188).
- Columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date, Owner(s); All tab adds Decision, Decision By, Decision On (PaymentRequestAlertsReportView.tsx:132-141).
- Alerts use coloured tags (PaymentRequestAlertsReportView.tsx:149).
- Payment request data shown only to FEATURE_MPA (routes/reports.ts:740).

**Recipient Alerts (UEI / New Recipient)**

- Page title "Recipient Alerts"; UEI view is the default; card titles "All UEI's" / "All New Recipient's" (RecipientAlertsReport.tsx:145-161).
- Columns: Recipient, Alert, Active Grants, UEI, Expiration Date, Days from Expiration (RecipientAlertsReport.tsx:190-195); sorted by Recipient ascending (recipientGrid.ts:170).
- UEI tiles 2 by 3: Total UEI Alerts, Active UEIs, UEIs Expiring in 30 / 60 / 120 Days, UEIs Expired (recipientAlerts.ts:205-210); New Recipient tiles: Active UEIs, Total New Recipient Alerts (recipientAlerts.ts:227-228).
- New Recipient ALERT default "New Recipient" (RecipientAlertsReport.tsx:179).

**SF-425s**

- Page title "SF-425s"; card "All SF-425s" with ACTIVE / ALL tabs inside (Sf425AlertsReport.tsx:142-160).
- Columns and order: Document Number, Alerts, FAIN (link), Recipient (link), Reporting Period, Reporting Frequency (uppercase), Report Status (uppercase), GMS, GMO, PO, PAO (Sf425AlertsReport.tsx:209-236).
- Default sort by Alerts descending (sf425Alerts.ts:77) (arrow missing, G-RPT-10).
- "SF-425s Alerts" card: full-width "Total Active Grants with SF-425 Alerts" with share line, then 2 by 2 Submissions Overdue, Submissions Overdue 14+ Days, Approvals Overdue, Approvals Overdue 14+ Days (Sf425AlertsReport.tsx:249-265; alertCatalogue.ts:87-92).
- "SF-425 Status Breakdown" segment colours: Reports Created #507847, Reports Certified #82C272, Reports Pending #00A88F (sf425Alerts.ts:192-196; chartPalette.ts:2), matching U23 and the greens/teal in sf425s.png.

### MGT — Management

**Management menu**

- MANAGEMENT caret opens a navy panel with uppercase white items in order ALERT METRICS, USER METRICS, DASHBOARD METRICS, PAYMENT REVIEW INBOXES (layout.ts:291-300, :435-436).
- Shown only to OGM Tech users (layout.ts:75, :291).

**Alert Metrics**

- Grid columns Date, Category, Sub-Category, Count (AlertMetricsPage.tsx:170-173).
- Search matches Category or Sub-Category (alertMetrics.ts:102-110).
- OGM Tech only (routes/management.ts:56-62).

**Dashboard Metrics**

- In the Management menu, OGM Tech only (layout.ts:294-297; routes/management.ts:67-70).

**User Metrics**

- User Logins column set and order (13 columns), newest first (UserMetricsPage.tsx:582-594).
- User Activity column set and order apart from the "Type" header (UserMetricsPage.tsx:503-512); empty cells show "–".
- Durations as hh:mm:ss (userMetrics.ts formatLoginDuration).
- STATUS default "Active" on User Accounts and "Succeeded" on User Logins (userMetrics.ts:371; UserMetricsPage.tsx:247, :250).

**Payment Review Inboxes (with Add Inbox and Update Inbox Address dialogs)**

- Page title "Payment Review Inboxes"; owner emails one per line (PaymentReviewInboxes.tsx:30, :73-75).
- Add Inbox: title "Add Inbox"; required "Grant Program *" dropdown with first option "Select Grant Program"; lists only programs with no active inbox (PaymentReviewInboxes.tsx:129, :151-170; routes/paymentInboxes.ts:38).
- Update Inbox Address title; × remove shown only when more than one row (FR-MGT-08) (PaymentReviewInboxes.tsx:205).
- Messages: Grant Program required "A value is required" (VAL-11; paymentReviewInbox.ts:28, :316); email message text format (VAL-12; paymentReviewInbox.ts:22).
- Server rules: re-adding a removed address re-activates it; removal sets inactive; changes written to history (FR-MGT-08 AC2-AC4, paymentReviewInbox.ts); view for OGM Tech, change only for FEATURE_MPA_ROUTING (routes/paymentInboxes.ts:84-88).

**Payment request email thread**

- Assignment email subject "You Have a Payment Request Assignment for Document Number <doc>" (N-01; payment-request-email-thread.png) (mpaRouting/emails.ts:40).
- The document number is read from the subject and body together, so "Re:" / "FW:" subjects still carry it (mpaIntake/parse.ts:113-125).

### ADM — Administration

**Administration menu**

- Menu for admins only, items Email Templates, Admin Settings, Data load monitor, User access (layout.ts:302-320). Labels and placement kept as is by DEC.

**User access (users and groups)**

- Username = lowercase email; first and last names in proper case; type Basic or Administrator; no password (userAdmin.ts:79-107; routes/admin.ts:103-120).
- Deactivate / reactivate (routes/admin.ts:122-137).
- One role group, one portfolio group, plus feature groups (userAdmin.ts:122-135).
- Changes recorded in `pam_user_management_event` (FR-MET-01) (userAdmin.ts:245-251).

**Admin Settings**

- Every change is saved with an audit row (who, old, new, when) in `PAM_SETTING_AUDIT` (FR-ADM-02 "Changes are audited") (settings.ts:179-232).
- Per-job on/off switches live on the Data load monitor (dataLoadMonitor.ts:68-72).

**Email Templates**

- Admins view every template (name, alert type, subject, text) and turn each on or off (emailTemplateAdmin.ts:17-50).

**Data load monitor**

- Each job's last run, success flag, records written and run time, read from the data sync log (FR-ADM-04) (dataLoadMonitor.ts:60-93).
- Re-run and switch actions with result notices (dataLoadMonitor.ts:53-58).

### GDP — Grant Detail

**Grant Detail**

- Tab labels and order: Grant Information (default), Contacts, History (contactsByGrant/types.tsx:42-46).
- Payment request alert card at the top when the grant has an undecided request, Request ID linked (FR-GDP-04; page.tsx:78-83).
- Add Recipient Contact and Edit Grantor Assignment exist only behind switches that are off (07 / D-011; panels.tsx:148-157).
- Financial Summary column list and order, amounts "$50,000.00" right-aligned, one PMS status line per grant, "–" for empty (FinancialSummaryView.tsx:86-123, financialSummary.ts:63-68).
- Grid alert badges use BR-ALR-02 colours (#F4E3DB / #B50909 red); rail alert cards use BR-ALR-03 colours and BR-ALR-01 order.
- Grantor Primary Assignments roles and order GMS, GMO, PO, PAO (GrantDetailRightRail.tsx:15); Recipient shown as a link to Recipient Detail.
- Dates in Financial Report cells use M/D/YYYY (sections.tsx:39).
- History tab: Start Date, End Date, Event Type, Clear Filters; columns Date, Event, User ("System" when empty), Details; "View Email" on email events; VAL-23 "End date must be on or after start date" (GrantHistory.tsx:27, 145-213).
- A sent email adds a "Sent Email" event to the grant's history (07 After Send).

### RDP — Recipient Detail

**Recipient Detail**

- Tabs Recipient Information (default), Contacts, History, in that order (GrantHistory.tsx:226-230; FR-REC-03).
- Related Grants has Status and Alert filters (RecipientDetail.tsx:124-125); FAIN opens Grant Detail.
- History tab uses the same filters, columns and messages as the Grant Detail History tab (FR-REC-05; GrantHistory.tsx:121-124, 243-251).
- Empty grids show "No items available" (Pager.tsx:192; MSG-07).
- Page sits under RECIPIENTS in the top menu (layout.ts:140).

### CDP — Contact Detail

**Contact Detail**

- Opened from a contact name (route /contact-detail?name=&email=, grantor variant with type=grantor) (src/routes/contacts.ts:144-179).
- Contact Summary field list and order: Job Title, Recipient(s), Department, Source, Email, Phone, Last Updated (src/ContactDetail.tsx:46-62) — labels match FR-CON-04 (values: see G-CDP-01/02/07).
- Recipient(s) link to Recipient Detail; FAIN links to Grant Detail; Email is a mailto link (FR-GEN-03; src/ContactDetail.tsx:51, :57, :125, :162).
- Primary Assignments columns Role, FAIN, Project Period, PMS Status, Start Date, End Date, Status, Source; Grant Associations columns FAIN, Role, Project Period, PMS Status (src/ContactDetail.tsx:110-117, :152-155).
- Status colors Active #82C272, Upcoming #005FAA, Expired #9D9D9D (BR-ASG-02; src/stores/assignmentModel.ts:45-49).
- Grantor variant has no Edit button and no Comment card (FR-CON-04b; src/ContactDetail.tsx:64, :83).
- Lists use Load More in steps, capped at 500 with "Maximum number of rows displayed is 500." (FR-GRID AC2; src/Pager.tsx:53-55, :172-189).
- Edit opens Edit Recipient Contact when the switch is on (src/ContactDetail.tsx:68-73).

### PRD — Payment Request Detail (and its dialogs)

**Payment Request Detail (and its dialogs)**

- Buttons per state: Needs Routing → Update Routing, Update Request, Cancel; routed non-ROF → Approve, Reject, Update Routing, Update Request, Cancel; routed ROF → Confirm Return of Funds, Update Routing, Update Request, Cancel; overdue → Cancel only; decided → none; Cancel right-most (`PaymentRequestDetail.tsx:261-289`).
- Tab labels and order Request Information, Emails, Notes, History, uppercase, active tab filled (`:181-186`, `layout.ts:598-600`).
- Banner texts exact: needs-routing text, "Approval due in N business days." (incl. "1 business days."), overdue text (`paymentRequestAlerts.ts:213-218`); business-day count matches screens (received 12/17, due 12/22 → "3 business days").
- Overdue once now > due (D-009) on page, banners and server (`paymentRequestAlerts.ts:311`, `mpaDecision/actions.ts:58-61`).
- Due = 8:00 PM ET on 3rd business day (4th when received at/after 8 PM), Mon–Fri, on the Eastern calendar (`mpaRouting/dueTime.ts:79-93`).
- Return of Funds option texts exact (`paymentRequestAlerts.ts:111-114`); "Return of Funds Selected" title.
- Update Routing intro text exact (`UpdateRoutingDialog.tsx:219-220`); radio labels; Cancel/Next and Back/Confirm; Confirm disabled with no match.
- Request Reasons list and Other 2–32 chars (BR-MPA-30); Reject/Cancel reason 8–255 with VAL-04 text; Cancel text POP-03; Confirm Approval/Rejection text POP-01/02.
- Reason and Amount required before Approve/Reject/ROF, also on the server (`mpaDecision/actions.ts:67-73`, `:80-94`); first decision wins; decided requests read-only.
- Received/Due shown in ET as M/D/YYYY h:mm AM/PM; Sent shows EST/EDT (`PaymentRequestDetail.tsx:322-330`).

### EML — Send Email (and its dialogs)

**Send Email (and its dialogs)**

- Subject for "Grant FFR SF-425 Submission Overdue": "ACF Grant 01CH011663 SF-425 Report Submission is Overdue" (seed.ts:196 with ###FAIN###).
- Templates offered only by the record's active alerts; SF-425 by SF-425 Delinquent / Delinquent 14+ Days (BR-EML-02; stores/emails.ts:126-147).
- Field labels "Select Template", "Subject *", "From", "To *", "CC *", "Message"; link texts "Select Recipient Contacts (On Grant)" and "Select Grantor Contacts (On Grant)".
- Two columns: left Select Template / Subject / From / To / CC, right Message (SendEmail.tsx:359).
- CC starts with the signed-in user (routes/email.ts:262); To starts with all listed recipient contacts ticked.
- Signature is the user's name and email in bold (SendEmail.tsx:436-440).
- Validation: "Email must be a valid email address" (VAL-13), "A value is required" (VAL-14) (SendEmail.tsx:44-45).
- No-contacts message text (POP-09) matches (SendEmail.tsx:39-40).
- Shared mailbox BCC on send (BR-EML-04), audit log with template type and "Sent Email" grant history event (BR-EML-03; routes/email.ts:198-229).
- Sent Email view ("View Email") opens a read-only page with Subject, Date and Time, From, To, Cc, Template and the body (SentEmailView.tsx); no Appian capture exists for it, so its layout is not specified.

### JOB — Daily emails and jobs

**Daily emails and jobs**

- N-01 subject "You Have a Payment Request Assignment for Document Number <doc>", From "No Reply", intro sentence, Approve/Reject and Cancel sentence texts, "Thank you," / "PAM Support Team", attachments (`mpaRouting/emails.ts:35-126`); re-route recipients per BR-MPA-14 (`mpaRouting/assignments.ts:161-171`).
- N-03 subject "[Action Required] Unable to Process Payment Request <ID>" and full text, sent to the dead-letter mailbox, From No Reply.
- N-06/N-07 subjects "Notification - Payment Request(s) Pending Action" / "Notification - Payment Request(s) Overdue"; 8:00 AM ET (`mpaDailyNotifications.ts:144-152`); "Monday" on Friday/Saturday else "Tomorrow"; pending window = next business day (same result as Appian dayOffset 3/2/1); overdue once only (`:393-405`, `:445`); Required Action "Payment Approval Decision" / "Update Routing Information"; "Unavailable" for no document number; dead-letter mailbox added for Needs Routing.
- N-07 intro text exact; table columns and order match the screen (Payment Request ID link, Request Status, Required Action, Due Time, Document Number, Grant Program, Recipient Name, Assigned GMO) (`mpaDailyNotifications.ts:19-28`); Due Time "12/16/2026 8:00 PM EST" format; DST-aware ET windows.
- Test mode redirects all MPA email to the test list (FR-MPA-16).
- Nightly loads run as staged full refresh with a log row per job and the N-10 failure email.

## Open questions

### SHELL — Shell / top bar

**Shell / top bar**

- Current top item weight: 01-home.md "Shell" says "white uppercase, regular weight … current section has a white underline"; home-full.png, nav-contacts-active.png and nav-hover-contacts.png show the current item bold. Screens used for G-SHELL-03.
- Hover weight: 02-payment-requests.md ("a hovered top item turns bold with a white underline", from nav-hover-grants.png) and 04-contacts.md ("Hover on a menu item: bold + underline") vs nav-hover-contacts.png, where hovered CONTACTS is underlined but regular weight and GRANTS (current page) is the bold one; nav-hover-grants.png can be read as GRANTS being the current page. Need one more capture of hover on a non-current item.
- User Data Metrics: 00-decisions.md "User Data Metrics sits under Reports" vs 05-management.md / management-menu.png where USER METRICS is under MANAGEMENT. Is "User Data Metrics" a separate report, or should User Metrics move?
- Logo click target: not specified; ours links to `/`, which `sectionFor` (`layout.ts:142`) treats as Contacts.

### HOME — Home

**Home**

- "% over 30 days" on alert cards: required by 00-decisions.md and FR-HOME-04 / BR-MET-05 ("[Confirm] against the Test environment"), but not on any Appian card (alert-cards-drawdown-paa.png, alert-cards-paa-sf425-uei.png, home-full.png). Kept per decisions; confirm where it sits.
- Card name: FR-HOME-04 and 00-decisions.md say "PAAs & NCCs"; screens and 01-home.md say "Amendments (PAA)". Ours follows the screens.
- Default sort: FR-HOME-05 "Default sort: FAIN" vs home-full.png / 01-home.md (Project Period End Date descending). G-HOME-32 follows the screen.
- Info line text: MSG-05 / FR-HOME-01 "The metrics below are based on the N Grants assigned to you." vs home-full.png "…based on the **N Grants** that have been assigned to you." G-HOME-01 follows the screen.
- Payment Requests card title: FR-HOME-02 "Title shows the count" vs home-full.png "My Assigned Payment Requests" with no count (0 items). G-HOME-02 follows the screen; confirm whether a count appears when there are rows.
- Grant Progress (Last 30 Days) tiles (FR-HOME-03, `Home.tsx:477-484`) and My PAM Activity card (FR-HOME-07, `Home.tsx:536-549`) are required by FRs but are not on the Appian Home (home-full.png, home-right-column-scrolled.png end with the UEIs card). Keep, move or drop?
- Notes: 00-decisions.md puts "Notes and Grant Restrictions features" out of scope for the POC, but Appian Home shows "Add PAM Note to Selected Grants" and the NOTE TAG filter (home-full.png, filter-note-tag.png); ours has both plus a note dialog (`Home.tsx:454-472`). Keep as display-only, or remove?
- Alert filter order: BR-ALR-01 "In Alert filter dropdowns, list alerts alphabetically" and 01-home.md "(title case, sorted)" vs filter-alert-multiselect.png (Carryover Available, Closeout Past Due, Closeout Ready, Closeout Period, Full Drawdown 120 Days, No Drawdown 180+ Days, … — not alphabetical). G-HOME-28 follows the screen.
- Dropdown search box: 01-home.md "Filter dropdown (open), all list filters … Top: a search input" vs filter-portfolio.png, filter-region.png, filter-gmm-mgm.png (no search box). G-HOME-19 follows the screens; the threshold (by list length?) is not specified.
- Recipient filter: FR-HOME-05 lists Recipient in the Home filter set; 01-home.md and the screens have no RECIPIENT box. Ours has no box but the server still accepts `recipient` (`routes/home.ts:24`, `:55`).
- PORTFOLIO list: Appian shows only FPR and SR (filter-portfolio.png), while `lov/portfolios.csv` has more portfolios (CSG, EIG, FPR, HPG, …). Which rule picks the list?
- Optional cards' item lists: Assignments (`No GMS`, `No GMO`) and Carryover & Closeout (`Closeout Ready`) are assumptions in code (`Home.tsx:89`, `:99-100`); no record gives their items or icons.
- Payment Requests grid dates on Home: ours shows date only (`Home.tsx:160-161`); the queue (02-payment-requests.md) shows "M/D/YYYY h:mm AM/PM". Home rows were not captured (0 items).
- Alerts column: ours shows at most 2 badges then "+N more" (`PaymentRequestsQueue.tsx:111`, `:116-141`); no Home record with rows shows how many badges Appian prints.

### PRQ — Payment Requests queue

**Payment Requests queue**

- Needs Routing default sort column: 02-payment-requests.md says "up arrow by Due Date, ascending", but in queue-needs-routing.png the arrow sits at the right edge of the Received Date header cell, the same place sort-header-received-date.png and grants-full.png (FAIN) put the arrow of the sorted column. Received and due dates are both ascending in that capture, so either reading fits.
- Active tab default sort: queue-active-full.png shows no arrow, rows are oldest received first. Not stated in any text record.
- DUE SOON tab: label "DUE SOON (n)" (02-payment-requests.md) vs "Due Soon (Due in 1 Day)" (`lov/payment-request-queue-tabs.csv`) and "Due Soon ("Due in 1 Day")" (FR-MPA-03); its position is marked "to confirm" in 02-payment-requests.md.
- Tabs with zero items: FR-MPA-03 says tabs are "shown only when they have items"; Appian text applies that only to DUE SOON; no capture shows a zero tab. Ours always shows the four tabs.
- Date format: FR-MPA-03 AC3 "MM/DD/YYYY HH:MM AM/PM ET" vs Appian captures "8/27/2026 12:20 PM" (no padding, no "ET"). Gap G-PRQ-18 follows the screens.
- Empty FAIN: 02-payment-requests.md and the PNG show an empty cell; older 03-06-payment-requests-queue.md says "a dash in FAIN and Recipient, and in Owner(s)".
- Paging: FR-GRID-03 asks for « ‹ › », "1 – 20 of N" and rows per page (default 10 on Payment Requests, choices **[Confirm]**); the Appian captures only show the "6 items" footer, and the 34-row Active footer was not captured. Ours keeps the pager (G-PRQ-26 covers only the footer look).
- ALERT filter order: BR-ALR-01 / FR-GRID-02 say "list alerts alphabetically"; filter-alert-payment.png shows display order. G-PRQ-14 follows the screen.
- PORTFOLIO choices: Appian lists 2 values (FPR, SR); `lov/portfolios.csv` has 5. Unknown whether Appian lists only portfolios that have payment requests.
- Due exactly at now (D-009): 00-decisions.md decides "Overdue once now > due time", so due == now is not overdue; BR-MPA-70 gives Pending only for "due > now". Ours gives no time tag at equality (`paymentRequestAlerts.ts:51-56`). Which tag (Due Soon or Pending) to show at the exact instant is not recorded.
- DECISION values order: 03-06-payment-requests-queue.md "Approved, Rejected, Return of Funds, Cancelled" vs `lov/payment-request-decisions.csv` "Approved, Rejected, Cancelled, Return of Funds".

### GRT — Grants

**Grants**

- STATUS default: grants-full.png shows "Open, Pending, Re-opened"; FR-GRT-03 says "Open, Pending, Reopened, Unknown"; 07-grants.md says "Open, Pending, Re-opened, Unknown"; BR-GEN-01 spells "Reopened". Ours shows three values but, when no status is in the URL, the store filters with every status except Closed, i.e. Unknown included (`stores/grantModel.ts:97-101`), so the box and the rows can disagree.
- Status case: BR-GEN-01 "Screen labels use title case: Open, Pending, Reopened..." vs grants-full.png "OPEN" (G-GRT-18 follows the screen).
- Trend sign: FR-GEN-05 example "↓ 3,116 (−55%) vs. 30 days ago" vs grants-full.png "(73%)" (G-GRT-05 follows the screen).
- Filter rows: 03-grants.md / grants-full.png 4 per row vs 07-grants.md 8 per row (row 1 ... STATUS, row 2 PROJECT END DATE ... ALERT). Appian file wins; noted for the story.
- NOTE TAG and TASK STATUS: shown in Appian; FR-GRT-03 says they belong to Notes (out of scope, 00-decisions.md). Ours shows both boxes.
- "Add PAM Note to Selected Grants": in 07-grants.md, not in grants-full.png, Notes out of scope; ours has none.
- Obligation empty state: ours shows "No active grants with a budget period." (`ObligationPeriodChart.tsx:39-40`); 03-grants.md marks it "data or code gap, check on real data"; Appian empty text not captured.
- Grant Program / Program Office cell text ("CD - HEAD START STATE COLLABORATION", "OHS - HEAD START"): ours prints `grant_record.grant_program` / `program_office` as loaded; the local demo DB holds "Clean Water", so the format can only be checked on real data. Same for the PORTFOLIO / PROGRAM OFFICE / GRANT PROGRAM filter labels (ours use the CSV `name` column without the acronym; Appian Grants capture does not open those lists).
- Paging footer: not captured on Appian Grants; ours shows "N items" plus « ‹ › » and Rows per page (FR-GRID-03).

### REC — Recipients

**Recipients**

- ALERT default full list: 08/09 png cut it at "UEI Expired, UEI Exp 30 Days, UEI Exp 60 Days, ..." and 08-09-recipients.md copies the cut text; whether UEI Exp 120 Days / New Recipient / UEI Registration Missing follow is not recorded.
- Average Grants per Recipient: Appian shows "7"; ours rounds to 2 decimals (`recipientMetrics.ts:58`). Rounding rule not stated (FR-REC-01).
- Business Type donut colors: 08-09-recipients.md says "Colors follow the chart palette in this order" without hex values; charts are redacted in the PNGs.
- Export on ALL: FR-EXP-01 "Every list grid has an export (download) icon" vs 09_Recipients_All.png / 08-09-recipients.md "Export (ACTIVE tab only)". G-REC-08 follows the screen.
- NOTE TAG and TASK STATUS: shown in Appian, Notes out of scope (00-decisions.md); ours shows both boxes but they never narrow rows (`recipientGrid.ts:24-27`; not read by `routes/recipients.ts:44-53`).
- UEI legend case: 08-09-recipients.md states UPPERCASE only for the Business Type legend; the UEI legend case is not recorded (ours uppercases both).
- Grid rows, cell alignment of the count columns and the footer are redacted in 08/09 png; not specified.

### CON — Contacts

**Contacts**

- Q-CON-01 Panel columns: A and PNG by-grant-panel-open / by-recipient-panel-open show Name, Phone, Email, Role (and FAIN first on By Recipient) — no dates; FR-CON-01 AC1 (02_Functional_Requirements.md) lists "Role, Name, Phone, Email, Start Date, End Date". Screens were taken as the rule (G-CON-26); confirm.
- Q-CON-02 By Recipient [+] expander and "show more": FR-CON-02 says names "comma-separated and alphabetical, with 'show more'" and AC1 "A [+] on a row expands it into one line per grant"; A and PNG by-recipient-full show one name per line, every name, no [+]. Screens taken as the rule (G-CON-21, G-CON-23); confirm.
- Q-CON-03 By Contact: FR-CON-03 asks for an Active / All toggle, an Organization column and filter, and a third stat "Average Contacts per Recipient"; A, PNG by-contact-full and 14_Contacts_By_Contact show none of these (and no Status column). Screens taken as the rule (G-CON-33, -35, -36, -41); confirm.
- Q-CON-04 Sort arrow position: S "Grid" says the arrow sits "left of the sorted header"; A / PNG show "↑ at the right end of the header cell" (By Recipient Recipient, By Contact Name) and right after the header text on the panel FAIN. Appian taken.
- Q-CON-05 Recipient name casing: A says "Recipient (link, uppercase …)". Not clear whether Appian upper-cases with CSS or the stored data is upper-case (some names in PNG are mixed case, e.g. "[No Recipient Name] for UEI…"). Not raised as a gap.
- Q-CON-06 Phone format: A shows "(202) 690-5800" and "(323) 737-3900 ext. 300" (lower-case "ext."); VAL-18 (08_Validations…) says "(123) 111-2222 EXT. 1234" and our formatPhone writes "EXT." (src/stores/contactModel.ts:84). Displayed phones are printed as stored. Which is right?
- Q-CON-07 Role label for AO: Appian panel shows "AO" (PNG by-grant-panel-open); LOV recipient-roles.csv maps AO to "Grant ADO". We show "AO" (screen).
- Q-CON-08 Paging on By Grant / By Recipient: the Appian screenshots never show those grids' footers. We show the Pager with "Rows per page" and a "N items" line; not raised as a gap. If they use the same Appian footer as By Contact, G-CON-40 applies to them too.
- Q-CON-09 Donut legend labels: Appian legend uses the joined codes ("GMMUserPrimaryAssignment", "MGMEligibleOrganizations") while the grid Source column shows "GMM User Primary Assignment", "MGM Eligible Organizations" (A; PNG by-contact-full); LOV contact-sources.csv has only the spaced form for those two. Decide the legend text.
- Q-CON-10 Which contact-detail variant a panel/grid name opens: Contact Detail needs `type=grantor` for grantor staff (src/routes/contacts.ts:148). Grantor rows (GMS/GMO/PO/PAO) should open the grantor variant (FR-CON-04b), AO and PI/PD the recipient variant — confirm when G-CON-27 / G-CON-37 are built.

### RPT — Reports

**Reports: shared report parts (all report pages)**

- Period separator: U00 says "M/D/YYYY-M/D/YYYY" (hyphen, no spaces), U17 says "M/D/YYYY - M/D/YYYY" (spaced hyphen) and S16 shows an en dash "–". Which exact separator?
- G-RPT-02: removing the Apply button means filters must submit on change (client script). Confirm this is wanted for the server-rendered app, or accept an explicit button as a deliberate difference.

**Reports menu and landing page**

- The `/reports` landing page (ReportsPage.tsx:34-54, one line per report with a description) has no Appian screen; Appian's REPORTS is a menu only (A06, 02-home-nav-menu.md). Keep or drop it?
- What does "User Data Metrics" show? DEC names it but no screen or FR describes it. It may be the User Metrics page (A05) or the "User Metrics" tab of Dashboard Metrics (dashboard-metrics-user-metrics-tab.png) moved under Reports.

**Amendment Alerts (PAA)**

- Tiles: FR-RPT-05 lists two tiles (Total Active Amendments; Completed in the Last 30 Days); the Appian screen shows one tile "Total Active Amendments (PAA)" with a share line. Screen used above.
- Column order: FR-RPT-05 lists Recipient before PAA Type; the screen has PAA Type before Recipient. Screen used above.
- SUBSTATUS default: FR-RPT-05 says "default Submitted (Post Award) on the Active tab"; the screen shows "Any". Screen used above.
- The In-Progress Status donut is below the fold in the screenshot ("not captured yet"); its segment colours and labels are not recorded.

**Assignment Alerts**

- Layout (one or two columns, card names) is not specified by any record. Ours is one column with tiles, a donut "Assignment Alerts by Type" (AssignmentAlertsReport.tsx:69), then tabs, filters and grid. The donut is not in FR-RPT-01.

**Carryover**

- FR-RPT-02 adds an Alerts column and a "Remaining Amount total ($ and % of authorized)" tile; S15/U15 show no Alerts column and one tile. Ours follows the screen for columns but adds the total tile.
- Default sort is not shown in S15 (no arrow visible).

**Closeout**

- ALERT default order: U16 says "Closeout Ready, Closeout Past Due, ..."; BR-ALR-01 orders Closeout Past Due, Closeout Ready, Closeout Period; ours shows Closeout Ready, Closeout Period, Closeout Past Due (closeoutAlerts.ts:16-18). Which order is the default label?

**Drawdown**

- Each tile shows "Counts grants" / "Counts document numbers" (DrawdownAlertsReport.tsx:19-22, :128) per FR-RPT-04 AC1 / BR-MET-03; S17 shows no such line. Keep or drop?

**Payment Requests (report)**

- FR-RPT-08 lists a Status filter and no Recipient filter; S20/U20 show RECIPIENT and no STATUS. Screen used above.
- U20 colours for "PmtReq Due Soon" and for "Rejected" / "Return of Funds" in the Archived donut are not given.

**SF-425s**

- Filter rows: A06 (newer, 3 per row) and U23/S23 (older, 4-5 per row) differ only in wrapping; the order is the same. A06 is used above. Confirm the 3-per-row break is intended (it follows the narrower left card).
- FR-RPT-07 asks for two trend charts (Delinquency and Review, 3 months); U23 shows only the Delinquency trend (cut off). Build one or both?

### MGT — Management

**Management menu**

- A Combined Metrics page exists at `/combined-metrics` (routes/management.ts:75-87; CombinedMetricsPage.tsx) and is not in the menu. FR-MGT-07 says "the Appian page has a different label today"; A05 shows that page is "Metrics Dashboard" (Dashboard Metrics). Should Combined Metrics be merged into Dashboard Metrics and removed?

**Alert Metrics**

- FR-MGT-01 asks for "a 6-month trend chart" on this page; alert-metrics.png shows none. Screen used above (G-MGT-03). Should the 6-month trends live only on Dashboard Metrics?
- The full Category list is not recorded (only five examples). The full Sub-Category list between "In Progress" and "Reopened" is cut ("…") in A05. A source list is needed (lov/metric-labels.csv has different labels such as "UEI (Recipients) Expired", which match neither).

**Dashboard Metrics**

- A05 says "(more cards below, not captured yet)" for Post-Award Metrics; the rest of the cards are not recorded.
- "Avg #" is not defined: assume the monthly average of the daily alert-metric counts (BR-MET-07 window: 6 months for Management). Confirm.
- Exact line/bar hex colours are not recorded (only names: pink, purple, blue, teal, yellow).

**User Metrics**

- FR-MGT-04 (User Account metrics grid) and FR-MGT-02 (stacked bar, 6-month trend on this page) are not on the Appian User Metrics screens; A05 shows those charts on Dashboard Metrics > User Metrics. Screens used above (G-MGT-23, G-MGT-24).
- FR-MGT-05 lists User Activity filters Timestamp, Username, Environment, Site URL Stub, Record Type Name; the screen shows TIMESTAMP, USERNAME, ACTION, RECORD TYPE NAME. Screen used above (G-MGT-32).
- FR-MGT-06 spells "Login Date & Time", "Last Activity Date Time", "Logout Date & Time"; the screen shows "Log In Date & Time", "Last Activity Date & Time", "Log Out Date & Time". Screen used above (G-MGT-29).
- Action Type values and Record Type Names ("PAM WF Payment Request", "UPV2 SBR Grant") are Appian platform names. Which names should PAM record for its own pages?

**Payment Review Inboxes (with Add Inbox and Update Inbox Address dialogs)**

- FR-MGT-08 lists grid columns "Last Updated By, Last Updated On"; the screen has none. Ours follows the screen.
- add-inbox-dialog.png shows only the Grant Program dropdown (with its list open) and the footer; FR-MGT-08 says the Add form also has Email rows. Ours shows Email rows on Add. Are they shown before a program is picked?
- Placeholder "Select Grant Program" is italic in Appian (A05); a native `<select>` option cannot be styled italic. Accept?

**Payment request email thread**

- payment-request-email-thread.png shows several "Re:" and "FW:" replies sent back to the intake address for the same document number. No record says whether such replies create a new request, are ignored, or are treated as decisions (N-02 uses the separate decision address). Confirm.

### ADM — Administration

**Admin Settings**

- Are pam.feature.usageCapture, pam.email.testAdmins and pam.mode.test our names for SET's pam.metrics.capture, pam.mpa.testRecipients / pam.email.testMode? If so, rename or map them.

**Email Templates**

- FR-ADM-03 "[Confirm] whether template text editing is needed for the first build". Ours is view-only for text.

**Data load monitor**

- Times are shown in UTC ("yyyy-mm-dd hh:mm (UTC)", dataLoadMonitor.ts:19-23) while the schedule column is Eastern. No record specifies the display zone.

### GDP — Grant Detail

**Grant Detail**

- PAM Notes: D says Notes are out of scope for the POC, but the Appian screen shows a "PAM Notes" card with "No notes to display" (grant-detail-top.png), and ours shows a full notes table with Tag / Note / Created By / Created On and a pager (sections.tsx:83-117). Remove the card, or keep it empty with "No notes to display"?
- Alerts card title: screen "Alerts" (grant-detail-top.png) vs FR-GDP-05 "Grant Alerts". Logged as G-GDP-23 because the screen wins.
- Grantor Primary Assignments names: FR-GDP-05 "each name links to the contact" vs screen showing plain dark text (grant-detail-top.png). Ours links them.
- Financial Summary "Save filter" button and Export link (FinancialSummaryView.tsx:57-77): FR-GDP-06 AC3 requires saved filters and export; the screen shows neither.
- Financial Report columns: FR-GDP-07 (Report Type (SF-425), Frequency, Due Date, Submit Date, Status) vs screen headers (G-GDP-17). 07 lists both; logged per the screen.
- Financial Report ACTIVE rule: FR-GDP-07 "Open SF-425 reports ... 'All' toggle for past reports" vs the screen's ACTIVE tab showing a submitted "REPORT CERTIFIED" report. Which reports leave ACTIVE is not written anywhere.
- PAA tabs: screen captures only an "ALL" tab; FR-GDP-08 says "Open items first; toggle to show completed". Is there an ACTIVE tab like the other cards?
- NCC card: not captured in Appian. Title ("Non-Competing Continuations" vs "Non-Competing Continuations (NCC)" like PAA) and tabs are not specified.
- Rail history feed: FR-GDP-05 calls it "Recent Activity" with "View Email" on email events; the screen's feed heading is cut off, and what "Filters" offers is not shown.
- Recipient UEI Status card in the rail: FR-GDP-05 lists it; the screen shows "..." after EIN in Recipient Details, so whether it is a separate card is not specified.
- Contacts tab "All Contacts" section (contactsSection.tsx:111-144) is not in FR-GDP-10; keep it or drop it? 07 also says the Send Email To list comes "from the grant's Contacts tab".

### RDP — Recipient Detail

**Recipient Detail**

- Page title: not specified anywhere. Ours "Recipient Detail: {name}" (RecipientDetail.tsx:44); GDP's pattern would suggest a "Recipient: ... | UEI: ..." style title, but no record says so.
- State label: FR-REC-03 says "State"; the GDP screen's Recipient Details says "State/Territory" (grant-detail-top.png). Ours uses "State/Territory".
- Related Grants "Project Period" and "PMS Status" format (period text, which document number's status) are not specified.
- Grid styling of the Recipient Information cards (card titles, collapse) is not specified beyond "same pattern as Grant Detail".

### CDP — Contact Detail

**Contact Detail**

- Q-CDP-01 Grant Associations rows: FR-CON-04 lists the grid but not which rows; FR-GDP-10 describes Grant Associations as "other contacts linked to the grant" (non-primary). Ours lists the same rows as Primary Assignments (src/stores/contacts.ts:517-522), so the two grids duplicate each other. Should Grant Associations hold only non-primary roles (BR-ASG-03 primary = GMS/GMO/PO/PAO Assignment, Grant PI/PD, Grant ADO)?
- Q-CDP-02 Page layout: FR-CON-04 lists four parts only; Screen_Inventory.md says "Summary card plus Related Grants table". No Appian image. Is it one column of stacked cards, or summary on the side (Grant Detail style)?
- Q-CDP-03 Page title: ours "Contact Detail - <name>" (src/ContactDetail.tsx:43); no source gives the Appian title (Grant Detail uses "FAIN: … | Grant Program: …"). Is the title just the contact's name?
- Q-CDP-04 Phone display: same as Q-CON-06 ("ext." vs "EXT.", and whether imported phones are formatted on display) (src/ContactDetail.tsx:59).
- Q-CDP-05 "Back to Contacts" link (src/ContactDetail.tsx:178-182) always goes to By Contact; not in any source. Keep or drop?
- Q-CDP-06 Primary Assignments filter: BR-ASG-03 defines primary roles; we filter only by recipient vs grantor side (src/stores/contacts.ts:489-492), so an "Other" role (LOV recipient-roles.csv) would appear on the grantor variant. Confirm intended handling of "Other".

### PRD — Payment Request Detail (and its dialogs)

**Payment Request Detail (and its dialogs)**

- Due banner colour: 08V BAN-02 (`08_Validations…md:44`) and FR-MPA-12 say blue; detail-in-review-routed.png and detail-needs-routing.png show yellow. Screens taken (G-PRD-08).
- Return of Funds dialog text: 08V POP-04 (`:63`) "PMS will be notified once the decision is made."; return-of-funds-dialog.png shows two different paragraphs. Screen taken (G-PRD-28). POP-04 buttons "Next/Confirm" vs screen CANCEL/CONFIRM.
- Update Routing titles: 08V POP-06/07 and FR-MPA-07 "Update Routing Info" / "Confirm Updated Routing Info"; screens "Update Routing" / "Confirm Update Routing". Screens taken (G-PRD-23, G-PRD-26).
- Owners list in Update Routing: FR-MPA-07, PF-05 and VAL-10 require add/edit/remove owner rows; update-routing-dialog.png shows no owners list (ours has one, `UpdateRoutingDialog.tsx:173-202`). Not listed as a gap; needs a decision.
- Request Summary "Other detail": FR-MPA-04 says "Request Reason (and Other detail)"; screens show four fields only (no example with reason Other). Decide how Other detail shows.
- Grant Summary: FR-MPA-04 lists "Subaccount and Payee Account numbers"; screen does not show them and our ST-030 hides bank numbers.
- Approved / Rejected / Cancelled banners: FR-MPA-12 and 08V BAN-05..07 give one line "Payment Request Approved By: [user] On: [date]"; the only Appian decided screen (ROF) uses title + "Note:" / "By:" / "On:" lines. Layout for the other three not specified by a screen.
- Decision Note on Approve/Reject (our PAM-11) is not in POP-01/02; ROF screen shows none (G-PRD-29). Confirm whether to drop it from Approve/Reject too.
- Attachments section on Request Information and Emails tabs (our PAM-10, `PaymentRequestDetail.tsx:692-695, 737-738`): no Appian screen shows it.
- Who may act: DEC D-002 (anyone in the group) vs BR-MPA-21 "[Confirm] whether to limit to owners" vs our ST-019/PERM-17 owners-only. DEC taken (G-PRD-35).
- Cancelled tracker: FR-MPA-04 "shows Cancelled"; no Appian screen; ours adds a 5th "Cancelled" step (`PaymentRequestDetail.tsx:217-219`).
- detail-overdue-needs-routing.png shows Due Date "9/1/2026 12:20 PM" (not 8:00 PM): older data before the 8 PM rule; BR-MPA-01 kept.

### EML — Send Email (and its dialogs)

**Send Email (and its dialogs)**

- Template names: screen "Custom Blank" and "Grant FFR SF-425 Submission Overdue" (send-email-template-list.png) vs BR-EML-02 / TPL-03 / TPL-06 / 08 §5 "Custom Email" and "SF-425 Submission Overdue". Ours logs templateType "Custom Email" (routes/email.ts:208). Rename only the display text, or the stored names too? The other templates' screen names (UEI, No/Full Drawdown) are not captured.
- Custom template pop-up: POP-10 / FR-EML-01 require "You have selected the Custom Email template. Review and fill in the message body before sending."; the screen shows no pop-up (G-EML-16 logged per the screen).
- Closing line: 08 §5 and email-templates/README.md say every template, Custom Email included, ends "If you have any questions, please contact your Grants Management Team. Thank you," (custom-email.html body has "Thank you,"); the Custom Blank screen shows only the signature.
- Free-typed addresses: FR-EML-01 / VAL-13 allow typed addresses with "Separate each email address with a semi-colon (;)"; the screen shows chip boxes only, no input or hint.
- Grantor contacts scope: FR-EML-01 "(GMS, GMO, PO, PAO)" vs the screen listing 8 grantor staff (G-EML-13 logged per the screen).
- SF-425 items: BR-EML-01 says "the grant's overdue SF-425 reports"; the screen's table includes the submitted report with "SF-425 Review 14+ Days" (G-EML-19 logged per the screen). Confirm the selection rule (all reports with an SF-425 alert?).
- Picker footer buttons are cut off in both shots; 07 guesses Cancel / Save. Labels not specified.
- Toolbar info icon "ⓘ": what it shows is not specified.
- Test-mode notice (SendEmail.tsx:353-357): the Appian shots, taken in a TEST environment, show none; D also removes environment banners. Keep the notice or not?
- Send button state before a valid To/Subject/Body: FR-EML-01 AC1 says disabled; the screens show SEND navy in every state, so the disabled look is not specified.
- Send Email from Recipient Detail: title, pickers ("Recipient Contacts for <name>") and To source for a recipient with several grants are not specified.

### JOB — Daily emails and jobs

**Daily emails and jobs**

- N-01 recipients: 08D "To: the requester plus the owners" vs 08V N-01 "to all owners (or new owners only on re-route)". email-assignment-n01.png To line looks like a test list, so it does not settle it. Ours sends to owners only.
- N-01 "Date Due By": email-assignment-n01.png shows "12/18/2026 12:37 PM EST" (the received clock time) while the detail page shows Due Date "12/18/2026 8:00 PM" and BR-MPA-01 says 8:00 PM ET. Likely an Appian bug; confirm whether to copy it.
- Run days: 08D "every business day at 8:00 AM" vs FR-MPA-14 "each day" and the Appian dayOffset that handles Saturday (process-due-in-1-day-expression.png). Ours runs every day.
- N-06 table: 08V N-06 and n-06 template list 4 columns with Due Time as time only ("9:25 AM EST"); ours uses the 8 overdue columns and date+time (our PAM-11 criterion 2). No Appian pending-email screen in the record.
- N-07 table: 08V N-07 lists 4 columns (… Document Number); email-overdue-notification.png shows 8. Screen taken (ours matches).
- D-014 "history": TR-JOB-01 row 7 is PAM's own alert and event history write; ours names an Upstream load step "HISTORY". Confirm what the history step is.
- Overdue window is only the previous business day (BR-MPA-50); a request missed by a failed run is never notified. Not specified.
- `pam.mpa.reminderWindowHours` 24 vs older constant 4, marked [Confirm] (10-mpa-settings.md:67).
