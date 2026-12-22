# PAM source layout

**Rule: new code goes in the module for its page or data area; never grow `server.ts` or `contactStore.ts`.**
Keep every src file under 800 lines; split a module when it gets close.

## Server: `src/server.ts` + `src/routes/`

`server.ts` only sets up the app: `createServer` (stylesheet, health check, sign-in gate, CSRF check, session keep-alive),
the HTTPS/TLS listener and start-up checks. Each page's routes live in a route module. A route function gets a
`RouteContext` and returns `NEXT` when the request is not one of its routes; `server.ts` tries them in `PAGE_ROUTES` order.

| Module | Owns |
|---|---|
| `staticFiles.ts` (in `src/`) | `/pam.css` and the self-hosted Open Sans files under `/fonts/` (no sign-in needed) |
| `routes/context.ts` | `RouteContext`, `NEXT`, and shared request/response helpers (body reading, query lists, Excel export, export-too-large page) |
| `routes/access.ts` | Who the user is and what they may do: identity headers, groups, page and action policy, same-site and CSRF checks, nav context |
| `routes/auth.ts` | `/sign-in` and `/sign-out` (run before the sign-in gate) |
| `routes/admin.ts` | `/admin/*`: users, settings, simulate email, email templates, data load monitor; `/user-logins` |
| `routes/savedFilters.ts` | `/saved-filters` page and its save, delete and default actions |
| `routes/home.ts` | `/home`, its export, and Home notes |
| `routes/payments.ts` | Payment Requests queue, its export, the payment request detail page, decision and actions |
| `routes/paymentUpdates.ts` | Payment request Update Request, Update Routing and Confirm Return of Funds |
| `routes/paymentDecisions.ts` | Payment request Approve, Reject and Cancel |
| `routes/paymentInboxes.ts` | `/payment-review-inboxes` (grant program routing) |
| `routes/grants.ts` | `/grants`, grant detail, grant columns, exports, financial summary, group record pages, edit grantor assignment |
| `routes/grantHelpers.ts` | Grant grid filters and options, grant detail view data and renderers used by the grant routes |
| `routes/recipients.ts` | Recipients grid, recipient detail, Contacts By Recipient, and their exports |
| `routes/contacts.ts` | Contacts By Contact, contact detail, recipient contact add/edit/search, contact saves |
| `routes/email.ts` | `/send-email` and sent email view |
| `routes/management.ts` | Alert Metrics, User Metrics and Combined Metrics pages |
| `routes/reports.ts` | `/reports` and every alert report page, plus the Notes report |

## Data: `src/contactStore.ts` + `src/stores/`

`contactStore.ts` re-exports everything under its original names. `ContactStore` is a chain of classes, one per data
area, each extending the one before it (core first). A method may only call methods of its own area or an earlier one.

| Module | Owns |
|---|---|
| `stores/core.ts` | `StoreCore`: opens the database, creates and migrates the schema, flushes pending email audits, low-level helpers (`hasTable`, `readTransaction`, ...) |
| `stores/alerts.ts` | Active alerts (GMPA_ALERT) for grants, documents and payment request alert cards |
| `stores/emails.ts` | Email templates, sent emails and the email audit |
| `stores/grants.ts` | Grant grid query, grant record, grid columns, grant financials, assigned grants |
| `stores/events.ts` | Event log, grant activity and history, PAM notes, write-back errors |
| `stores/savedFilters.ts` | Saved grid filters |
| `stores/applications.ts` | Post-award amendments and non-competing continuations |
| `stores/sf425.ts` | SF-425 (FFR) reports and document budgets |
| `stores/uei.ts` | Grant UEI values and their change history |
| `stores/assignments.ts` | Grantor and recipient assignments of grants |
| `stores/contacts.ts` | Contacts grid, contact detail, recipient contact add/edit |
| `stores/recipients.ts` | Recipients list, recipient grid, recipient metrics, recipient history and alerts |
| `stores/payments.ts` | Payment requests: queue, workflow, grant lines, emails, history |
| `stores/grantRelationships.ts` | The related records of one grant (budgets, SF-425, documents, payment requests, alerts) |
| `stores/grantModel.ts` | Grant, recipient, filter, paging and grant record types and helpers |
| `stores/contactModel.ts` | Contact types and contact validation |
| `stores/assignmentModel.ts` | Assignment types, roles and assignment status rules |
| `stores/paymentModel.ts` | Payment request types and alert tags |
| `stores/eventModel.ts` | Event and email template types and event type codes |

## Other split modules

Each original file stays as a thin re-export of its folder, so existing imports keep working.

| Module | Owns |
|---|---|
| `contactsByGrant/types.tsx` | Grant detail tabs, view props and renderer types |
| `contactsByGrant/filters.tsx` | Grant keyword search, filter fields and saved filter queries |
| `contactsByGrant/grid.tsx` | The grants grid, column picker and multi-select filter |
| `contactsByGrant/filterForm.tsx` | The grant filter form and Save Filter dialog |
| `contactsByGrant/panels.tsx` | Assignments panel, Contacts view tabs, close icon, grant action links |
| `contactsByGrant/sections.tsx` | Grant detail sections: SF-425 reports, PAM notes, amendments, NCC |
| `contactsByGrant/contactsSection.tsx` | Grant detail contacts section and grant summary |
| `contactsByGrant/page.tsx` | The Contacts By Grant page component |
| `mpaDecision/actions.ts` | Request actions and when each is allowed |
| `mpaDecision/outbox.ts` | Decision emails and the decision email outbox |
| `mpaDecision/returnOfFunds.ts` | Return of funds response, email and recording |
| `mpaDecision/requestReads.ts` | Reading a request's rejection reason and decision stamp |
| `mpaDecision/decide.ts` | Recording a payment request decision |
| `mpaDecision/emailDecision.ts` | Decisions sent by email reply |
| `mpaDecision/update.ts` | Payment request updates by the owner |
| `mpaIntake/schema.ts` | Intake settings and the payment request schema and migrations |
| `mpaIntake/requests.ts` | Stored request details, change tracking, received emails, attachments |
| `mpaIntake/routingEmails.ts` | Audited routing emails and payment request ids |
| `mpaIntake/receive.ts` | Receiving an intake email and deciding whether it is for PAM |
| `mpaIntake/parse.ts` | Parsing intake emails into request and routing details |
| `mpaIntake/process.ts` | Processing one intake message end to end |
| `mpaIntake/reroute.ts` | Rerouting a payment request |
| `mpaRouting/assignments.ts` | Owner assignment rules for routing |
| `mpaRouting/emails.ts` | Assignment and dead-letter emails, email address checks |
| `mpaRouting/dueTime.ts` | Business-day due time in Eastern Time |
| `mpaRouting/lookup.ts` | Finding grants, owners and program inboxes for a document number |
| `mpaRouting/upstreamGrant.ts` | Fetching and storing a missing grant from upstream |
| `mpaRouting/route.ts` | Routing a payment request and sending its emails |
| `nightlyAlertRefresh/shared.ts` | Lazy module loaders and shared row types |
| `nightlyAlertRefresh/grantRules.ts` | Missing-role and carryover alert candidates |
| `nightlyAlertRefresh/sf425.ts` | SF-425 alert candidates |
| `nightlyAlertRefresh/applications.ts` | PAA and NCC alert candidates |
| `nightlyAlertRefresh/uei.ts` | UEI expiry alert candidates |
| `nightlyAlertRefresh/newRecipients.ts` | New recipient and new grant alert candidates |
| `nightlyAlertRefresh/drawdown.ts` | Drawdown and closeout alert candidates |
| `nightlyAlertRefresh/rules.ts` | The alert rule list |
| `nightlyAlertRefresh/refresh.ts` | Alert schema and the nightly refresh itself |
| `nightlyChain/steps.ts` | The nightly chain steps and upstream refresh feeds |
| `nightlyChain/schedule.ts` | Eastern Time schedule helpers |
| `nightlyChain/switches.ts` | Data sync log and job on/off switches |
| `nightlyChain/locks.ts` | Job locks so one job runs at a time |
| `nightlyChain/run.ts` | Running the chain, reruns and last-run status |
| `nightlyChain/upstreamLoad.ts` | Replacing a table from its staging copy |

- Tests: test files are .mjs or .js and import built code from dist/*.js; never import .ts source files from a test.

## Reference

UI source of truth: docs/ui-reference/appian/*.md (decisions in 00-decisions.md). Rules: docs/reference/02_Functional_Requirements.md, 03_Business_Rules.md, 08_Validations_Messages_and_Notifications.md.
