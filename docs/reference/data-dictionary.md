# PAM Data Dictionary (MySQL)

> **v2 note:** The screens read the tables below. Field names Appian uses that differ from these columns are mapped in `Column_Mapping_and_Additions.md`. Two columns and six tables are added by `pam_mysql_schema_addendum.sql` (load it after the base schema, before the seed data). Active alerts for the POC are stored in `GMPA_ALERT`.


Schema file: `pam_mysql_schema.sql` (MySQL 8, 192 tables, 2 views, 15 stored procedures). Seed data: `pam_mysql_seed_data.sql`.

Tables are grouped by the part of PAM that uses them. "PK" is the primary key. Columns starting with `CALC_` are values PAM works out (for example days until a date, or an alert flag) and stores for fast reporting; the rebuild can calculate them instead.

**Table name prefixes:** `UPV2_` = current data model (Upstream V2). `UPV2_SBR_..._Z` = PAM's own alert tags and history attached to an Upstream record. `PAM_` = data PAM creates (payment requests, emails, history). `GMPA_` = older data model; only the reference tables and alerts listed here are still used. `NEXUS_` = user activity and license metrics.

## Tables in scope

### Grants (from Upstream, nightly)

**`UPV2_GRANT`**

`GRANT_PK` varchar(64) (required), `GRANT_NUMBER_FAIN` varchar(32) (required), `PMS_DOCUMENT_NUM` varchar(32), `PMS_GRANT_STATUS` varchar(32), `DATA_SOURCE` varchar(32), `GRANT_PROGRAM_CATEGORY` varchar(32), `GRANT_STATUS` varchar(80), `GRANT_START_DATE` date, `GRANT_END_DATE` date, `BUDGET_START_DATE` date, `BUDGET_END_DATE` date, `LIQUIDATION_START_DATE` date, `LIQUIDATION_END_DATE` date, `TOTAL_OBLIGATED_AMOUNT` decimal(18,2), `TOTAL_OUTLAYED_AMOUNT` decimal(18,2), `TOTAL_NON_FEDERAL_FUNDING_AMOUNT` decimal(18,2), `TOTAL_FACE_VALUE_OF_LOAN` decimal(18,2), `TOTAL_LOAN_SUBSIDY_COST` decimal(18,2), `OBLIGATION_AMOUNT_LEFTOVER` decimal(18,2), `OBLIGATION_PERCENT_DRAWDOWN` decimal(5,2), `DRAWDOWN_AMOUNT_LEFTOVER` decimal(18,2), `DRAWDOWN_PERCENT_EXPENDED` decimal(5,2), `EXPENDED_AMOUNT` decimal(18,2), `GRANT_PROGRAM_NAME_COUNT` int(2), `ACF_PROGRAM_NAME_COUNT` int(2), `OGM_PORTFOLIO_NAME_COUNT` int(2), `UEI_COUNT` int(2), `GRANT_PROGRAM_NAME_1` varchar(100), `ACF_PROGRAM_NAME_1` varchar(100), `OGM_PORTFOLIO_NAME_1` varchar(100), `UEI_1` varchar(32), `GRANT_PROGRAM_NAME_DELIMITED` varchar(1000), `ACF_PROGRAM_NAME_DELIMITED` varchar(1000), `OGM_PORTFOLIO_NAME_DELIMITED` varchar(1000), `UEI_DELIMITED` varchar(1000), `GRANT_SERVICE_OFFICE_ID` varchar(80), `PROGRAM_SERVICE_OFFICE_ID` varchar(80), `AWARDING_AGENCY_NAME` varchar(100), `AWARDING_SUBAGENCY_NAME` varchar(200), `ANNOUNCEMENT_ID` int(11), `USASPENDING_URL` varchar(255), `CALC_NUM_DAYS_UNTIL_BUDGET_END_DATE` int(11), `CALC_NUM_DAYS_SINCE_GRANT_START_DATE` int(11), `CALC_NUM_DAYS_UNTIL_GRANT_END_DATE` int(11), `CALC_ALERT_ASSIGNMENTS` varchar(255), `CALC_ALERT_AVAILABLE_CARRYOVER` varchar(255), `CALC_ALERT_AVAILABLE_CLOSEOUT` varchar(255), `CALC_ALERT_UEI_EXPIRATION` varchar(255), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_GRANT_UEI`**

`ID` varchar(100) (required), `GRANT_PK` varchar(64) (required), `GRANT_NUMBER_FAIN` varchar(32) (required), `UEI` varchar(32) (required)

**`UPV2_GRANT_GRANT_PROGRAM`**

`ID` varchar(255) (required), `GRANT_PK` varchar(64) (required), `GRANT_NUMBER_FAIN` varchar(32) (required), `GRANT_PROGRAM` varchar(200) (required)

**`UPV2_GRANT_ACF_PROGRAM_OFFICE`**

`ID` varchar(255) (required), `GRANT_PK` varchar(64) (required), `GRANT_NUMBER_FAIN` varchar(32) (required), `ACF_PROGRAM_OFFICE` varchar(200) (required)

**`UPV2_GRANT_OGM_PORTFOLIO`**

`ID` varchar(100) (required), `GRANT_PK` varchar(64) (required), `GRANT_NUMBER_FAIN` varchar(32) (required), `OGM_PORTFOLIO` varchar(200) (required)

**`UPV2_SBR_GRANT_Z`**

`GRANT_PK` varchar(100) (required), `GRANT_DOCNUMBER` varchar(32), `GRANT_STATUS_PMS` varchar(32), `ALERT_TAG_ASSIGNMENT` varchar(255), `ALERT_TAG_CARRYOVER` varchar(255), `ALERT_TAG_CLOSEOUT` varchar(255), `CREATED_ON` datetime (required), `MODIFIED_ON` datetime

### PMS financials and SF-425s (from Upstream, nightly)

**`UPV2_PMS_GRANT_SUMMARY`**

`GRANT_DOCNUMBER` varchar(32) (required), `GRANT_NUMBER_FAIN` varchar(32) (required), `GRANT_PK` varchar(100) (required), `GRANT_STATUS` varchar(32), `MIN_BUDGET_START_DATE` date, `MAX_BUDGET_END_DATE` date, `TOTAL_AUTHORIZED` decimal(18,2), `TOTAL_CHARGED` decimal(18,2), `TOTAL_DISBURSED` decimal(18,2), `TOTAL_EXPIRED` decimal(18,2), `PAYEE_ACCOUNT_NUMBER` varchar(20), `UEI` varchar(32), `EIN` varchar(32), `AWARDING_SUBAGENCY_PK` varchar(20), `CANS_COUNT` int(2), `SUBACCOUNT_NUMBERS_COUNT` int(2), `CANS_1` varchar(20), `SUBACCOUNT_NUMBERS_1` varchar(20), `CANS_DELIMITED` varchar(1000), `SUBACCOUNT_NUMBERS_DELIMITED` varchar(1000), `CALC_PMS_STATUS_READABLE` varchar(32), `CALC_IS_CURRENT_DOC_NUM` tinyint(1), `CALC_TOTAL_REMAINING` decimal(18,2), `CALC_ALERT_DRAWDOWN` varchar(80), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_PMS_GRANT_SUMMARY_CAN`**

`ID` varchar(100) (required), `GRANT_DOCNUMBER` varchar(32) (required), `GRANT_NUMBER_FAIN` varchar(32) (required), `GRANT_PK` varchar(100) (required), `CAN` varchar(20)

**`UPV2_PMS_GRANT_SUMMARY_SUBACCOUNT`**

`ID` varchar(100) (required), `GRANT_DOCNUMBER` varchar(32) (required), `GRANT_NUMBER_FAIN` varchar(32) (required), `GRANT_PK` varchar(100) (required), `SUBACCOUNT_NUMBER` varchar(20)

**`UPV2_PMS_GRANT_FCO_LINE`**

`FCO_LINE_PK` varchar(100) (required), `GRANT_DOCNUMBER` varchar(32) (required), `GRANT_NUMBER_FAIN` varchar(32) (required), `GRANT_PK` varchar(100) (required), `GRANT_STATUS` varchar(32), `FISCAL_YEAR` int(4) (required), `BUDGET_START_DATE` date, `BUDGET_END_DATE` date, `PERCENT_DRAWN` decimal(7,2), `PERCENT_REMAINING` decimal(7,2), `AUTHORIZED_AMOUNT` decimal(18,2), `CHARGED_AMOUNT` decimal(18,2), `DISBURSED_AMOUNT` decimal(18,2), `EXPIRED_AMOUNT` decimal(18,2), `REMAINING_AMOUNT` decimal(18,2), `EXPIRED_FUNDS` tinyint(1), `EXPIRATION_DATE` date, `CAN` varchar(20), `LINKED_CAN` varchar(20), `PAYEE_ACCOUNT_NUMBER` varchar(20), `SUBACCOUNT_NUMBER` varchar(20), `OBJECT_CLASS_CODE` varchar(10), `F_USER_GROUP` varchar(10), `EIN` varchar(20), `EIN_PREFIX` varchar(4), `EIN_SUFFIX` varchar(4), `EIN_CATEGORY` varchar(32), `IRS_EIN` varchar(20), `AWARDING_SUBAGENCY_PK` varchar(255), `CREATED_BY` varchar(100) (required), `CALC_PMS_STATUS_READABLE` varchar(32), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_PMS_AGENCY_STATUS_FFR`**

`FFR_PK` varchar(255) (required), `REPORTING_PERIOD` date, `REPORT_END_DATE` date, `REPORT_DUE_DATE` date, `REPORT_FREQUENCY` varchar(40), `REPORT_SUBMIT_DATE` date, `AGENCY_REVIEW_DATE` date, `REPORT_STATUS` varchar(40), `COMPLIANCE_STATUS` varchar(40), `OUT_OF_COMPLIANCE_DAYS` int(5), `AGENCY_APPROVER_NAME` varchar(100), `GRANT_DOCNUMBER` varchar(32) (required), `GRANT_NUMBER_FAIN` varchar(32) (required), `GRANT_PK` varchar(100) (required), `AWARD_START_DATE` date, `AWARD_END_DATE` date, `AWARDING_AGENCY` varchar(100), `AWARDING_SUBAGENCY` varchar(200), `FUNDING_BEGIN_DATE` date, `FUNDING_END_DATE` date, `PAYEE_ACCOUNT` varchar(10), `GRANTEE_ORG_NAME` varchar(255), `STATE` varchar(2), `CALC_ALERT_SF425` varchar(80), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_SBR_PMS_GRANTSUMMARY_Z`**

`GRANT_DOCNUMBER` varchar(255) (required), `IS_CURRENT_DOCNUMBER` tinyint(1), `TOTAL_AUTHORIZED` decimal(18,2), `TOTAL_CHARGED` decimal(18,2), `TOTAL_DISBURSED` decimal(18,2), `TOTAL_EXPIRED` decimal(18,2), `TOTAL_REMAINING` decimal(18,2), `ALERT_TAG` varchar(255), `CREATED_ON` datetime (required), `MODIFIED_ON` datetime

**`UPV2_SBR_PMS_AGENCYSTATUSFFR_Z`**

`FFR_PK` varchar(255) (required), `REPORT_STATUS` varchar(40), `REPORT_SUBMIT_DATE` date, `AGENCY_REVIEW_DATE` date, `ALERT_TAG` varchar(255), `CREATED_ON` datetime (required), `MODIFIED_ON` datetime

### Applications: amendments (PAA) and continuations (NCC)

**`UPV2_APPLICATION`**

`APPLICATION_ID` varchar(32) (required), `APPLICATION_NUMBER` varchar(32), `APPLICATION_TYPE` varchar(80), `POST_AWARD_ACTION` varchar(100), `AMENDMENT_TYPE` varchar(4), `ACCEPTANCE_STATUS` varchar(32), `GRANT_PK` varchar(100), `GRANT_FAIN` varchar(32), `APPLICATION_DECISION` varchar(32), `APPLICATION_RECEIVED_DATE` datetime, `APPLICATION_STATUS` varchar(20), `APPLICATION_SUBSTATUS` varchar(50), `APPLICATION_SCORE` int(2), `APPLICATION_RECOMMENDATION` varchar(100), `APPLICATION_RECOMMENDED_FUNDING` decimal(18,2), `REQUESTED_FEDERAL_AMOUNT` decimal(18,2), `RECOMMENDED_FEDERAL_AMOUNT` decimal(18,2), `RECOMMENDED_NON_FEDERAL_AMOUNT` decimal(18,2), `FEDERAL_APPROVED_AMOUNT` decimal(18,2), `GRANTEE_ID` int(11), `ORG_ID` int(11), `RECIPIENT_DUNS` varchar(32), `RECIPIENT_EIN` varchar(32), `RECIPIENT_UEI` varchar(32), `PROJECT_ID` int(11), `ANNOUNCEMENT_ID` int(11), `COMPETITION_ANNOUNCEMENT_ID` int(11), `FUNDING_OPPORTUNITY_NUMBER` varchar(32), `ARM_TYPE` varchar(32), `CFDA_NUMBER` varchar(8), `POST_MARK_DATE` datetime, `RECEIPT_DATE` datetime, `PI_SIGNED_DATE` datetime, `CLOSEOUT_DATE` datetime, `INTAKE_REVIEW` tinyint(1), `BUSINESS_REVIEW` tinyint(1), `ELECTRONIC_SUBMISSION_FLAG` tinyint(1), `TAGGS_ACTIVITY_TYPE` varchar(32), `TYPE_OF_SUBMISSION` varchar(32), `YEAR_OF_SUPPORT` int(2), `CALC_NUM_DAYS_FROM_RECEIVED_DATE` int(11), `CALC_NUM_DAYS_FROM_BUDGET_END_DATE` int(11), `CALC_IS_BEFORE_FINAL_BUDGET_PERIOD` tinyint(4), `CALC_ALERT_APPLICATION` varchar(80), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_APPLICATION_AWARD_WORKFLOW_HISTORY`**

`PK` varchar(100) (required), `APPLICATION_ID` varchar(32), `NOA_ID` varchar(32), `ACTION_CATEGORY` varchar(100), `ACTIONED_BY` varchar(100), `ACTIONED_ON` datetime, `TRANSITION_FLAG` varchar(100), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_APPLICATION_FUNDING_MEMO_REVIEW`**

`PK` varchar(100) (required), `APPLICATION_ID` varchar(32), `REVIEW_CATEGORY` varchar(100), `REVIEWED_BY` varchar(100), `REVIEWED_ON` datetime, `TRANSITION_FLAG` varchar(100), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_SBR_APPLICATION_Z`**

`APPLICATION_PK` varchar(32) (required), `APPLICATION_STATUS` varchar(20), `ALERT_TAG` varchar(255), `CREATED_ON` datetime (required), `MODIFIED_ON` datetime

### Recipients

**`UPV2_RECIPIENT_ORGANIZATION`**

`ORGANIZATION_PK` varchar(100) (required), `ORGANIZATION_NAME` varchar(255), `ACF_GRANTS_FLAG` tinyint(1), `ALL_ORGANIZATION_NAMES_COUNT` int(2), `DUNS_NUMBER_COUNT` int(2), `EIN_COUNT` int(2), `GS_ORGANIZATION_ID_COUNT` int(2), `LINKED_ORGANIZATION_KEY_COUNT` int(2), `LINKED_ORGANIZATION_PK_COUNT` int(2), `ORGANIZATION_KEY_COUNT` int(2), `ORGANIZATION_RECORD_ID_COUNT` int(2), `PARENT_ORGANIZATION_RECORD_ID_COUNT` int(2), `UEI_COUNT` int(2), `SOURCE_COUNT` int(2), `ALL_ORGANIZATION_NAMES_DELIMITED` varchar(1000), `DUNS_NUMBER_DELIMITED` varchar(1000), `EIN_DELIMITED` varchar(1000), `GS_ORGANIZATION_ID_DELIMITED` varchar(1000), `LINKED_ORGANIZATION_KEY_DELIMITED` varchar(1000), `LINKED_ORGANIZATION_PK_DELIMITED` varchar(1000), `ORGANIZATION_KEY_DELIMITED` varchar(1000), `ORGANIZATION_RECORD_ID_DELIMITED` varchar(1000), `PARENT_ORGANIZATION_RECORD_ID_DELIMITED` varchar(1000), `UEI_DELIMITED` varchar(1000), `SOURCE_DELIMITED` varchar(1000), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_RECIPIENT_ORGANIZATION_UEI`**

`ID` varchar(255) (required), `ORGANIZATION_PK` varchar(100) (required), `UEI` varchar(20) (required)

**`UPV2_RECIPIENT_REGISTRATION`**

`UEI` varchar(20) (required), `LEGAL_BUSINESS_NAME` varchar(255), `DBA_NAME` varchar(255), `CAGE_CODE` varchar(5), `EVS_SOURCE` varchar(10), `EXCLUSION_STATUS_FLAG` varchar(1), `PUBLIC_DISPLAY_FLAG` varchar(1), `PURPOSE_REGISRATION_CODE` varchar(4), `PURPOSE_REGISRATION_DESCRIPTION` varchar(80), `REGISTRATION_STATUS` varchar(20), `REGISTRATION_DATE` datetime, `REGISTRATION_EXPIRATION_DATE` datetime, `REGISTRATION_PREVIOUS_EXPIRATION_DATE` datetime, `REGISTRATION_LAST_UPDATE_DATE` datetime, `CALC_NUM_DAYS_UNTIL_EXPIRATION` int(4), `CALC_ALERT_UEI_EXPIRATION` varchar(80), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_RECIPIENT_DETAIL`**

`UEI` varchar(20) (required), `RECIPIENT_NAME` varchar(255), `RECIPIENT_STATE_CODE` varchar(2), `RECIPIENT_LEVEL` varchar(4), `RECIPIENT_EIN` varchar(20), `RECIPIENT_LEGACY_DUNS` varchar(20), `RECIPIENT_PHONE` varchar(20), `RECIPIENT_EMAIL` varchar(100), `USASPENDING_ID` varchar(100), `BUSINESS_TYPES_DESCRIPTION` varchar(1000), `CALC_BUSINESS_TYPES_TRANSLATED` varchar(255), `CALC_COUNT_GRANTS_ACTIVE` int(11), `CALC_COUNT_GRANTS_CLOSED` int(11), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_SBR_RECIPIENT_REGISTRATION_Z`**

`UEI` varchar(255) (required), `REGISTRATION_STATUS` varchar(20), `REGISTRATION_EXPIRATION_DATE` datetime, `ALERT_TAG` varchar(255), `CREATED_ON` datetime (required), `MODIFIED_ON` datetime

**`UPV2_DO_NOT_PAY`**

`TIN_ID` varchar(64) (required), `TIN_ID_TYPE` varchar(32), `UEI` varchar(32), `SOURCE_SYSTEM_TYPE_CODE_DESC` varchar(40), `ENTITY_TYPE` varchar(40), `ORGANIZATION_NAME` varchar(255), `ORGANIZATION_KEY_COUNT` int(2), `ORGANIZATION_KEY_1` varchar(100), `ORGANIZATION_KEY_DELIMITED` varchar(1000), `FIRST_NAME` varchar(50), `MIDDLE_NAME` varchar(50), `SURNAME` varchar(50), `FULL_NAME` varchar(255), `NAME_PREFIX` varchar(20), `NAME_SUFFIX` varchar(20), `DEATH_DATE` date, `DEATH_DATE_TEXT` varchar(255), `EFFECTIVE_DATE` date, `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

### Contacts and assignments

**`UPV2_SBR_GRANTCONTACT`**

`CONTACT_PK` varchar(255) (required), `FULL_NAME` varchar(255), `TITLE` varchar(255), `DEPARTMENT` varchar(255), `ROLE` varchar(255), `EMAIL_ADDRESS` varchar(255), `PHONE_NUMBER` varchar(40), `CONTACT_TYPE` varchar(20), `SOURCE` varchar(100), `IS_MANUALLY_DEFINED` tinyint(1) (required), `IS_ACTIVE` tinyint(1) (required), `LAST_ACTIVE_DATE` date, `LAST_UPDATED` datetime, `ORGANIZATION_PK_COUNT` int(2), `ORGANIZATION_UEI_COUNT` int(2), `OTHER_NAMES_COUNT` int(2), `ORGANIZATION_PK_DELIMITED` varchar(4000), `ORGANIZATION_UEI_DELIMITED` varchar(4000), `OTHER_NAMES_DELIMITED` varchar(4000), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `CONTACT_COMMENT` varchar(500), `RXP_ACCESS` tinyint(1)

**`UPV2_SBR_GRANTCONTACT_UEI`**

`ID` varchar(255) (required), `CONTACT_PK` varchar(255) (required), `UEI` varchar(255) (required)

**`UPV2_SBR_GRANTCONTACT_OTHER_NAME`**

`ID` varchar(255) (required), `CONTACT_PK` varchar(255) (required), `OTHER_NAME` varchar(255) (required)

**`UPV2_SBR_GRANTASSIGNMENT`**

`ID` varchar(500) (required), `ASSIGNMENT_PK` varchar(255) (required), `GRANT_PK` varchar(100) (required), `CONTACT_PK` varchar(255) (required), `ROLE` varchar(100), `ASSIGNMENT_START_DATE` date, `ASSIGNMENT_END_DATE` date, `SOURCE` varchar(100), `IS_MANUALLY_DEFINED` tinyint(1) (required), `IS_ACTIVE` tinyint(1) (required), `LAST_UPDATED` datetime, `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required)

**`UPV2_SBR_GRANTASSIGNMENT_ROLE`**

`ID` varchar(500) (required), `ASSIGNMENT_PK` varchar(255), `GRANT_PK` varchar(100) (required), `CONTACT_PK` varchar(255) (required), `ROLE` varchar(255) (required), `SOURCE` varchar(100), `IS_MANUALLY_DEFINED` tinyint(1) (required), `ASSIGNMENT_START_DATE` date, `ASSIGNMENT_END_DATE` date, `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required)

**`UPV2_SBR_GRANTASSIGNMENT_WRITEBACK`**

`ID` varchar(500) (required), `UPSTREAM_ASSIGNMENT_PK` varchar(255) (required), `GRANT_PK` varchar(100) (required), `CONTACT_PK` varchar(255) (required), `CONTACT_NAME` varchar(255) (required), `CONTACT_TYPE` varchar(255) (required), `ROLE` varchar(100), `SOURCE` varchar(100), `ENVIRONMENT` varchar(100), `REQUESTED_BY` varchar(255), `SUBMITTED_BY_USER` varchar(255), `ASSIGNMENT_START_DATE` date, `ASSIGNMENT_END_DATE` date, `IS_MANUALLY_DEFINED` tinyint(1) (required), `IS_ACTIVE_UPSTREAM` tinyint(1) (required), `LAST_UPDATED` datetime, `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required)

**`UPV2_ADMIN_WRITEBACK_ERROR_LOG`**

`ERROR_LOG_PK` varchar(255) (required), `REQUEST_PAYLOAD` varchar(500), `COLLISION_LOCATION` varchar(255), `ACTION_API_NAME` varchar(255), `ATTEMPTED_PRIMARY_KEY` varchar(255), `RECORD_KEY` varchar(255), `FAILURE_REASONS` varchar(255), `FAILURE_CATEGORY` varchar(255), `SUBMISSION_ID` varchar(255), `TIMESTAMP` datetime

### Reference and setup data

**`UPV2_ADMIN_GRANT_PROGRAM`**

`GRANT_PROGRAM_PK` varchar(200) (required), `GRANT_PROGRAM_NAME` varchar(200) (required), `GRANT_PROGRAM_ACRONYM` varchar(10) (required), `GRANT_PROGRAM_FULL_NAME` varchar(255) (required), `GRANT_PROGRAM_TYPE` varchar(40), `GRANT_PROGRAM_SUBTYPE` varchar(40), `GRANT_SOLUTIONS_MODULE` varchar(10), `ACF_PROGRAM_NAME` varchar(200), `OGM_PORTFOLIO_NAME` varchar(200), `NUM_CFDA_NUMBERS` int(5), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_ADMIN_ACF_PROGRAM_OFFICE`**

`PROGRAM_OFFICE_PK` varchar(200) (required), `PROGRAM_NAME` varchar(200) (required), `PROGRAM_ACRONYM` varchar(10) (required), `PROGRAM_FULL_NAME` varchar(255) (required), `NUM_OGM_PORTFOLIOS` int(5), `NUM_CFDA_NUMBERS` int(5), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_ADMIN_OGM_PORTFOLIO`**

`PORTFOLIO_PK` varchar(200) (required), `PORTFOLIO_NAME` varchar(200) (required), `PORTFOLIO_ACRONYM` varchar(10) (required), `PORTFOLIO_FULL_NAME` varchar(255) (required), `NUM_PROGRAM_OFFICES` int(5), `NUM_CFDA_NUMBERS` int(5), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_ADMIN_CFDA`**

`ASSISTANCE_LISTING_PK` varchar(10) (required), `ASSISTANCE_LISTING_NAME` varchar(255), `ASSISTANCE_LISTING_PUBLISHED_DATE` date, `AGENCY` varchar(100), `SUBAGENCY` varchar(100), `GRANTS_URL` varchar(255), `SAM_URL` varchar(255), `USASPENDING_URL` varchar(255), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_ADMIN_GRANT_PROGRAM_CFDA`**

`ID` varchar(255) (required), `GRANT_PROGRAM_PK` varchar(200) (required), `CFDA_PK` varchar(10) (required)

**`UPV2_ADMIN_ACF_PROGRAM_OFFICE_CFDA`**

`ID` varchar(255) (required), `PROGRAM_OFFICE_PK` varchar(200) (required), `CFDA_PK` varchar(10) (required)

**`UPV2_ADMIN_ACF_PROGRAM_OFFICE_PORTFOLIO`**

`ID` varchar(255) (required), `PROGRAM_OFFICE_PK` varchar(200) (required), `PORTFOLIO_PK` varchar(200) (required)

**`UPV2_ADMIN_REF_REGION`**

`REGION_NUMBER` int(4) (required), `REGION_NAME` varchar(50) (required), `REGION_DESC` varchar(50), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_ADMIN_REF_STATE`**

`STATE_POSTAL_CODE` varchar(4) (required), `STATE_NAME` varchar(50) (required), `STATE_TYPE` varchar(50) (required), `FIPS_CODE` varchar(4), `REGION_NUMBER` int(4) (required), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_ADMIN_REF_LOOKUP`**

`LOOKUP_ID` int(11) (required), `LOOKUP_TYPE` varchar(100) (required), `LOOKUP_LABEL` varchar(100) (required), `LOOKUP_DESC` varchar(100) (required), `LOOKUP_SORT_ORDER` int(4) (required), `PARENT_LOOKUP_ID` int(11), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`GMPA_ALERT_TYPE`**

`ALERT_TYPE_ID` int(11) (required), `TYPE` varchar(255) (required), `SUB_TYPE` varchar(255) (required), `ICON` varchar(100) (required), `ICON_COLOR` varchar(7) (required), `TAG_TEXT_COLOR` varchar(7) (required), `TAG_COLOR` varchar(7) (required), `CARD_COLOR` varchar(7) (required), `ORDINAL` int(11) (required), `CREATED_BY` varchar(255) (required), `CREATED_ON` datetime (required), `MODIFIED_ON` datetime (required), `MODIFIED_BY` varchar(255) (required), `IS_ACTIVE` tinyint(1) (required)

**`GMPA_EMAIL_TEMPLATE`**

`TEMPLATE_ID` int(11) (required), `TEMPLATE_TYPE_ID` int(11), `TEMPLATE_NAME` varchar(255) (required), `EMAIL_SUBJECT` varchar(255), `EMAIL_BODY` varchar(4000), `EMAIL_FOOTER` varchar(255), `EMAIL_HEADER` varchar(255), `OWNER` varchar(255), `CREATED_BY` varchar(255) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(255) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`GMPA_TEMPLATE_TYPE`**

`TEMPLATE_TYPE_ID` int(11) (required), `TEMPLATE_TYPE` varchar(255) (required), `CREATED_BY` varchar(255) (required), `CREATED_DATETIME` datetime (required), `MODIFIED_BY` varchar(255) (required), `MODIFIED_DATETIME` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`GMPA_EVENT_TYPE`**

`ID` int(11) (required), `EVENT_NAME` varchar(255)

**`GMPA_EVENT_AUTOMATION_TYPE`**

`AUTOMATION_TYPE_ID` int(11) (required), `AUTOMATION_NAME` varchar(255) (required), `IS_ACTIVE` tinyint(1) (required)

**`GMPA_REF_DATA`**

`ID` int(11) (required), `LABEL` varchar(255) (required), `TYPE` varchar(255) (required), `PARENT_ID` int(11), `SORT_ORDER` int(11), `CREATED_BY` varchar(255) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(255) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`GMPA_METRIC_TYPE`**

`METRIC_TYPE_ID` int(11) (required), `METRIC_NAME` varchar(255) (required), `RECORD_OBJECT` varchar(255), `CREATED_BY` varchar(255) (required), `CREATED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`GMPA_GRANT_PROGRAM_TYPE`**

`GRANT_PROGRAM_TYPE_ID` int(11) (required), `GRANT_PROGRAM_TYPE` varchar(100) (required), `GRANT_PROGRAM_SUB_TYPE` varchar(100) (required), `CREATED_BY` varchar(255) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(255) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

### Manage Payment Approvals (MPA)

**`PAM_WF_PAYMENT_REQUEST`**

`ID` int(11) (required), `REQUEST_ID` varchar(20), `REQUEST_STATUS` varchar(32), `REQUEST_REASON` varchar(500), `REQUEST_REASON_DETAIL` varchar(32), `REQUEST_AMOUNT` decimal(18,2), `REQUEST_RECEIVED_TS` datetime, `REQUEST_DUE_TS` datetime, `GRANT_PK` varchar(100), `GRANT_FAIN` varchar(32), `GRANT_DOCNUMBER` varchar(32), `GRANT_SUBACCOUNTNUMBER` varchar(32), `GRANT_PAYEEACCOUNTNUMBER` varchar(7), `RECIPIENT_UEI` varchar(20), `ASSIGNED_EMAILS` varchar(1000), `EMAIL_ID_RECEIVED` int(11), `EMAIL_ID_DECISION` int(11), `DECISION_KEY` varchar(80), `DECISION_SOURCE` varchar(80), `DECISION_EMAIL` varchar(255), `DECISION_DETAIL` varchar(255), `DECISION_TS` datetime, `RECORDED_AUTHORIZATION_AMOUNT` decimal(18,2), `RECORDED_CHARGED_AMOUNT` decimal(18,2), `RECORDED_DISBURSED_AMOUNT` decimal(18,2), `RECORDED_EXPIRED_AMOUNT` decimal(18,2)

**`PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY`**

`ID` int(11) (required), `RECORD_ID` int(11), `EVENT_TYPE_ID` int(11), `USER` varchar(255), `AUTOMATION_TYPE_ID` int(11), `COMMENT` varchar(4000), `TIMESTAMP` datetime(6)

**`PAM_WF_PAYMENT_REQUEST_EVENT_TYPE`**

`ID` int(11) (required), `EVENT_NAME` varchar(255)

**`PAM_WF_PAYMENT_REQUEST_REPLY_THREAD`**

`ID` int(11) (required), `EVENT_ID` int(11), `USER` varchar(255), `REPLY` varchar(4000), `TIMESTAMP` datetime(6)

**`PAM_WF_PAYMENT_REQUEST_SUBSCRIBER`**

`ID` int(11) (required), `RECORD_ID` int(11), `USER` varchar(255)

**`UPV2_ADMIN_GRANT_PROGRAM_PAYMENT_REVIEW`**

`ID` varchar(500) (required), `GRANT_PROGRAM_PK` varchar(200) (required), `PAYMENT_REVIEW_INBOX_ADDRESS` varchar(255) (required), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`GMPA_GRANT_PROGRAM_PAYMENT_REVIEW`**

`ID` varchar(500) (required), `GRANT_PROGRAM_PK` varchar(200) (required), `PAYMENT_REVIEW_INBOX_ADDRESS` varchar(255) (required), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

### Alerts, emails and history

**`GMPA_ALERT`**

`ALERT_ID` int(11) (required), `ALERT_TYPE_ID` int(11) (required), `GRANT_PK` varchar(50), `RECIPIENT_UEI` varchar(15), `OTHER_KEY` varchar(255), `OTHER_RECORD_TYPE` varchar(255), `CREATED_BY` varchar(255) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(255) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_LOG_AUDIT`**

`ID` varchar(500) (required), `DESC_TYPE_L1` varchar(255) (required), `DESC_TYPE_L2` varchar(255), `DESC_TYPE_L3` varchar(255), `GRANT_PK` varchar(64), `UEI` varchar(32), `OTHER_PK` varchar(255), `OTHER_RECORD_TYPE` varchar(255), `OLD_VALUE` varchar(100), `NEW_VALUE` varchar(100), `COMMENT` varchar(255), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`PAM_EMAIL_SENT`**

`ROW_ID` int(11) (required), `SOURCE_NAME` varchar(255) (required), `GRANT_PK` varchar(100), `RECIPIENT_UEI` varchar(20), `EMAIL_FROM` varchar(255) (required), `EMAIL_TO` varchar(1000) (required), `EMAIL_CC` varchar(1000), `EMAIL_BCC` varchar(1000), `EMAIL_SUBJECT` varchar(1000), `EMAIL_BODY` varchar(5000), `EMAIL_TYPE_L1` varchar(40), `EMAIL_TYPE_L2` varchar(40), `EMAIL_TYPE_L3` varchar(40), `SENT_BY` varchar(255) (required), `SENT_ON` datetime (required)

**`PAM_EMAIL_RECEIVED`**

`ROW_ID` int(11) (required), `SOURCE_NAME` varchar(255) (required), `EMAIL_FROM` varchar(255) (required), `EMAIL_FROM_ARRAY` varchar(255) (required), `EMAIL_TO` varchar(1000) (required), `EMAIL_CC` varchar(1000), `EMAIL_SUBJECT` varchar(1000), `EMAIL_BODY` text, `EMAIL_BODY_HTML` text, `ATTACHMENT_ID_DELIMITED` varchar(500), `CREATED_ON` datetime (required)

**`PAM_EVENT_HISTORY`**

`ID` int(11) (required), `FAIN` varchar(50), `UEI` varchar(50), `RECORD_ID` varchar(255), `RECORD_OBJECT` varchar(255), `EVENT_TYPE_ID` int(11), `USER` varchar(255), `OLD_VALUE` varchar(500), `NEW_VALUE` varchar(500), `AUTOMATION_TYPE_ID` int(11), `COMMENT` varchar(4000), `TIMESTAMP` datetime(6)

**`UPV2_EVENT`**

`ID` varchar(255) (required), `EVENT_TYPE_L1` varchar(255) (required), `EVENT_TYPE_L2` varchar(255), `EVENT_TYPE_L3` varchar(255), `GRANT_PK` varchar(64), `UEI` varchar(20), `OTHER_PK` varchar(255), `OTHER_RECORD_TYPE` varchar(255), `OLD_VALUE` varchar(255), `NEW_VALUE` varchar(255), `COMMENT` varchar(500), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

**`UPV2_SBR_GRANT_Z_EVENT_HISTORY`**

`ID` int(11) (required), `RECORD_ID` varchar(255), `EVENT_TYPE_ID` int(11), `USER` varchar(255), `AUTOMATION_TYPE_ID` int(11), `COMMENT` varchar(4000), `TIMESTAMP` datetime(6)

**`UPV2_SBR_GRANT_Z_EVENT_TYPE`**

`ID` int(11) (required), `EVENT_NAME` varchar(255)

### User metrics and accounts

**`NEXUS_USER_LOGIN`**

`ROW_ID` int(11) (required), `LOGIN_TS` datetime (required), `USER_NAME` varchar(255) (required), `STATUS` varchar(32), `SOURCE_IP` varchar(32), `LOCATION` varchar(32), `BROWSER_INFO` varchar(255), `USER_UUID` varchar(64), `SESSION_UUID` varchar(64), `LAST_ACTIVITY_TS` datetime, `SESSION_DELETION_TS` datetime, `USER_ACTIVITY_DURATION` int(11), `SESSION_DURATION` int(11), `LOGOUT_REASON` varchar(255), `CREATED_ON` datetime (required)

**`NEXUS_USER_ACTIVITY`**

`ROW_ID` int(11) (required), `ACTIVITY_TS` datetime (required), `USER_UUID` varchar(64) (required), `USER_NAME` varchar(255) (required), `USER_ACTION` varchar(255) (required), `RECORD_TYPE_NAME` varchar(255) (required), `RECORD_TYPE_URL_STUB` varchar(255), `RECORD_IDENTIFIER` varchar(500), `VIEW` varchar(255), `FILTER` varchar(500), `ENVIRONMENT` varchar(255), `SITE_URL_STUB` varchar(255), `CREATED_ON` datetime (required)

**`NEXUS_USER_LICENSE`**

`ROW_ID` int(11) (required), `EMAIL` varchar(255) (required), `USER_NAME` varchar(255) (required), `FIRST_NAME` varchar(80) (required), `LAST_NAME` varchar(80) (required), `NICK_NAME` varchar(80), `COMMENT` varchar(255), `LICENSE_GROUP` varchar(80) (required), `LICENSE_IS_ACTIVE` tinyint(1) (required), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required)

**`NEXUS_USER_MANAGEMENT`**

`ROW_ID` int(11) (required), `ACTION_TS` datetime (required), `ACTION` varchar(255) (required), `USER_UUID` varchar(64) (required), `USER_NAME` varchar(255) (required), `OLD_VALUE` varchar(255), `NEW_VALUE` varchar(255), `MODIFIED_BY_UUID` varchar(64) (required), `MODIFIED_BY_USERNAME` varchar(255) (required), `CREATED_ON` datetime (required)

**`GMPA_METRIC`**

`METRIC_ID` int(11) (required), `METRIC_TYPE_ID` int(11) (required), `SUBTYPE_ID` int(11), `METRIC_VALUE` int(11) (required), `METRIC_DATE` date, `CREATED_ON` datetime (required), `CREATED_BY` varchar(255) (required)

**`UM_USER`**

`EMAIL_ADDRESS` varchar(100) (required), `FIRST_NAME` varchar(80) (required), `LAST_NAME` varchar(80) (required), `TITLE` varchar(80), `DEPARTMENT` varchar(80), `USER_TYPE` varchar(40) (required), `USER_OGM_PORTFOLIO` varchar(100), `USER_PROGRAM_OFFICE` varchar(100), `NOTE` varchar(1000), `IS_LICENSE_COUNTED` tinyint(1) (required), `COUNT_DEACTIVATED` int(11) (required), `COUNT_REACTIVATED` int(11) (required), `REQUESTED_BY` varchar(100) (required), `REQUESTED_ON` datetime (required), `CREATED_BY` varchar(100) (required), `CREATED_ON` datetime (required), `MODIFIED_BY` varchar(100) (required), `MODIFIED_ON` datetime (required), `IS_ACTIVE` tinyint(1) (required)

### Data sync logs

**`UPV2_LOG_DATASYNC`**

`ROW_ID` int(11) (required), `IS_SUCCESS` tinyint(1) (required), `PM_NAME` varchar(255) (required), `PM_NAME_INSTANCE` varchar(500), `OUTER_BATCH_SIZE` int(10), `OUTER_LOOP_COUNT` int(10), `OUTER_TOTAL_RECORD_COUNT` int(10), `INNER_BATCH_SIZE` int(10), `INNER_LOOP_COUNT` int(10), `API_RESPONSE_ARRAY_VALUES` varchar(2000), `API_RESPONSE_ARRAY_COUNT` int(10), `API_RESPONSE_ARRAY_MIN` int(10), `API_RESPONSE_ARRAY_MAX` int(10), `API_RESPONSE_ARRAY_AVG` int(10), `API_RESPONSE_ARRAY_SUM` int(10), `COMPARE_ARRAY_VALUES` varchar(4000), `COMPARE_ARRAY_COUNT` int(10), `COMPARE_ARRAY_ARRAY_MIN` int(10), `COMPARE_ARRAY_ARRAY_MAX` int(10), `COMPARE_ARRAY_ARRAY_AVG` int(10), `COMPARE_ARRAY_ARRAY_SUM` int(10), `TOTAL_RECORDS_WRITTEN` int(10), `START_TIME` datetime, `END_TIME` datetime, `RUN_TIME` varchar(100)

## Out of scope for this build

**Notes (deferred to the next round):** `GMPA_NOTE`, `GMPA_NOTE_EVENT_HISTORY`, `GMPA_NOTE_EVENT_TYPE`, `GMPA_NOTE_REPLY_THREAD`, `GMPA_NOTE_SUBSCRIBER`, `GMPA_TASK_NOTE`, `PAM_NOTE`, `PAM_TEMP_NOTE`, `PAM_TEMP_NOTE_TYPE`, `PAM_TEMP_REF_NOTE_STATUS`, `PAM_TEMP_REF_NOTE_TYPE`, `UPV2_GRANT_NOTE`

**Older data model, not used by current screens:** `GMPA_AGENCY`, `GMPA_APPLICATION`, `GMPA_APPLICATION_FLAG`, `GMPA_AUDITEE`, `GMPA_AUDIT_LOG_IN`, `GMPA_AUDIT_REPORT`, `GMPA_AUDIT_REPORT_FINDING`, `GMPA_AWARD`, `GMPA_BULK_EMAIL`, `GMPA_BULK_EMAIL_DEI`, `GMPA_CFDA`, `GMPA_CONTACT`, `GMPA_CONTACT_ASSIGNMENT`, `GMPA_CONTACT_ORG`, `GMPA_CONTACT_ORG_UEI`, `GMPA_CONTACT_OTHER_NAME`, `GMPA_CONTACT_STAGING`, `GMPA_COUNTRY`, `GMPA_EMAILS_SENT`, `GMPA_ENTITY_REGISTRATION`, `GMPA_EVENT_HISTORY`, `GMPA_FFR_DATA`, `GMPA_GRANT`, `GMPA_GRANTOR_CONTACT`, `GMPA_GRANTOR_CONTACT_PORTFOLIO`, `GMPA_GRANT_ALERT`, `GMPA_GRANT_PROGRAM`, `GMPA_LINK_RECIPIENT_POC_EMAIL`, `GMPA_LINK_RECIPIENT_POC_PHONE`, `GMPA_LINK_RECIPIENT_POC_UEI`, `GMPA_NOFO`, `GMPA_PAYMENT_REQUEST`, `GMPA_PMS_DATA`, `GMPA_PMS_DATA_SUMMARY`, `GMPA_PORTFOLIO`, `GMPA_PORTFOLIO_PROGRAM_OFFICE`, `GMPA_PROGRAM_OFFICE`, `GMPA_RECEIVED_EMAILS`, `GMPA_RECIPIENT_DETAIL`, `GMPA_RECIPIENT_POC`, `GMPA_REF_STATE`, `GMPA_REPLY_THREAD`, `GMPA_SUBSCRIBER`, `GMPA_SUB_AGENCY`, `GMPA_TASK`, `GMPA_TASK_ACTIVITY`, `GMPA_TEMP_CONTACTS`, `GMPA_TEMP_CONTACTS_RAW`, `GMPA_TEMP_CONTACT_FAIN`, `GMPA_TEMP_GRANTOR_CONTACTS`, `GMPA_TESTING_RELATIONSHIP`, `GMPA_USER_ACTIVITY`, `GMPA_USER_LOG_INS`, `GMPA_VIEW_GRANT_ALERT`, `PAM_BULK_EMAIL_DEI`, `UPV2_CONTACT`, `UPV2_CONTACT_ASSIGNMENT`, `UPV2_CONTACT_OTHER_NAME`, `UPV2_CONTACT_UEI`, `UPV2_CRMDB_GRANTASSIGNMENT`, `UPV2_CRMDB_GRANTCONTACT`, `UPV2_CRMDB_GRANTCONTACT_OTHER_NAME`, `UPV2_CRMDB_GRANTCONTACT_UEI`, `UPV2_SBR_ADMIN_ACF_PROGRAM_OFFICE_CFDA`, `UPV2_SBR_ADMIN_ACF_PROGRAM_OFFICE_OGMPORTFOLIO`, `UPV2_SBR_ADMIN_GRANT_PROGRAM_CFDA`, `UPV2_SBR_APPLICATION_Z_EVENT_HISTORY`, `UPV2_SBR_APPLICATION_Z_EVENT_TYPE`, `UPV2_SBR_APPLICATION_Z_REPLY_THREAD`, `UPV2_SBR_APPLICATION_Z_SUBSCRIBER`, `UPV2_SBR_GRANT_ACF_PROGRAM_OFFICE`, `UPV2_SBR_GRANT_GRANT_PROGRAM`, `UPV2_SBR_GRANT_OGM_PORTFOLIO`, `UPV2_SBR_GRANT_PROGRAM_Z`, `UPV2_SBR_GRANT_PROGRAM_Z_EVENT_HISTORY`, `UPV2_SBR_GRANT_PROGRAM_Z_EVENT_TYPE`, `UPV2_SBR_GRANT_PROGRAM_Z_REPLY_THREAD`, `UPV2_SBR_GRANT_PROGRAM_Z_SUBSCRIBER`, `UPV2_SBR_GRANT_UEI`, `UPV2_SBR_GRANT_Z_REPLY_THREAD`, `UPV2_SBR_GRANT_Z_SUBSCRIBER`, `UPV2_SBR_PMS_AGENCYSTATUSFFR_Z_EVENT_HISTORY`, `UPV2_SBR_PMS_AGENCYSTATUSFFR_Z_EVENT_TYPE`, `UPV2_SBR_PMS_AGENCYSTATUSFFR_Z_REPLY_THREAD`, `UPV2_SBR_PMS_AGENCYSTATUSFFR_Z_SUBSCRIBER`, `UPV2_SBR_PMS_GRANTSUMMARY_CAN`, `UPV2_SBR_PMS_GRANTSUMMARY_SUBACCOUNT`, `UPV2_SBR_PMS_GRANTSUMMARY_Z_EVENT_HISTORY`, `UPV2_SBR_PMS_GRANTSUMMARY_Z_EVENT_TYPE`, `UPV2_SBR_PMS_GRANTSUMMARY_Z_REPLY_THREAD`, `UPV2_SBR_PMS_GRANTSUMMARY_Z_SUBSCRIBER`, `UPV2_SBR_RECIPIENT_ORGANIZATION_UEI`, `UPV2_SBR_RECIPIENT_REGISTRATION_Z_EVENT_HISTORY`, `UPV2_SBR_RECIPIENT_REGISTRATION_Z_EVENT_TYPE`, `UPV2_SBR_RECIPIENT_REGISTRATION_Z_REPLY_THREAD`, `UPV2_SBR_RECIPIENT_REGISTRATION_Z_SUBSCRIBER`

**Sandbox and test tables (do not build on):** `DS_JOZ_LOG_INS`, `DS_JOZ_TEST`, `DS_JOZ_TEST_EVENT_HISTORY`, `DS_JOZ_TEST_EVENT_TYPE`, `DS_JOZ_TEST_REPLY_THREAD`, `DS_JOZ_TEST_SUBSCRIBER`, `DS_RPA_EMPLOYEE_DATA`, `DS_SAMPLE_ORDER`, `DS_SAMPLE_ORDER_EVENT_HISTORY`, `DS_SAMPLE_ORDER_EVENT_TYPE`, `DS_SAMPLE_ORDER_REPLY_THREAD`, `DS_SAMPLE_ORDER_SUBSCRIBER`, `NUMBERS`, `PAG_GRANT`, `PAG_USER`, `debug_log`
