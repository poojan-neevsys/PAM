# Column Mapping and Additions

**Use the existing schema (`pam_mysql_schema.sql`) as the data model.** In Appian today, the screens read grant, recipient, PMS, SF-425, application and reference data from records Appian syncs directly from Upstream. The existing `UPV2_*` tables hold the same data with mostly the same fields. This file maps each field the screens use to its existing column. Only two columns and six platform tables are added (`pam_mysql_schema_addendum.sql`).

Load order: `pam_mysql_schema.sql` → `pam_mysql_schema_addendum.sql` → `pam_mysql_seed_data.sql`.

## 1. What is added

| Addition | Why |
|---|---|
| `UPV2_GRANT.FUNDING_OPPORTUNITY_NUMBER` | Shown on Grant Detail; not in the existing table |
| `UPV2_PMS_GRANT_SUMMARY.GRANT_DELIMITED_COUNT` | A document number can belong to two grants; screens show one PMS status per grant |
| `PAM_APP_USER`, `PAM_APP_GROUP`, `PAM_APP_USER_GROUP` | Users and groups (Appian keeps them internally) |
| `PAM_USER_SAVED_FILTER` | Saved filters (Appian platform feature) |
| `PAM_USER_GRID_PREFERENCE` | Column choices and rows per page |
| `PAM_APP_SETTING` | Switches, mailbox addresses, test lists (Appian constants) |

## 2. Tables the screens read

| Data | Existing table |
|---|---|
| Grant | `UPV2_GRANT` |
| Recipient Detail | `UPV2_RECIPIENT_DETAIL` |
| PMS Grant Document Number | `UPV2_PMS_GRANT_SUMMARY` |
| PMS Grant Document Number Detail | `UPV2_PMS_GRANT_FCO_LINE` |
| PMS Agency Status FFR | `UPV2_PMS_AGENCY_STATUS_FFR` |
| Application | `UPV2_APPLICATION` |
| Recipient Registration | `UPV2_RECIPIENT_REGISTRATION` |
| Grant Program | `UPV2_ADMIN_GRANT_PROGRAM` |
| Recipient Organization | `UPV2_RECIPIENT_ORGANIZATION` |
| OGM Portfolio | `UPV2_ADMIN_OGM_PORTFOLIO` |
| ACF Program Office | `UPV2_ADMIN_ACF_PROGRAM_OFFICE` |
| CFDA | `UPV2_ADMIN_CFDA` |
| Grant ↔ UEI, grant program, program office, portfolio links | `UPV2_GRANT_UEI`, `UPV2_GRANT_GRANT_PROGRAM`, `UPV2_GRANT_ACF_PROGRAM_OFFICE`, `UPV2_GRANT_OGM_PORTFOLIO` |
| Document number ↔ CAN, subaccount | `UPV2_PMS_GRANT_SUMMARY_CAN`, `UPV2_PMS_GRANT_SUMMARY_SUBACCOUNT` |
| Grant contacts and assignments | `UPV2_SBR_GRANTCONTACT`, `UPV2_SBR_GRANTASSIGNMENT` (Appian also has identical-column copies `UPV2_CRMDB_GRANTCONTACT` / `UPV2_CRMDB_GRANTASSIGNMENT`; the POC uses the `UPV2_SBR_` pair, which the seed data fills) |
| Stored alerts | `GMPA_ALERT` (one row per active alert; `ALERT_TYPE_ID` → `GMPA_ALERT_TYPE`; `GRANT_PK`, `RECIPIENT_UEI`, `OTHER_KEY` = document number / report / application key). Appian also writes per-record alert tags to `UPV2_SBR_*_Z.ALERT_TAG*` and `CALC_ALERT_*` columns; the POC can use `GMPA_ALERT` alone |
| Region | recipient state → `UPV2_ADMIN_REF_STATE.REGION_NUMBER` → `UPV2_ADMIN_REF_REGION` |
| Payment requests, emails, history, inboxes, metrics, usage | `PAM_WF_PAYMENT_REQUEST*`, `PAM_EMAIL_RECEIVED`, `PAM_EMAIL_SENT`, `GMPA_EVENT_HISTORY` / `PAM_EVENT_HISTORY`, `UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW`, `GMPA_METRIC`, `NEXUS_USER_*` |

## 3. Field names that differ

Appian field (as an upper-case column name) → existing column. Fields with the same name in both are not listed.

### `UPV2_GRANT`

| Appian field | Existing column |
|---|---|
| `GRANT_FAIN` | `GRANT_NUMBER_FAIN` |
| `GRANT_DOC_NUMBER` | `PMS_DOCUMENT_NUM` |
| `GRANT_STATUS_PMS` | `PMS_GRANT_STATUS` |
| `GRANT_STATUS_PMS_ORIGINAL` | `PMS_GRANT_STATUS` |
| `GRANT_STATUS_UPSTREAM` | `GRANT_STATUS` |
| `ACF_PROGRAM_DELIMITED` | `ACF_PROGRAM_NAME_DELIMITED` |
| `GRANT_PROGRAM_DELIMITED` | `GRANT_PROGRAM_NAME_DELIMITED` |
| `OGM_PORTFOLIO_DELIMITED` | `OGM_PORTFOLIO_NAME_DELIMITED` |
| `ACF_PROGRAM_DELIMITED_COUNT` | `ACF_PROGRAM_NAME_COUNT` |
| `GRANT_PROGRAM_DELIMITED_COUNT` | `GRANT_PROGRAM_NAME_COUNT` |
| `OGM_PORTFOLIO_DELIMITED_COUNT` | `OGM_PORTFOLIO_NAME_COUNT` |
| `UEI_DELIMITED_COUNT` | `UEI_COUNT` |
| `BUDGET_PERIOD_START_DATE` | `BUDGET_START_DATE` |
| `BUDGET_PERIOD_END_DATE` | `BUDGET_END_DATE` |
| `FUNDING_OPPORTUNITY_NUMBER` | `FUNDING_OPPORTUNITY_NUMBER (added)` |
| `OBLIGATED_AMOUNT_LEFTOVER` | `OBLIGATION_AMOUNT_LEFTOVER` |
| `OBLIGATED_PERCENT_DRAWDOWN` | `OBLIGATION_PERCENT_DRAWDOWN` |

### `UPV2_RECIPIENT_DETAIL`

| Appian field | Existing column |
|---|---|
| `RECIPIENT_DUNS` | `RECIPIENT_LEGACY_DUNS` |
| `BUSINESS_TYPES_DESCRIPTION_TRANSLATED` | `CALC_BUSINESS_TYPES_TRANSLATED` |
| `USA_SPENDING_ID` | `USASPENDING_ID` |

### `UPV2_PMS_GRANT_SUMMARY`

| Appian field | Existing column |
|---|---|
| `GRANT_DOC_NUMBER` | `PMS_DOCUMENT_NUM` |
| `GRANT_FAIN` | `GRANT_NUMBER_FAIN` |
| `GRANT_DELIMITED_COUNT` | `GRANT_DELIMITED_COUNT (added on UPV2_PMS_GRANT_SUMMARY)` |
| `GRANT_STATUS_READABLE` | `CALC_PMS_STATUS_READABLE` |
| `BUDGET_START_DATE_MIN` | `MIN_BUDGET_START_DATE` |
| `BUDGET_END_DATE_MAX` | `MAX_BUDGET_END_DATE` |
| `TOTAL_REMAINING` | `CALC_TOTAL_REMAINING` |
| `PAYEE_ACCOUNT_NUM` | `PAYEE_ACCOUNT_NUMBER` |
| `RECIPIENT_UEI` | `UEI` |
| `RECIPIENT_EIN` | `EIN` |

### `UPV2_PMS_GRANT_FCO_LINE`

| Appian field | Existing column |
|---|---|
| `GRANT_DOC_NUMBER` | `PMS_DOCUMENT_NUM` |
| `GRANT_FAIN` | `GRANT_NUMBER_FAIN` |
| `GRANT_DELIMITED_COUNT` | `GRANT_DELIMITED_COUNT (added on UPV2_PMS_GRANT_SUMMARY)` |
| `GRANT_STATUS_READABLE` | `CALC_PMS_STATUS_READABLE` |
| `EXPIRED_FUNDS_FLAG` | `EXPIRED_FUNDS` |
| `SUB_ACCOUNT_NUMBER` | `SUBACCOUNT_NUMBER` |
| `AWARD_AWARDING_SUB_AGENCY_PK` | `AWARDING_SUBAGENCY_PK` |

### `UPV2_PMS_AGENCY_STATUS_FFR`

| Appian field | Existing column |
|---|---|
| `NUM_DAYS_OUT_OF_COMPLIANCE` | `OUT_OF_COMPLIANCE_DAYS` |
| `GRANT_DOC_NUMBER` | `PMS_DOCUMENT_NUM` |
| `GRANT_FAIN` | `GRANT_NUMBER_FAIN` |
| `GRANT_DELIMITED_COUNT` | `GRANT_DELIMITED_COUNT (added on UPV2_PMS_GRANT_SUMMARY)` |
| `GRANTEE_STATE` | `STATE` |
| `FUNDING_START_DATE` | `FUNDING_BEGIN_DATE` |

### `UPV2_APPLICATION`

| Appian field | Existing column |
|---|---|
| `APPLICATION_PK` | `APPLICATION_ID` |
| `RECOMMENDED_FUNDING_AMOUNT` | `APPLICATION_RECOMMENDED_FUNDING` |
| `RECIPIENT_ORGANIZATION_ID` | `ORG_ID` |
| `DUNS` | `RECIPIENT_DUNS` |
| `EIN` | `RECIPIENT_EIN` |
| `UEI` | `RECIPIENT_UEI` |
| `RECEIVED_DATE` | `APPLICATION_RECEIVED_DATE` |
| `E_SUBMISSION_FLAG` | `ELECTRONIC_SUBMISSION_FLAG` |

### `UPV2_RECIPIENT_REGISTRATION`

| Appian field | Existing column |
|---|---|
| `PURPOSE_OF_REGISTRATION_CODE` | `PURPOSE_REGISRATION_CODE` |
| `PURPOSE_OF_REGISTRATION_DESCRIPTION` | `PURPOSE_REGISRATION_DESCRIPTION` |

### `UPV2_ADMIN_GRANT_PROGRAM`

| Appian field | Existing column |
|---|---|
| `LINKED_ACF_PROGRAM` | `ACF_PROGRAM_NAME` |
| `LINKED_OGM_PORTFOLIO` | `OGM_PORTFOLIO_NAME` |
| `LINKED_CFDA_NUMBER_DELIMITED` | (UPV2_ADMIN_GRANT_PROGRAM_CFDA / UPV2_ADMIN_ACF_PROGRAM_OFFICE_CFDA link rows) |
| `LINKED_CFDA_NUMBER_COUNT` | `NUM_CFDA_NUMBERS` |

### `UPV2_RECIPIENT_ORGANIZATION`

| Appian field | Existing column |
|---|---|
| `ORGANIZATION_HAS_ACF_GRANTS` | `ACF_GRANTS_FLAG` |
| `ORGANIZATION_NAME_DELIMITED` | `ALL_ORGANIZATION_NAMES_DELIMITED` |
| `PARENT_ORGANIZATION_PK_DELIMITED` | `PARENT_ORGANIZATION_RECORD_ID_DELIMITED` |
| `ORGANIZATION_NAME_COUNT` | `ALL_ORGANIZATION_NAMES_COUNT` |
| `PARENT_ORGANIZATION_PK_COUNT` | `PARENT_ORGANIZATION_RECORD_ID_COUNT` |

### `UPV2_ADMIN_OGM_PORTFOLIO`

| Appian field | Existing column |
|---|---|
| `OGM_PORTFOLIO_PK` | `PORTFOLIO_PK` |
| `OGM_PORTFOLIO_NAME` | `PORTFOLIO_NAME` |
| `OGM_PORTFOLIO_ACRONYM` | `PORTFOLIO_ACRONYM` |
| `OGM_PORTFOLIO_FULL_NAME` | `PORTFOLIO_FULL_NAME` |
| `LINKED_ACF_PROGRAM_OFFICE_COUNT` | `NUM_PROGRAM_OFFICES` |
| `LINKED_CFDA_NUMBER_COUNT` | `NUM_CFDA_NUMBERS` |

### `UPV2_ADMIN_ACF_PROGRAM_OFFICE`

| Appian field | Existing column |
|---|---|
| `ACF_PROGRAM_OFFICE_PK` | `PROGRAM_OFFICE_PK` |
| `ACF_PROGRAM_NAME` | `PROGRAM_NAME` |
| `ACF_PROGRAM_ACRONYM` | `PROGRAM_ACRONYM` |
| `ACF_PROGRAM_FULL_NAME` | `PROGRAM_FULL_NAME` |
| `LINKED_CFDA_NUMBER_DELIMITED` | (UPV2_ADMIN_GRANT_PROGRAM_CFDA / UPV2_ADMIN_ACF_PROGRAM_OFFICE_CFDA link rows) |
| `LINKED_OGM_PORTFOLIO_DELIMITED` | (UPV2_ADMIN_ACF_PROGRAM_OFFICE_PORTFOLIO link rows) |
| `LINKED_CFDA_NUMBER_COUNT` | `NUM_CFDA_NUMBERS` |
| `LINKED_OGM_PORTFOLIO_COUNT` | `NUM_OGM_PORTFOLIOS` |

### `UPV2_ADMIN_CFDA`

| Appian field | Existing column |
|---|---|
| `CDFA_NUMBER_PK` | `ASSISTANCE_LISTING_PK` |
| `CDFA_NAME` | `ASSISTANCE_LISTING_NAME` |
| `CDFA_PUBLISHED_DATE` | `ASSISTANCE_LISTING_PUBLISHED_DATE` |
| `USA_SPENDING_URL` | `USASPENDING_URL` |

## 4. Calculated values (compute; do not store)

| Value | Rule | Used on |
|---|---|---|
| Days since project start, days until project end, days since budget start, days until budget end | BR-GEN-10 (Appian keeps some as `CALC_NUM_DAYS_*` columns) | Reports, alerts |
| In first / last budget period | BR-GEN-10 | New Recipient, NCC alerts |
| Budget quarter, starting quarter | BR-GEN-10 | Filters |
| New grant / New Recipient | BR-ALR-60 | Recipient, grant, reports |
| Active / closed grant counts | BR-GEN-11 (`CALC_COUNT_GRANTS_*`) | Recipients |
| Assignment active and status (Active / Upcoming / Expired) | BR-ASG-01, 02 | Contacts tab, Contact Detail |
| Role sort order | BR-GEN-07 | All role lists |
| Readable PMS status, remaining amount, current document number | BR-GEN-01, 03, 04 (`CALC_*` columns) | Everywhere |
| Days Since Received (applications) | BR-ALR "Days Since Received" | PAA/NCC grids |
| Days from UEI expiration | BR-ALR-50–53 (`CALC_NUM_DAYS_UNTIL_EXPIRATION`) | Recipients, UEI report |
| Payment request alert tags | BR-MPA-70 | Queue, Home, grant |
