# PAM reference material

Copied from the PAM inventory (pam-inventory.zip) for nCode stories. Read the `.md` / `.csv` files; the `.docx` files are the originals. All email addresses in the sources are `@example.gov` placeholders.

| File | What it is | Source |
|---|---|---|
| [data-dictionary.docx](data-dictionary.docx) | PAM data dictionary: every table and column | `DB Schemas/3_Database/Data_Dictionary.docx` |
| [data-dictionary.md](data-dictionary.md) | Text version of the data dictionary | `DB Schemas/3_Database/Data_Dictionary.md` |
| [09-data-mapping.docx](09-data-mapping.docx) | Requirements doc #9: screen-to-data mapping (where each screen value comes from, key joins) | `1_Requirements/09_Screen_to_Data_Mapping.docx` |
| [09-data-mapping.md](09-data-mapping.md) | Text version of doc #9 | `1_Requirements/09_Screen_to_Data_Mapping.md` |
| [10-mpa-settings.docx](10-mpa-settings.docx) | Requirements doc #10: pick lists, MPA/app settings (PAM_APP_SETTING keys replacing Appian constants), UI colour tokens | `1_Requirements/10_Pick_Lists_and_Settings.docx` |
| [10-mpa-settings.md](10-mpa-settings.md) | Text version of doc #10 | `1_Requirements/10_Pick_Lists_and_Settings.md` |
| [email-templates/README.md](email-templates/README.md) | Index of email templates: subject and placeholders per template | `built from the sources below` |
| [email-templates/uei-expiring-in-30-days.html](email-templates/uei-expiring-in-30-days.html) | User-sent: UEI Expiring in 30 Days (id 1, inactive) email template | `Seed_Data_Workbook.xlsx / GMPA_EMAIL_TEMPLATE` |
| [email-templates/custom-email.html](email-templates/custom-email.html) | User-sent: Custom Email (id 9, active) email template | `Seed_Data_Workbook.xlsx / GMPA_EMAIL_TEMPLATE` |
| [email-templates/uei-expiring-in-n-of-days.html](email-templates/uei-expiring-in-n-of-days.html) | User-sent: UEI Expiring in # of Days (id 2, inactive) email template | `Seed_Data_Workbook.xlsx / GMPA_EMAIL_TEMPLATE` |
| [email-templates/uei-30-day-reminder.html](email-templates/uei-30-day-reminder.html) | User-sent: UEI 30 Day Reminder (id 3, active) email template | `Seed_Data_Workbook.xlsx / GMPA_EMAIL_TEMPLATE` |
| [email-templates/uei-60-day-reminder.html](email-templates/uei-60-day-reminder.html) | User-sent: UEI 60 Day Reminder (id 4, active) email template | `Seed_Data_Workbook.xlsx / GMPA_EMAIL_TEMPLATE` |
| [email-templates/uei-expired-reminder.html](email-templates/uei-expired-reminder.html) | User-sent: UEI Expired Reminder (id 5, active) email template | `Seed_Data_Workbook.xlsx / GMPA_EMAIL_TEMPLATE` |
| [email-templates/sf-425-submission-overdue.html](email-templates/sf-425-submission-overdue.html) | User-sent: SF-425 Submission Overdue (id 6, active) email template | `Seed_Data_Workbook.xlsx / GMPA_EMAIL_TEMPLATE` |
| [email-templates/no-drawdown.html](email-templates/no-drawdown.html) | User-sent: No Drawdown (id 7, active) email template | `Seed_Data_Workbook.xlsx / GMPA_EMAIL_TEMPLATE` |
| [email-templates/full-drawdown.html](email-templates/full-drawdown.html) | User-sent: Full Drawdown (id 8, active) email template | `Seed_Data_Workbook.xlsx / GMPA_EMAIL_TEMPLATE` |
| [email-templates/n-01-payment-request-assigned.html](email-templates/n-01-payment-request-assigned.html) | System N-01: Payment Request Assigned email template | `08_Validations_Messages_and_Notifications.md` |
| [email-templates/n-02-decision-reply-pre-filled.html](email-templates/n-02-decision-reply-pre-filled.html) | System N-02: Decision Reply (pre-filled) email template | `08_Validations_Messages_and_Notifications.md` |
| [email-templates/n-03-needs-routing.html](email-templates/n-03-needs-routing.html) | System N-03: Needs Routing email template | `08_Validations_Messages_and_Notifications.md` |
| [email-templates/n-04-decision-to-pms-approved-or-rejected.html](email-templates/n-04-decision-to-pms-approved-or-rejected.html) | System N-04: Decision to PMS (Approved or Rejected) email template | `08_Validations_Messages_and_Notifications.md` |
| [email-templates/n-04b-return-of-funds-to-pms.html](email-templates/n-04b-return-of-funds-to-pms.html) | System N-04b: Return of Funds to PMS email template | `08_Validations_Messages_and_Notifications.md` |
| [email-templates/n-05-decision-already-submitted.html](email-templates/n-05-decision-already-submitted.html) | System N-05: Decision Already Submitted email template | `08_Validations_Messages_and_Notifications.md` |
| [email-templates/n-06-pending-action-daily.html](email-templates/n-06-pending-action-daily.html) | System N-06: Pending Action (daily) email template | `08_Validations_Messages_and_Notifications.md` |
| [email-templates/n-07-overdue-daily.html](email-templates/n-07-overdue-daily.html) | System N-07: Overdue (daily) email template | `08_Validations_Messages_and_Notifications.md` |
| [email-templates/n-08-account-deactivation-warning.html](email-templates/n-08-account-deactivation-warning.html) | System N-08: Account Deactivation Warning email template | `08_Validations_Messages_and_Notifications.md` |
| [email-templates/n-09-account-deactivated.html](email-templates/n-09-account-deactivated.html) | System N-09: Account Deactivated email template | `08_Validations_Messages_and_Notifications.md` |
| [email-templates/n-10-scheduled-job-failure.html](email-templates/n-10-scheduled-job-failure.html) | System N-10: Scheduled Job Failure email template | `08_Validations_Messages_and_Notifications.md` |
| [lov/alert-types.csv](lov/alert-types.csv) | Value list: alert types | `Seed_Data_Workbook.xlsx sheet GMPA_ALERT_TYPE` |
| [lov/app-settings.csv](lov/app-settings.csv) | Value list: app settings | `Seed_Data_Workbook.xlsx sheet PAM_APP_SETTING` |
| [lov/application-types.csv](lov/application-types.csv) | Value list: application types | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/assignment-actions.csv](lov/assignment-actions.csv) | Value list: assignment actions | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/assignment-statuses.csv](lov/assignment-statuses.csv) | Value list: assignment statuses | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/automation-types.csv](lov/automation-types.csv) | Value list: automation types | `Seed_Data_Workbook.xlsx sheet GMPA_EVENT_AUTOMATION_TYPE` |
| [lov/contact-sources.csv](lov/contact-sources.csv) | Value list: contact sources | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/contact-types.csv](lov/contact-types.csv) | Value list: contact types | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/decision-sources.csv](lov/decision-sources.csv) | Value list: decision sources | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/email-template-types.csv](lov/email-template-types.csv) | Value list: email template types | `Seed_Data_Workbook.xlsx sheet GMPA_TEMPLATE_TYPE` |
| [lov/email-type.csv](lov/email-type.csv) | Value list: email type | `Seed_Data_Workbook.xlsx sheet GMPA_REF_DATA (TYPE=EMAIL_TYPE)` |
| [lov/event-types.csv](lov/event-types.csv) | Value list: event types | `Seed_Data_Workbook.xlsx sheet GMPA_EVENT_TYPE` |
| [lov/grant-program-types.csv](lov/grant-program-types.csv) | Value list: grant program types | `Seed_Data_Workbook.xlsx sheet GMPA_GRANT_PROGRAM_TYPE` |
| [lov/grant-programs.csv](lov/grant-programs.csv) | Value list: grant programs | `Seed_Data_Workbook.xlsx sheet UPV2_ADMIN_GRANT_PROGRAM` |
| [lov/grantor-roles.csv](lov/grantor-roles.csv) | Value list: grantor roles | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/gs-modules.csv](lov/gs-modules.csv) | Value list: gs modules | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/metric-labels.csv](lov/metric-labels.csv) | Value list: metric labels | `Seed_Data_Workbook.xlsx sheet GMPA_REF_DATA (TYPE=METRIC)` |
| [lov/metric-types.csv](lov/metric-types.csv) | Value list: metric types | `Seed_Data_Workbook.xlsx sheet GMPA_METRIC_TYPE` |
| [lov/note-event-types.csv](lov/note-event-types.csv) | Value list: note event types | `Seed_Data_Workbook.xlsx sheet GMPA_NOTE_EVENT_TYPE` |
| [lov/obligation-period-buckets.csv](lov/obligation-period-buckets.csv) | Value list: obligation period buckets | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/payment-request-decisions.csv](lov/payment-request-decisions.csv) | Value list: payment request decisions | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/payment-request-display-statuses.csv](lov/payment-request-display-statuses.csv) | Value list: payment request display statuses | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/payment-request-queue-tabs.csv](lov/payment-request-queue-tabs.csv) | Value list: payment request queue tabs | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/payment-request-reasons.csv](lov/payment-request-reasons.csv) | Value list: payment request reasons | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/payment-request-statuses.csv](lov/payment-request-statuses.csv) | Value list: payment request statuses | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/phone-type.csv](lov/phone-type.csv) | Value list: phone type | `Seed_Data_Workbook.xlsx sheet GMPA_REF_DATA (TYPE=PHONE_TYPE)` |
| [lov/pms-statuses.csv](lov/pms-statuses.csv) | Value list: pms statuses | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/portfolios.csv](lov/portfolios.csv) | Value list: portfolios | `Seed_Data_Workbook.xlsx sheet UPV2_ADMIN_OGM_PORTFOLIO` |
| [lov/program-offices.csv](lov/program-offices.csv) | Value list: program offices | `Seed_Data_Workbook.xlsx sheet UPV2_ADMIN_ACF_PROGRAM_OFFICE` |
| [lov/recipient-poc-award-role-type.csv](lov/recipient-poc-award-role-type.csv) | Value list: recipient poc award role type | `Seed_Data_Workbook.xlsx sheet GMPA_REF_DATA (TYPE=RECIPIENT_POC_AWARD_ROLE_TYPE)` |
| [lov/recipient-roles.csv](lov/recipient-roles.csv) | Value list: recipient roles | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/regions.csv](lov/regions.csv) | Value list: regions | `Seed_Data_Workbook.xlsx sheet UPV2_ADMIN_REF_REGION` |
| [lov/return-of-funds-options.csv](lov/return-of-funds-options.csv) | Value list: return of funds options | `10_Pick_Lists_and_Settings.docx (section 1) + POC PmsEmail.java / ReturnOfFundsOption.java (codes)` |
| [lov/routing-options.csv](lov/routing-options.csv) | Value list: routing options | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/sf425-frequencies.csv](lov/sf425-frequencies.csv) | Value list: sf425 frequencies | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/states.csv](lov/states.csv) | Value list: states | `Seed_Data_Workbook.xlsx sheet UPV2_ADMIN_REF_STATE` |
| [lov/task-activity-type.csv](lov/task-activity-type.csv) | Value list: task activity type | `Seed_Data_Workbook.xlsx sheet GMPA_REF_DATA (TYPE=TASK_ACTIVITY_TYPE)` |
| [lov/task-status.csv](lov/task-status.csv) | Value list: task status | `Seed_Data_Workbook.xlsx sheet GMPA_REF_DATA (TYPE=TASK_STATUS)` |
| [lov/task-type.csv](lov/task-type.csv) | Value list: task type | `Seed_Data_Workbook.xlsx sheet GMPA_REF_DATA (TYPE=TASK_TYPE)` |
| [lov/uei-expiration-buckets.csv](lov/uei-expiration-buckets.csv) | Value list: uei expiration buckets | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/user-account-statuses.csv](lov/user-account-statuses.csv) | Value list: user account statuses | `10_Pick_Lists_and_Settings.docx (section 1)` |
| [lov/user-role.csv](lov/user-role.csv) | Value list: user role | `Seed_Data_Workbook.xlsx sheet GMPA_REF_DATA (TYPE=USER_ROLE)` |

Budget periods are not a value list: they are per-grant dates (`UPV2_GRANT.BUDGET_START_DATE/BUDGET_END_DATE`, `UPV2_PMS_GRANT_SUMMARY.MIN_BUDGET_START_DATE/MAX_BUDGET_END_DATE`), see the data dictionary and doc #9.
