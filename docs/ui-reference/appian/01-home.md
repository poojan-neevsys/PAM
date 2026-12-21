# Appian PAM reference: Home > Home

Source: meeting recording screenshots, nexus-test.acf.gov/suite/sites/pam/group/home/page/home-page. Images in appian-ref/01-home/.

## Shell (shared by every page)
- (Appian shows a green "ACF TEST ENVIRONMENT" strip above the top bar. DECISION: do not build it.)
- Navy top bar. Left: "ADMINISTRATION FOR CHILDREN & FAMILIES" logo (white wordmark image).
- Menu, white uppercase, regular weight: HOME ˅, GRANTS, RECIPIENTS, CONTACTS, REPORTS ˅, MANAGEMENT ˅. Current section has a white underline.
- Right: app-grid icon, grey avatar circle with initials ("SG"), "appian" wordmark. DECISION: drop the app-grid icon and the appian wordmark; keep the avatar.
- HOME caret menu: navy panel under HOME with items "HOME" (bold, current) and "PAYMENT REQUESTS"; caret turns up while open.

## Page
- Title "Home", bold, top-left.
- Info line: info-circle icon + "The metrics below are based on the **N Grants** that have been assigned to you." (count bold).
- Two columns: left about 70% (two cards stacked), right about 28% (Quick Links, then 4 alert-area cards stacked). The right column scrolls with the page.

## Left card 1: My Assigned Payment Requests
- Grid columns: Request ID, Alerts, FAIN, Recipient, Received Date, Due Date.
- Empty: "No items available" centered.
- "See All" link centered under the grid (dotted underline).
- No filters, no search on this card.

## Left card 2: My Assigned Grants
- Title left; button right on the title line: "Add PAM Note to Selected Grants" (grey #DDDDDD background, dark bold text, no border).
- Filter rows (4 equal-width boxes per row; icon buttons at the end of row 1):
  - Row 1: search box (magnifier, italic placeholder "Search using keywords...") + SEARCH button (white, navy border and text); PORTFOLIO; REGION; GRANT PROGRAM; then icon buttons Export (download arrow), Saved filters (funnel with caret), Refresh (circular arrows).
  - Row 2: PROGRAM OFFICE; GMM/MGM; BUDGET PERIOD END DATE (shows "Any - Any"); PROJECT END DATE ("Any - Any").
  - Row 3: NOTE TAG; ALERT.
  - No Status, GMS, GMO, PO, PAO, Task Status filters on Home (those are Grants page only).
  - No "Apply Filters" button, no "Save Filters As" / "Manage My Filters" links: filters apply on selection; saved filters live in the funnel button.
- Grid columns: checkbox, FAIN, Alerts, Recipient, Grant Program, Program Office, GMM/MGM, Budget Period End Date, Project Period End Date.
- Default sort: Project Period End Date descending (down arrow left of that header).
- Empty: "No items available" centered.
- Footer bar (light grey) with "0 selected" bottom-left.

## Filter box (closed)
- One line, about 30px high, light grey border, white.
- Label small bold uppercase dark, thin vertical divider, value; empty shows italic grey "Any"; date range shows italic "Any - Any"; caret at right.
- With values: values bold, comma-separated, cut with "..." ("Carryover Available, Clos..."), then a circle-x clear icon, then the caret.

## Filter dropdown (open), all list filters
- Panel opens directly under the box, left-aligned to it; width at least the box, wider for long values (Grant Program panel is about 2.5x the box).
- Top: a search input with magnifier and italic placeholder "Search", with a navy focus border.
- One row per value, about 28px high, 12px text. Each row starts with a faint grey checkmark.
- Hover: light grey row background with a thin border.
- Selected rows: navy background, white text, white checkmark. Several rows can be selected (multi-select).
- About 11 rows visible, then the list scrolls (thin scrollbar on the right).
- Picking values applies at once; the box updates to show them.

## Filter values (exact)
- PORTFOLIO: "FPR - FAMILY PROTECTION & RESILIENCE", "SR - SCHOOL READINESS".
- REGION: Region 1 to Region 10.
- PROGRAM OFFICE: ANA - NATIVE AMERICANS; CB - CHILDREN'S BUREAU; ECD - EARLY CHILDHOOD DEVELOPMENT; FYSB - FAMILY AND YOUTH SERVICES; OCC - CHILD CARE; OCS - COMMUNITY SERVICES; OCSS - CHILD SUPPORT SERVICES; OFA - OFFICE OF FAMILY ASSISTANCE; OFVPS - FAMILY VIOLENCE PREVENTION AND SERVICES; OHS - HEAD START; OHSEPR - OFFICE OF HUMAN SERVICES EMERGENCY PREPAREDNESS AND RESPONSE.
- GRANT PROGRAM: "CODE - NAME" uppercase, alphabetical by code (AABD - AGED, AID TO THE BLIND AND TO THE TOTALLY AND PERMANENTLY DISABLED; ADPTASST - ADOPTION ASSISTANCE; AE - COMMUNITY-BASED ABSTINENCE EDUCATION PROGRAM; AEGP - ABSTINENCE EDUCATION GRANT PROGRAM; AH - HEAD START; AIP - ADOPTION AND LEGAL GUARDIANSHIP INCENTIVE PAYMENTS; AK - COMPETITIVE PERSONAL RESPONSIBILITY EDUCATION PROGRAM; AO - ABSTIN. ED. OLD HRSA; AP - PERSONAL RESPONSIBILITY EDUCATION PROGRAM INNOVATIVE; AR - COMPETITIVE ABSTINENCE EDUCATION PROGRAM; AT - TRIBAL PERSONAL RESPONSIBILITY FOR TEEN PREGNANCY PRE...; ...). Full list: docs/reference/lov/grant-programs.csv.
- GMM/MGM: GMM, MGM.
- NOTE TAG (title case): Amendment, Carryover, Closeout, Contact, Do Not Pay, FFR, New Grant - Establishment, Other, Payment, Payment Restriction, Payment Restriction Lifted, ... (list continues).
- ALERT (title case, sorted): Carryover Available, Closeout Past Due, Closeout Ready, Closeout Period, Full Drawdown 120 Days, No Drawdown 180+ Days, No Drawdown 120 Days, No Drawdown 90 Days, NCC Past End Date, NCC 30 Days Until Close, NCC 90 Days Until Close, ... (list continues).

## Date range filter (open)
- One panel with two calendars side by side: FROM (left) and TO (right).
- Each: an input "FROM | mm/dd/yyyy" (label small bold uppercase, italic grey placeholder); then left arrow, month dropdown, year dropdown, right arrow.
- Weekday header SUN MON TUE WED THU FRI SAT (small bold uppercase).
- 6-week day grid; days from other months faint grey; today shown in a light grey box.
- Footer: "TODAY" link left, "CLEAR" link right (navy, small uppercase).

## Right column
- Quick Links card: GrantSolutions, PMS, Grants.gov, SAM.gov, USASpending.gov; navy links, each followed by an external-link icon; one per line.
- Four alert-area cards, same layout:
  - Left part, centered: large navy icon, area name bold navy (about 20px), big bold count, "Grants with Alerts".
  - Thin vertical divider.
  - Right part: four rows, each a bold count with its label on the line under it.
  - Drawdowns (banknote icon): No Drawdown 90 Days; No Drawdown 120 Days; No Drawdown 180+ Days; Full Drawdown 120 Days.
  - Amendments (PAA) (document with $ icon; name wraps to two lines): PAA Active 45+ Days; PAA Active 1+ Year; NCC 90 Days Until Close; NCC 30 Days Until Close.
  - SF-425s (document icon): Submissions Overdue; Submissions Overdue 14+ Days; Approvals Overdue; Approvals Overdue 14+ Days.
  - UEIs (ID card icon): UEI Expired; UEI Exp 120 Days; UEI Exp 60 Days; UEI Exp 30 Days.

## Ours today (ours-current-grants.png) vs Appian, shell and filters
- Brand is plain text, not the logo; menu items bold and larger; an extra ADMINISTRATION item (admins only, kept on purpose).
- Whole page sits inside one big white card; Appian has a grey page with separate cards.
- "Save Filters As..." and "Manage My Filters" links shown; Appian has them inside the funnel button.
- Filter label and value run together ("PORTFOLIOAny"): no divider, no spacing.
- Clear icon shows on empty filters; Appian shows it only when values are picked.
- Date range is two inline date inputs; Appian is one "Any - Any" box opening a two-calendar panel.
- "Apply Filters" button and "Clear Filters" link; Appian applies on selection.
- Filter rows run off the right edge.
- "View 0 selected" button; Appian shows "0 selected" text in the grid footer.
