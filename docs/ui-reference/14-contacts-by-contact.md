# 14 Contacts - By Contact

Image: `screens/14_Contacts_By_Contact.png`. Route: Contacts > BY CONTACT. Uses `00-shared.md`.

## Layout

- Page title "Contacts", page-level tabs as in `10-13`, BY CONTACT active.
- Two columns: card "Contacts List" on the left (about 73%), right stack: "Contact Stats", then "Source System Breakdown".

## Card "Contacts List"

- Filters, row 1: Search, PORTFOLIO, REGION, GRANT PROGRAM, then Saved filters and Refresh (no Export).
- Filters, row 2: PROGRAM OFFICE, CONTACT TYPE, RECIPIENT, SOURCE.
- Grid columns: Name, Phone, Email, Job Title, Contact Type, Source. Default sort: Name, ascending.
- Name is a link; Email is a mailto link with a dotted underline; Job Title shows UPPERCASE as stored.
- Source values read as labels, for example "GMM User Primary Assignment", "PMS", "MGM Eligible Organizations".

## Card "Contact Stats"

Two tiles side by side: Total Grantor Contacts, Total Recipient Contacts.

## Card "Source System Breakdown"

Donut with a legend of "Source (count)" items: GMMUserPrimaryAssignment, ManualEntrybyDownstreamUser_PAM, ManualEntrybyDownstreamUser_RXP, MGMEligibleOrganizations, PAM, PMS, RXP. Chart palette in this order.
