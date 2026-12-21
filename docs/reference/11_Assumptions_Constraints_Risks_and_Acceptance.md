# 11 — Assumptions, Constraints, Dependencies, Risks and Acceptance

## 1. Assumptions

| ID | Assumption |
|---|---|
| A-01 | The first build replicates today's PAM screens, rules and data structure. Redesigns come later. |
| A-02 | Notes and Grant Restrictions are out of scope for this round. Note tables stay in the schema but are not built against. |
| A-03 | Upstream (Palantir Foundry) stays the source of grant, PMS, SF-425, application, recipient, registration, contact and assignment data, through the same API objects Appian uses today. |
| A-04 | Upstream sends full refreshes nightly; volume is about 42,000–65,000 grants. |
| A-05 | PMS keeps emailing payment requests in today's text layout, so the parsing patterns (BR-MPA-62) still work. |
| A-06 | Users sign in with PIV through HHS SSO; the new app gets user identity from SSO and roles from PAM's own group tables. |
| A-07 | Business days are Monday–Friday without holidays, as today, unless OGM decides otherwise. |
| A-08 | Contact and assignment edits save to the PAM database; the Upstream writeback stays switched off until Upstream supports it. |
| A-09 | Settings marked "off in Prod" (contact edit, assignment edit, inactivity emails) stay off at go-live unless OGM says otherwise. |
| A-10 | All test data is masked or synthetic; no real email address receives mail from non-production. |

## 2. Constraints

| ID | Constraint |
|---|---|
| C-01 | Stack: Java 21, Spring Boot 3, MySQL 8; any modern web front end. |
| C-02 | Keep table and column names from `pam_mysql_schema.sql`; add only the 2 columns and 6 platform tables in the addendum. |
| C-03 | Federal system: Section 508 accessibility, FISMA moderate controls, HHS SSO, audit logging (see `04`). |
| C-04 | Email must go through the agency mail relay; system sender is the no-reply address. |
| C-05 | Times are stored in UTC and shown in US Eastern time. |
| C-06 | No production data leaves the agency environment; demo data is masked. |

## 3. Dependencies

| ID | Dependency | Needed for |
|---|---|---|
| D-01 | Upstream API access (OAuth 2.0 client credentials) for every object in TR-JOB-01 | Nightly load, on-demand grant load |
| D-02 | Mailboxes: MPA intake, MPA decision, dead-letter, no-reply, support | MPA |
| D-03 | Mail relay (SMTP) and inbound mail access (IMAP/Graph) | MPA intake and all emails |
| D-04 | HHS SSO (SAML or OIDC) integration | Sign-in |
| D-05 | Agency hosting environment, database, backups | All |
| D-06 | OGM decisions on the **[Confirm]** items | Rules |
| D-07 | Masked 40,000-record data set | Volume and performance testing |
| D-08 | Screenshots of the Management tab pages | Exact layouts of FR-MGT |

## 4. Risks

| ID | Risk | Impact | Mitigation |
|---|---|---|---|
| R-01 | Appian reads some screen data from records synced straight from Upstream, under field names that differ from the existing tables | Build tool looks for columns that do not exist | Use `Column_Mapping_and_Additions.md` and `09_Screen_to_Data_Mapping.md`; add only the 2 columns in the addendum |
| R-02 | PMS email layout changes | Requests land in Needs Routing | Keep patterns in settings; alert on parse failures; dead-letter mailbox |
| R-03 | Due-time logic built in server time instead of ET | Wrong overdue status | Build in ET; test DST boundaries (BR-MPA-01/02) |
| R-04 | Saved filters, user groups and column choices are Appian platform features, not data | Missed in rebuild | New tables in the addendum; FR-FLT, FR-GRID-05 |
| R-05 | Known Appian defects copied as-is (closeout SF-425 check, No Drawdown obligation period) | Wrong alerts | Flagged **[Confirm]**; decide before build |
| R-06 | Email decisions spoofed | Wrong decision sent to PMS | Domain allow-list + decision key + first-decision-wins |
| R-07 | Test mode left off in non-production | Real users or PMS get test emails | Startup check: refuse to start outside Prod if test mode is off |
| R-08 | Upstream object names or fields change | Load fails | Contract tests per object; load log alerts |
| R-09 | Volume growth past 65,000 grants | Slow grids | Indexes on keys and filter columns; server paging |

## 5. Verification and user acceptance

Build is accepted when each of these passes in the Test environment against masked data:

| ID | Check | Pass when |
|---|---|---|
| UAT-01 | Every FR acceptance criterion | Passes, with evidence (screenshot or log) |
| UAT-02 | Side-by-side with Appian | For 50 sample grants, every field on Grant Detail matches Appian Test |
| UAT-03 | Alert counts | Each alert tile count is within 0.5% of Appian Test on the same day's data; any difference explained |
| UAT-04 | MPA end-to-end | The 7 regression scenarios pass: insufficient info → routed by document number → approved in app; by subaccount + payee → rejected in app; complete info → rejected by email; approved by email after edit; cancelled by email; note-less cancel in app; second decision gets "already submitted" |
| UAT-05 | Due time | 20 test cases across weekdays, weekends, 8 PM boundary and DST changes match BR-MPA-01/02 |
| UAT-06 | Daily notifications | Pending (Friday → "Monday") and Overdue emails list the right requests and recipients |
| UAT-07 | Return of Funds | Both options, pop-up, banner and PMS email wording exact |
| UAT-08 | Permissions | Each row of `07` tested with a user in and out of the group |
| UAT-09 | Saved filters and export | Save, default, star, delete, apply; export matches the grid |
| UAT-10 | Test mode | No email leaves to a non-test address in Test |
| UAT-11 | Performance | NFR targets in `04` met with the 40,000-record set |
| UAT-12 | Accessibility | WCAG 2.1 AA / Section 508 checks pass on every page |
| UAT-13 | Nightly load | Full load completes inside the window; a failed object leaves the previous data in place |

Regression source: the PAM regression script (R13–R16 plus R17–R20 additions) — every step should map to an FR in this package (`12`).
