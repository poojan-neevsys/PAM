# PAM UI reference

Target look for PAM, taken from the current Appian app (ACF test environment, captured 2026-12-02).

- `screens/` holds the 23 screenshots (same file names as the PAM requirements packs use under "Screen capture").
- `00-shared.md` holds the design tokens and shared parts (top bar, cards, filter bar, grid, badges, tiles, charts, side panel). Every page uses these.
- The other files describe the screens: layout, sections, tabs, filters, columns and default sort.

| Spec | Screenshots |
|---|---|
| 01-home-dashboard.md | 01 |
| 02-home-nav-menu.md | 02 |
| 03-06-payment-requests-queue.md | 03, 04, 05, 06 |
| 07-grants.md | 07 |
| 08-09-recipients.md | 08, 09 |
| 10-13-contacts-by-grant-and-recipient.md | 10, 11, 12, 13 |
| 14-contacts-by-contact.md | 14 |
| 15-reports-carryover.md | 15 |
| 16-reports-closeout.md | 16 |
| 17-reports-drawdown.md | 17 |
| 18-reports-ncc.md | 18 |
| 19-reports-notes.md | 19 |
| 20-reports-payment-requests.md | 20 |
| 21-22-reports-recipient-alerts.md | 21, 22 |
| 23-reports-sf425.md | 23 |

Rules for whoever builds from this:

- Match layout, order, labels, casing, colors and spacing. Where the image and the text differ, follow the text.
- The screenshots contain real names, emails and phone numbers. Use them for layout only. Never copy any name, email, phone, FAIN, recipient or count from them into code, seed data or tests.
- Numbers in the images are examples. Values come from PAM data as today.
- This is a visual change only. Keep routes, permissions, data rules and existing tests as they are.
- Do not reproduce the Appian logo or the app-switcher. The left brand area shows the ACF logo if `public/acf-logo.svg` exists, otherwise the text "PAM".
