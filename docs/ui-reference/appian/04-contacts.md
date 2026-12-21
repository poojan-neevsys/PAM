# Appian PAM reference: Contacts

Source: nexus-test.acf.gov/suite/sites/pam/page/contacts (+ one dev-environment shot). Images in appian-ref/04-contacts/.

## Page
- Menu: CONTACTS active (white underline). Hover on a menu item: bold + underline.
- Title "Contacts", bold.
- "ADD RECIPIENT CONTACT" button at the top right of the page: seen only in the DEV environment (yellow "ACF DEVELOPMENT ENVIRONMENT" strip). Light grey outlined button, small uppercase grey text; hover shows a dark tooltip "Add Recipient Contact". Not in Test (writeback backed out): show only when the contact-edit feature switch is on.
- Page-level tabs: BY GRANT, BY RECIPIENT, BY CONTACT, with a 1px grey rule under the tab row.
  - Active tab: navy pill, white text. Inactive: navy text. Hovering an inactive tab: light grey box with a thin border.
- Side panel (Assignments) exists ONLY on By Grant and By Recipient. By Contact has none.

## Shared row behavior (By Grant, By Recipient)
- Row hover: light grey row background with a thin navy outline around the row; thin vertical cell lines appear.
- Clicking a row (anywhere but a link): row turns navy with white text, and the Assignments panel opens on the right.
- Hovering a link inside the selected row underlines it (white).
- With the panel open, the list card narrows to about 60%; the filters reflow (2 per row on By Grant, 2 rows on By Recipient).

## Assignments panel
- A small square close icon (square with x) sits above the panel's top-right corner, outside the card.
- Card titled "Assignments": search box + SEARCH, then Export, Saved filters, Refresh.
- By Grant panel columns: Name (link), Phone, Email (link with dotted underline), Role.
- By Recipient panel columns: FAIN (link, sorted ascending with ↑), Name, Phone, Email, Role.
- Role values: GMS Assignment, GMO Assignment, PO Assignment, PAO Assignment, AO, Grant PI/PD.
- Missing values show "–". Phone format "(202) 690-5800" (wraps onto two lines in the narrow panel).
- Footer: bold count + "items" at the bottom right ("6 items").

## BY GRANT: "Contacts List By Grants"
- Filters, full width, 5 per row: Row 1: search + SEARCH, REGION, GRANT PROGRAM, PROGRAM OFFICE, GMS, then Export, Saved filters, Refresh. Row 2: GMO, PO, PAO, AO, PI/PD.
- Panel open: Row 1 search + SEARCH, REGION, icons; then pairs: GRANT PROGRAM / PROGRAM OFFICE, GMS / GMO, PO / PAO, AO / PI/PD.
- Grid columns: FAIN (link), GMS, GMO, PO, PAO, AO, PI/PD. Names plain text, one person per cell, "–" if none. No sort arrow shown by default.

## BY RECIPIENT: "Contacts List by Recipients" (lower-case "by")
- Filters, one row: search + SEARCH, RECIPIENT, REGION, GRANT PROGRAM, PROGRAM OFFICE, then Export, Saved filters, Refresh.
- Panel open: Row 1 search + SEARCH, RECIPIENT, REGION, icons; Row 2 GRANT PROGRAM, PROGRAM OFFICE.
- Grid columns: Recipient (link, uppercase; default sort ascending, ↑ at the right end of the header cell), Active Grants, GMS, GMO, PO, PAO, AO, PI/PD.
- Missing recipient name: "[No Recipient Name] for UEI KLB8CYHHURM5".
- Role columns list every person, one per line (PO can show 4 names).

## BY CONTACT
- Two columns: "Contacts List" card left (about 73%), right stack (about 26%).
- Above the filters: "MY FILTERS" small bold label followed by saved-filter chips (navy chip, white text, e.g. "Test"); clicking a chip applies it.
- Filters: Row 1: search + SEARCH, PORTFOLIO, REGION, GRANT PROGRAM, then Saved filters, Refresh (NO Export). Row 2: PROGRAM OFFICE, CONTACT TYPE, RECIPIENT, SOURCE.
- Grid columns: Name (link, default sort ascending ↑), Phone ("(323) 737-3900 ext. 300"), Email (link, dotted underline), Job Title (uppercase, "–" if none), Contact Type ("Recipient"), Source ("GMM User Primary Assignment", "PMS", "MGM Eligible Organizations"; "–" if none).
- Clicking a row opens nothing (no side panel).
- Paging at the bottom right: "« ‹ 1 – 25 of 19,172 › »" (range bold; first/previous greyed on page 1). 25 rows per page.
- Right stack:
  - "Contact Stats" card: two tiles side by side: "Total Grantor Contacts" 1,315; "Total Recipient Contacts" 57,167.
  - "Source System Breakdown" card: donut (mostly dark green) with legend to the right, dot + "Label (count)", labels wrap:
    GMMUserPrimaryAssignment (39,442); ManualEntrybyDownstreamUser_PAM (36); ManualEntrybyDownstreamUser_RXP (62); MGMEligibleOrganizations (17,363); PAM (49); PMS (5,691); RXP (88).
    Hovering a segment shows a small label next to it, e.g. "MGMEligibleOrganizations 17363".
