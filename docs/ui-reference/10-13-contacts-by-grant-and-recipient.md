# 10 to 13 Contacts - By Grant and By Recipient

Images: `screens/10_Contacts_By_Grant.png`, `11_Contacts_By_Grant_Assignments_Panel.png`, `12_Contacts_By_Recipient.png`, `13_Contacts_By_Recipient_Assignments_Panel.png`. Route: Contacts. Uses `00-shared.md`.

## Layout

- Page title "Contacts".
- Page-level tabs: BY GRANT, BY RECIPIENT, BY CONTACT, with a 1px rule under the tab row. These replace the current left sidebar links.
- One full-width card. When a row is clicked, the Assignments side panel opens (see Side panel in `00-shared.md`).

## BY GRANT: card "Contacts List By Grants"

- Filters, row 1: Search, REGION, GRANT PROGRAM, PROGRAM OFFICE, GMS, then Export, Saved filters, Refresh.
- Filters, row 2: GMO, PO, PAO, AO, PI/PD.
- Grid columns: FAIN, GMS, GMO, PO, PAO, AO, PI/PD.
- With the panel open the list is narrower and the filters wrap 4 per row.

## BY RECIPIENT: card "Contacts List by Recipients"

- Filters: Search, RECIPIENT, REGION, GRANT PROGRAM, PROGRAM OFFICE, then Export, Saved filters, Refresh (wraps to 2 rows when the panel is open).
- Grid columns: Recipient, Active Grants, GMS, GMO, PO, PAO, AO, PI/PD. Default sort: Recipient, ascending.
- Role cells list every name, one per line.

## Assignments side panel

- Opens when a row is clicked; that row turns #264A64 with white text.
- Card title "Assignments". Search and SEARCH button, then Export, Saved filters, Refresh on the right.
- From BY GRANT, columns: Name, Phone, Email, Role.
- From BY RECIPIENT, columns: FAIN, Name, Phone, Email, Role. Default sort: FAIN, ascending.
- Name is a link to Contact Detail. Email is a mailto link with a dotted underline.
- Role values: GMS Assignment, GMO Assignment, PO Assignment, PAO Assignment, AO, Grant PI/PD.
- Item count bottom right ("6 items").
- The close icon above the panel closes it and the list returns to full width.
