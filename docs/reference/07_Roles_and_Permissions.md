# 07 — Roles, Groups and Permissions

Today PAM controls access with Appian groups. The rebuild keeps the same groups in `PAM_APP_GROUP` and checks membership on the server for every page and action (hiding a button is not enough).

## 1. Groups

| Group (rebuild name) | Appian group | Type | Purpose |
|---|---|---|---|
| ALL_USERS | `GMPA_GRP_ALL_USERS` | System | Every PAM user. Can open PAM and all read-only pages |
| ROLE_GMS | `PAT_GRP_GRANTS_MANAGEMENT_SPECIALIST` | Role | Grants Management Specialists |
| ROLE_GMO | `PAT_GRP_GRANTS_MANAGEMENT_OFFICER` | Role | Grants Management Officers |
| ROLE_PORTFOLIO_DIRECTOR | (role group, ref ID 1) | Role | Portfolio directors |
| ROLE_GRANT_STAFF | (role group) | Role | Other OGM staff |
| PORTFOLIO_[name] | one group per OGM portfolio | Portfolio | The user's portfolio (shown on User Accounts) |
| OGM_TECH_USERS | `PAM_GRP_OGM_TECH_USERS` / `GMPA_GRP_OGM_TECH` | System | OGM Tech team: Management tab, Payment Review Inboxes, delete any note |
| ADMINISTRATORS | Appian user type "Administrator" / `GMPA_GRP_ADMINISTRATORS` | System | System administrators: User Metrics, user management, settings, job re-runs |
| USER_MANAGEMENT | `GMPA_GRP_USER_MANAGEMENT` | System | Can create, deactivate and reactivate users and change groups |
| FEATURE_MPA | `PAM_GRP_FEATURE_MANAGE_PAYMENT_APPROVAL` | Feature | Sees Home → Payment Requests and My Assigned Payment Requests; can act on requests |
| FEATURE_MPA_ROUTING | `PAM_GRP_FEATURE_MANAGE_PAYMENT_APPROVAL_ROUTING` | Feature | Can add, change and remove Payment Review Inboxes (today: three named OGM business owners) |
| FEATURE_METRICS_ALERTS | `PAM_GRP_FEATURE_VIEW_METRICS_ALERTS` | Feature | Combined Metrics — alert view |
| FEATURE_METRICS_USERS | `PAM_GRP_FEATURE_VIEW_METRICS_USERS` | Feature | Combined Metrics — user view |
| MPA_TEST_RECIPIENTS | `PAM_GRP_TESTING_MPA_TO_EMAIL` | System | In test mode, MPA decision emails go to these members |
| JOB_ALERT_RECEIVERS | `PAM_GRP_PROCESS_MODEL_ALERT_RECEIVER` | System | Receive job failure emails |

Every user is in ALL_USERS, one role group and one portfolio group. Feature groups are added as needed.

## 2. Page access

| Page | Who can see it |
|---|---|
| Home, Grants, Grant Detail, Recipients, Recipient Detail, Contacts, Contact Detail, Grant Program / Program Office / Portfolio pages | ALL_USERS |
| Reports (all report pages, including Payment Request Alerts) | ALL_USERS |
| Home → Payment Requests (queue) | FEATURE_MPA |
| Payment Request Detail | FEATURE_MPA (read-only from the report for others: **[Confirm]**) |
| Management tab | OGM_TECH_USERS |
| Management → Alert Metrics | OGM_TECH_USERS |
| Management → User Metrics | ADMINISTRATORS |
| Management → Combined Metrics | FEATURE_METRICS_ALERTS or FEATURE_METRICS_USERS (user part only for FEATURE_METRICS_USERS) |
| Management → Payment Review Inboxes | OGM_TECH_USERS to view; FEATURE_MPA_ROUTING to change |
| User management, settings, job monitor | ADMINISTRATORS / USER_MANAGEMENT |

## 3. Action permissions

| Action | Where | Who | Extra conditions |
|---|---|---|---|
| Search, filter, sort, choose columns, export | All grids | ALL_USERS | — |
| Save / manage own filters | All grids | ALL_USERS | Only own filters |
| Send Email | Grant Detail, Recipient Detail | ALL_USERS | Test mode outside Production |
| Add Recipient Contact | Contacts, Grant Detail, Recipient Detail | ALL_USERS | Switch `pam.feature.contactEdit` (off in Production) |
| Edit Recipient Contact | Contact Detail | ALL_USERS | Same switch; non-PAM contacts: Comment only |
| Edit Grantor Assignment | Grants, Grant Detail, Assignment report | ALL_USERS **[Confirm]** limit to GMO / Portfolio Director | MGM grants only; switch `pam.feature.assignmentEdit` (off in Production) |
| Approve, Reject, Confirm Return of Funds | Payment Request Detail | FEATURE_MPA | Not overdue, not decided; reason and amount set. **[Confirm]** owners-only |
| Update Request, Update Routing | Payment Request Detail | FEATURE_MPA | Not overdue, not decided |
| Cancel payment request | Payment Request Detail | FEATURE_MPA | Not decided (allowed when overdue) |
| Decide by email reply | Email | Any sender in an allowed domain with the matching decision key | First decision wins |
| Add / update / remove Payment Review Inbox | Management | FEATURE_MPA_ROUTING | Agency domain emails only |
| View User Metrics grids | Management | ADMINISTRATORS | — |
| Create / deactivate / reactivate users, change groups | Admin | USER_MANAGEMENT / ADMINISTRATORS | Recorded in user management log |
| Change settings, re-run jobs | Admin | ADMINISTRATORS | Audited |

## 4. Data visibility

- All users see all grants, recipients, contacts and reports (no row-level restriction by portfolio today).
- Home shows only the signed-in user's assigned grants and payment requests (by assignment and owner email), but nothing is hidden elsewhere.
- PII shown: contact names, emails and phones of grantor and recipient staff. No SSNs or bank data are stored.

## 5. Test users

The Test environment uses shared test accounts by role (for example a GMO test user and a GMS test user). The rebuild should seed one test user per role group and feature group.
