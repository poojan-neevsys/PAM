# Decisions for the PAM rebuild (apply to every page)

- No Appian platform chrome: no app-grid icon, no app-grid menu (Process HQ, Admin Console, ...), no "appian" wordmark. Keep the user avatar with initials.
- No environment banner: no green "ACF TEST ENVIRONMENT" strip and no yellow "ACF DEVELOPMENT ENVIRONMENT" strip. The top bar starts at the top of the page.
- Keep the PAM Administration menu (admins only), which Appian does not have.

## From Sherkhan's package and emails (Dec 6-9)
- Payment Request actions by state (FR-MPA-05):
  - Needs Routing, not overdue: Update Routing, Update Request, Cancel.
  - Routed / In Review, reason not Return of Funds: Approve, Reject, Update Routing, Update Request, Cancel.
  - Routed / In Review, reason Return of Funds: Confirm Return of Funds, Update Routing, Update Request, Cancel.
  - Overdue: Cancel only. Decided: none (read-only).
- Due = 8:00 PM ET on the 3rd business day (BR-MPA-01). Business days Mon-Fri, no holidays (D-003; holiday setting built but off).
- Overdue once now > due time (D-009). Due Soon tag when due in 1 business day (BR-MPA-04).
- Request Reason and Amount required before Approve, Reject or Return of Funds (BR-MPA-22).
- Banner text copies Appian exactly, including "Approval due in 1 business days."
- Top menu: Home, Grants, Recipients, Contacts, Reports, plus Management for permitted users, plus our Administration menu (admins only, kept as is by decision). User Data Metrics sits under Reports.
- Contacts: row click on By Grant / By Recipient opens the Assignments panel (FR-CON-01/02; order GMS, GMO, PO, PAO, AO, PI/PD, same role alphabetical, Export icon; By Recipient grouped by FAIN). Clicking a contact name opens the Contact Detail page (FR-CON-04), not a panel.
- Contacts, Assignments panel content (Dec 2026, replaces the older decision to keep our extras): the title "Assignments", one row with search, SEARCH, Export, Saved filters and Refresh, then the grid. By Grant columns: Name, Phone, Email, Role. By Recipient columns: FAIN, Name, Phone, Email, Role. No Last Updated, Add Recipient Contact, Send Email, Start Date or End Date in the panel. The list (about 60%) and the panel (about 40%) are two separate cards; the close icon sits above the panel.
- Home alert cards (FR-HOME-04): Drawdowns, PAAs & NCCs, SF-425s, UEIs always; Assignments, Carryover & Closeout, Payment Requests only when the user has those alerts. Each: icon, "Grants with Alerts" count, "% over 30 days" (BR-MET-05), sub-counts; clicking a sub-count filters My Assigned Grants.
- Open decisions: D-001 export cap 10,000 rows (setting); D-002 anyone in the payment approval group can act on any open request; D-004 closeout SF-425 check as a setting, off; D-011 contact edit, assignment edit, inactivity emails, writeback behind switches, off; D-014 nightly jobs chained: data load, alerts, history, metrics.
- Out of scope for POC: Notes and Grant Restrictions features, ATO/FedRAMP, encryption at rest, backups, retention, real HHS sign-on, live Upstream sync.
- Administration screens (FR-ADM-01..04: users and groups, settings, email templates, data load monitor) are rebuild-only; Appian does these in its Admin Console. DECISION (Poojan): keep the Administration menu where it is today in our PAM (admins only).
- Exact tag and alert-card colors: BR-ALR-02, BR-ALR-03. Alert display order: BR-ALR-01.
