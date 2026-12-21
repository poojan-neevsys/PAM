# PAM Rebuild — Requirements Package (v2)

**Product:** Post-Award Manager (PAM), Administration for Children and Families (ACF), Office of Grants Management (OGM)
**Purpose:** give an AI build tool and the team everything needed to rebuild PAM **as it works today** on a new stack, without Appian.
**Target stack:** Java 21, Spring Boot 3, MySQL 8; any modern web front end (React suggested).
**Version:** 2.0, December 6, 2026. Prepared by Sherkhan Zaman (NeevSys).

---

## What changed in v2

v1 covered the main screens and rules. v2 is a full pass over every source (Appian export, regression scripts, job aid, user and admin guides, release notes, test scripts, sprint notes, demo and knowledge-transfer recordings) and adds:

1. **Database additions kept small.** The existing database schema is the data model. Appian reads some screen data from records it syncs straight from Upstream, but the existing `UPV2_*` tables hold the same fields under mostly the same names; `3_Database/Column_Mapping_and_Additions.md` maps every field. Only 2 columns and 6 tables are added (`pam_mysql_schema_addendum.sql`): users, groups, saved filters, column choices and settings, which Appian keeps internally.
2. **Features missing from v1:** saved filters (with default, star, manage), Excel export, column chooser, rows per page and Load More, chart click-to-filter, Home Grant Progress, Grant Detail right rail and full summary, Contact Detail pages, record pages for grant program / program office / portfolio, the Management tab (Alert Metrics, User Metrics with four grids, Combined Metrics, Payment Review Inboxes), decisions by email reply, the daily Pending Action and Overdue emails, needs-routing email, account inactivity emails.
3. **Process flows** (13 diagrams) and the payment request **lifecycle** (`06`).
4. **Roles and permissions matrix** (`07`).
5. **Every validation, banner, pop-up and email text** (`08`), taken from the Appian code.
6. **Screen-to-data mapping** for every column (`09`).
7. **Pick lists, settings and colors** (`10`).
8. **Assumptions, constraints, dependencies, risks and acceptance tests** (`11`).
9. **Feature inventory with source traceability** — 90 features (`12`).
10. **Fallback user stories** — 53 stories (`13`).
11. **More rules from code:** PMS email parsing patterns, Request ID format, due-time storage, Due Soon/Pending, owner query, decision snapshot, New Recipient (exact), assignment status, grant date calculations, alert order and colors.
12. **Current Production state** of switched-off actions (Add/Edit Contact, Edit Grantor Assignment, inactivity emails) — built behind switches.

## How the package is organized

| Folder | Contents | Start with |
|---|---|---|
| `1_Requirements/` | What the system does and the rules it follows (Markdown for the AI tool, Word for people) | This README, then 01 → 13 |
| `1_Requirements/flows/` | Process flow pictures (PNG) and Mermaid sources | `06_Process_Flows.md` |
| `1_Requirements/Reference_Code/PAM_MPA_POC_Java/` | Small Spring Boot example of the payment approval workflow (source files, not zipped) | `README.md` inside |
| `2_UI_Screens/` | `screenshots/`: 22 redacted screenshots; `screenshots_unredacted/`: the original 23 Test-environment captures (show staff names, emails and phones — internal use only); `Screen_Inventory.md` describes each screen | `Screen_Inventory.md` |
| `3_Database/` | Base schema (194 tables), small addendum (2 columns, 6 tables), seed data (SQL and Excel), data dictionary, column mapping | `Data_Dictionary.md`, then `Column_Mapping_and_Additions.md` |

## Documents in `1_Requirements/`

| File | Contents |
|---|---|
| `01_Product_Overview.md` | What PAM is, users and roles, navigation, data sources, glossary |
| `02_Functional_Requirements.md` | Every screen and action (FR-…) with acceptance criteria |
| `03_Business_Rules.md` | Alert logic, MPA rules, parsing, routing, due time, email templates, metrics (BR-…) |
| `04_Non_Functional_Requirements.md` | Security, audit, performance, availability, accessibility, operations (NFR-…) |
| `05_Technical_Requirements.md` | Architecture, data model and additions, jobs, integrations, API outline, Appian-to-Java map (TR-…) |
| `06_Process_Flows.md` | 13 flows and the payment request lifecycle (PF-…) |
| `07_Roles_and_Permissions.md` | Groups, page access, action permissions |
| `08_Validations_Messages_and_Notifications.md` | Field rules, banners, pop-ups, every system email |
| `09_Screen_to_Data_Mapping.md` | Screen column → table.column |
| `10_Pick_Lists_and_Settings.md` | Pick lists, settings (replacing Appian constants), color tokens |
| `11_Assumptions_Constraints_Risks_and_Acceptance.md` | Assumptions, constraints, dependencies, risks, UAT checks |
| `12_Feature_Inventory_and_Traceability.md` | 90 features → requirement → source |
| `13_User_Stories.md` | Fallback backlog of 53 stories |

## Scope

**In scope:** Home; Grants and Grant Detail; Recipients and Recipient Detail; Contacts and Contact Detail; Reports (Amendment, Assignment, Carryover, Closeout, Drawdown, NCC, Payment Request, Recipient [UEI, New Recipient], SF-425); Manage Payment Approvals end to end (intake, routing, queue, decisions in PAM and by email, Return of Funds, daily notifications, inbox management); Send Email; Edit Grantor Assignment and Add/Edit Recipient Contact (behind switches, off in Production); grid features (search, filters, saved filters, column chooser, export); alerts and metrics; Management tab; user administration; nightly Upstream load.

**Out of scope this round:** PAM Notes (all note features and the Notes report), Grant Restrictions, redesigned screens, the retired Tasks tab and one-time bulk email campaign, and the live Upstream writeback (kept behind a switch that is off).

## Key facts for the build

- Most of PAM is read-only reporting over data loaded nightly from Upstream. Screens read from the existing `UPV2_*` tables, alerts from `GMPA_ALERT` (`09_Screen_to_Data_Mapping.md`).
- The parts that write data: payment requests and decisions, emails sent, assignment edits, contacts added in PAM, inbox changes, saved filters, alert and metric snapshots, usage logs.
- Payment approvals are the most important workflow.
- Load order: `pam_mysql_schema.sql` → `pam_mysql_schema_addendum.sql` → `pam_mysql_seed_data.sql`.
- **No real data is included.** Reference values are real; all emails are masked to `@example.gov` / `@example.org`; grants, recipients, people and payment requests are made up; mailbox addresses are placeholders. Do not send email to any address in the data.

## Conventions

- **[Confirm]** marks an item to check with OGM or against the Test environment. None blocks a first build.
- Appian object names are given so developers can check logic in the export.
- Times: stored UTC, shown and calculated in US Eastern time.

## Source material

Appian application export (site, record types, interfaces, expression rules, constants, process models, email template files); PAM database export; regression test scripts R13–R16 with R17–R20 additions; Jira test scripts (GC-2177, 2593, 2604, 2621, 2647, 2698, 2700, 2747, 2780, 2786, 2823 and others); MPA job aid R20; PAM User Guide and Admin Guide; release notes R19, R20 and R20.1; sprint overviews 10.4–11.2; data sync schedule; recorded demos and knowledge-transfer sessions; MPA email testing session and sample notification email; UI screenshots from the Test environment.

## Still needed from the team

1. Screenshots of the Management tab pages (Alert Metrics, User Metrics, Combined Metrics, Payment Review Inboxes) to confirm layouts.
2. The masked 40,000-record data set (for volume testing and exact status spellings).
3. OGM answers on the **[Confirm]** items, especially holidays in business days, owners-only decisions, the closeout SF-425 check, and the export limit.
