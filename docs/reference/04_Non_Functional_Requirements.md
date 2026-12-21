# 04 — Non-Functional Requirements (v2)

Requirement IDs: **NFR-[area]-[number]**. Items marked **[Confirm]** are sensible defaults that ACF has not formally stated.

---

## 1. Security

**NFR-SEC-01 Authentication.** Users sign in through HHS single sign-on (HHS AMS) with a PIV card. PAM does not store passwords. The build must support SAML 2.0 or OpenID Connect so it can connect to the HHS identity provider. For the prototype, a simple login with test users is acceptable behind a configuration switch.

**NFR-SEC-02 Authorization.** Access is by group (role, portfolio, feature and system groups), checked on the server for every page and action. The full matrix is in `07_Roles_and_Permissions.md`. Read-only pages are open to every signed-in user; the payment request queue, Management tab, inbox changes, user metrics and administration are limited to their groups.

**NFR-SEC-03 Session.** Sessions end after 15 minutes of inactivity **[Confirm]**, with a warning before sign-out.

**NFR-SEC-04 Data in transit and at rest.** HTTPS (TLS 1.2 or higher) for all traffic. Database and backups encrypted at rest. FIPS 140-validated encryption modules where the hosting platform offers them.

**NFR-SEC-05 Secrets.** No passwords, API keys or tokens in source code or configuration files in the repository. Use environment variables or a secrets manager. The Upstream OAuth client secret and the mailbox credentials are secrets.

**NFR-SEC-06 Federal compliance.** PAM currently holds an Authority to Operate (ATO, granted August 9, 2024) on the Appian platform. A rebuilt system needs its own ATO. Design to NIST SP 800-53 moderate baseline controls, and host on a FedRAMP-authorized cloud.

**NFR-SEC-07 Personal data.** PAM stores names, work emails and phone numbers of ACF staff and recipient contacts. No Social Security numbers or bank details. Payment Request IDs are masked in any document or screenshot shared outside the team.

**NFR-SEC-08 Input safety.** Protect against the OWASP Top 10: parameterized queries, output encoding, CSRF protection on state-changing requests, and sanitized rich-text email bodies.

**NFR-SEC-09 Non-production email safety.** In every non-production environment, all outgoing email goes to a fixed test address list (TR-INT-06). Real recipient or government addresses must never receive email from a test system.

## 2. Audit and history

**NFR-AUD-01** Every user action that changes data writes a history event with user, time, record, old value and new value: payment request received, routed, updated, decided; email sent; assignment edited; contact added or edited; Payment Review Inbox changed.

**NFR-AUD-02** Every email sent or received by PAM is stored with its full content and linked to the record it concerns.

**NFR-AUD-03** Sign-ins, sign-outs and page visits are captured for user metrics.

**NFR-AUD-04** History and email logs cannot be edited or deleted by users.

**NFR-AUD-05 Retention.** Keep payment request records, decisions, emails and history for at least 6 years **[Confirm]** against ACF's records schedule.

## 3. Performance and capacity

**NFR-PRF-01** List pages return the first page within 3 seconds at current volume. Detail pages load within 3 seconds.

**NFR-PRF-02 Volume.** About 42,000 grants today, up to about 65,000; a few hundred thousand rows in the largest tables (PMS line items, applications, history). About 3,100 CFDA rows, 340 grant programs, 14 program offices, 5 portfolios.

**NFR-PRF-03 Users.** A few hundred named users; tens of concurrent users.

**NFR-PRF-04 Nightly sync.** The full nightly refresh from Upstream, including alert recalculation, finishes before 6:00 AM ET.

**NFR-PRF-05 Paging.** All grids page on the server and show an exact total count (FR-GRID-03). "Load More" lists stop at 500 rows.

**NFR-PRF-06 Export.** Exporting a filtered grid of up to 65,000 rows to Excel completes within 30 seconds.

## 4. Availability and recovery

**NFR-AVL-01** Available during business hours, 7:00 AM to 8:00 PM ET, Monday to Friday, at 99.5% **[Confirm]**. The 8:00 PM ET payment request deadline means evening availability matters.

**NFR-AVL-02** Planned maintenance happens outside business hours and is announced.

**NFR-AVL-03 Backups.** Daily database backups; restore tested. Recovery point 24 hours, recovery time 8 hours **[Confirm]**.

**NFR-AVL-04 Sync failure.** If a nightly sync job fails, PAM keeps showing the last good data, records the failure in the sync log, and alerts the support team. A job can be re-run without duplicating data.

**NFR-AVL-05 Email failure.** If an email cannot be sent, the action is not lost: the decision is saved, the failed email is queued for retry, and the failure is logged.

## 5. Usability and accessibility

**NFR-USE-01 Section 508.** Meet Section 508 and WCAG 2.1 AA: keyboard access, visible focus, labels on all inputs, color contrast, and no information carried by color alone (alert badges carry text as well as color).

**NFR-USE-02 Browsers.** Current Microsoft Edge and Google Chrome on Windows. Usable on a laptop screen (1366 × 768) without horizontal scrolling on the main pages.

**NFR-USE-03 Look and feel.** The first build matches the current PAM screens in `2_UI_Screens/`: navy header, alert badge colors from `GMPA_ALERT_TYPE`, tiles and donut charts on report pages. Follow the U.S. Web Design System where a choice is open.

**NFR-USE-04 Consistency.** The same grid, filter, badge and tile components are used on every page (FR-GEN-03 to 06).

**NFR-USE-05 Dates and money.** Dates display as M/D/YYYY; date-times in US Eastern time with "ET". Money as US dollars with thousands separators and cents (for example $44,000.00).

**NFR-USE-06 Wording.** Use "report" and "report views", not "dashboard", in user-facing text.

## 6. Maintainability and operations

**NFR-MNT-01 Environments.** Development, Test and Production, with configuration (not code) deciding environment behavior.

**NFR-MNT-02 Configuration over code.** Alert colors and order, email templates, request reasons, Payment Review Inboxes and reference lists are data in tables, not hard-coded.

**NFR-MNT-03 Logging and monitoring.** Structured application logs; health check endpoint; alerts to the support team on sync failure, email failure and repeated errors.

**NFR-MNT-04 Automated tests.** Unit tests for every business rule in `03_Business_Rules.md` (especially alert thresholds and the payment request due-date rule, using the examples given), and end-to-end tests for the payment approval workflow.

**NFR-MNT-05 Deployment.** Automated build and deployment pipeline with a rollback path. Database changes are scripted and versioned (for example Flyway or Liquibase).

**NFR-MNT-06 No vendor lock-in.** Open-source frameworks and libraries only; no per-user licensing.


**NFR-MNT-04 Feature switches.** Contact edit, assignment edit, Upstream writeback, inactivity emails, MPA processing and test modes are runtime settings (`10_Pick_Lists_and_Settings.md`), changeable by an administrator without a deployment, and every change is audited.

**NFR-MNT-05 Startup safety check.** Outside Production the application refuses to start if MPA or email test mode is off.

**NFR-USE-07 Auto-refresh.** The payment request queue refreshes its counts and rows about every 30 seconds after activity without losing filters or scroll position.
