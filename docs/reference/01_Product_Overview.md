# 01 — Product Overview (v2)

## 1. What PAM is

The Post-Award Manager (PAM) is a single web application for ACF Office of Grants Management (OGM) staff to **view, understand and act on** grant data that otherwise sits in several systems: GrantSolutions (awards, amendments, contacts), the Payment Management System (PMS: drawdowns, payments, SF-425 financial reports), and SAM.gov (UEI registrations).

Before PAM, staff downloaded data from each system into their own spreadsheets. PAM brings the data together each night, flags what needs attention (alerts), and lets staff take a few actions in one place: decide payment requests, email recipients, and update grant assignments.

### Goals
1. Faster, easier access to grant data from many systems in one place.
2. Clear visibility of status and overdue items through alerts.
3. Up-to-date contacts and simpler outreach to recipients.
4. Common reports that support decisions.
5. Automation of repeat tasks (for example routing payment requests and sending reminders).

## 2. Users and roles

| Role | Who they are | What they do in PAM |
|---|---|---|
| **GMS** (Grants Management Specialist) | OGM staff assigned to grants | Main user. Reviews assigned grants and alerts, decides payment requests, emails recipients, adds contacts |
| **GMO** (Grants Management Officer) | OGM officers who supervise grants | Same as GMS, plus final approvals; edits GMS/GMO assignments |
| **Portfolio Director** | OGM managers over a portfolio | Views portfolio-wide reports; edits assignments |
| **Grant Staff** | Other OGM staff | View access |
| **PO / PAO** (Program Officer / Program Analyst Officer) | Program office staff | Shown as assigned roles on grants; read access (future: own landing page) |
| **OGM Tech** | OGM technology team | Sees the Management tab (Alert Metrics, Payment Review Inboxes) |
| **Administrator** | System administrators | Manages users and groups, settings, jobs; sees User Metrics |
| **MPA business owners** | A few named OGM staff | Change Payment Review Inboxes (who gets payment requests per grant program) |

Notes:
- Today every user sees the same screens. The difference is the **Home page**: users with assigned grants see their own grants, payment requests and alerts.
- Users belong to a **role group** (GMS, GMO, Portfolio Director, Grant Staff), a **portfolio group**, and optional **feature groups** (payment approvals, inbox routing, metrics). Full matrix: `07_Roles_and_Permissions.md`.
- Recipient-side roles shown on contacts: **AO** (Authorizing Official) and **PI/PD** (Principal Investigator / Project Director).

## 3. Navigation

Top navigation bar:

| Menu | Pages |
|---|---|
| **Home** | Home page; Payment Requests (the MPA working queue) |
| **Grants** | Grants list → Grant Detail |
| **Recipients** | Recipients list → Recipient Detail |
| **Contacts** | By Grant, By Recipient, By Contact → Contact Detail |
| **Reports** | Amendment Alerts, Assignment Alerts, Carryover Alerts, Closeout Alerts, Drawdown Alerts, NCC Alerts, Payment Request Alerts, Recipient Alerts (UEI, New Recipient), SF-425 Alerts (Notes Report: out of scope) |
| **Management** (OGM Tech only) | Alert Metrics, User Metrics (administrators), Combined Metrics, Payment Review Inboxes |
| **User menu** | Name, settings, sign out |

Quick links on the Home page open external systems in a new tab: GrantSolutions, PMS, Grants.gov, SAM.gov, USASpending.gov.

## 4. Where the data comes from

| Data | Source system | How it reaches PAM |
|---|---|---|
| Grants, budget and project periods, grant status | GrantSolutions / PMS | Upstream, nightly |
| Financial summary by document number, line items (FCO) | PMS | Upstream, nightly |
| SF-425 (FFR) report status | PMS | Upstream, nightly |
| Amendments (PAA) and continuations (NCC) | GrantSolutions | Upstream, nightly |
| Recipients, UEI registrations and expiration dates | SAM.gov / GrantSolutions | Upstream, nightly |
| Grant contacts and assignments (GMS, GMO, PO, PAO, AO, PI/PD) | GrantSolutions (GMM) and PAM (MGM grants) | Upstream, nightly; PAM edits for MGM grants |
| Payment requests | PMS | Email to the PAM MPA intake mailbox; decisions can also come back by email reply |
| Program, office, portfolio and CFDA reference data | Upstream | Nightly |
| Alerts, metrics, history, emails sent | PAM | Calculated or recorded by PAM |

## 5. Glossary

| Term | Meaning |
|---|---|
| **FAIN** | Federal Award Identification Number; the grant number shown to users (for example 90XX1234) |
| **Grant PK** | Internal unique key for a grant (`GRANT_PK`) |
| **Document number** | PMS account number for a grant's funds. One grant can have several (one per budget year); rarely one document number links to two grants |
| **UEI** | Unique Entity Identifier for a recipient organization (from SAM.gov); expires and must be renewed |
| **Recipient** | The organization that receives the grant |
| **PMS status** | O = Open, P = Pending, R = Reopened, C = Closed |
| **Discretionary / Mandatory** | Grant program category; discretionary grants are competitive, mandatory grants are formula or entitlement |
| **GMM / MGM** | GMM grants get their GMS/GMO assignments from GrantSolutions. MGM grants are managed manually, so assignments are set in PAM |
| **PAA** | Post-Award Amendment (application type) |
| **NCC** | Non-Competing Continuation (application type) |
| **SF-425 / FFR** | Federal Financial Report a recipient must submit on a schedule |
| **Drawdown** | Money a recipient pulls from its grant in PMS |
| **Carryover** | Unspent funds from one budget period that may move to the next |
| **Closeout** | End-of-grant process after the project period ends |
| **MPA** | Manage Payment Approvals; the payment request workflow in PAM |
| **Payment Review Inbox** | A shared mailbox for a grant program that receives payment requests for review |
| **Return of Funds** | A payment request where the recipient returns money; a special decision type |
| **Upstream** | ACF's data platform (Palantir Foundry) that feeds PAM |
| **Alert** | A flag PAM calculates on a grant, document number, application or recipient when something needs attention (28 types) |

| **Synced record** | Appian's way of holding Upstream data inside Appian; the rebuild reads the same data from the existing `UPV2_*` tables |
| **Owner(s)** | The people and inboxes a payment request is routed to |
| **Decision key** | A random code in each payment request that an email decision must carry |
| **Dead-letter mailbox** | The OGM mailbox that gets payment requests PAM cannot route |
| **Saved filter** | A named set of grid filters a user saves, optionally as their default |
