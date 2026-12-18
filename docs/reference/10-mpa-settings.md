# 10 — Pick Lists, Reference Values and Settings

Reference tables with values are in `3_Database/Seed_Data_Workbook.xlsx` and `pam_mysql_seed_data.sql`. This file lists every pick list the screens use and every setting (switch, address, threshold) that replaces an Appian constant.

## 1. Pick lists

| List | Values | Source |
|---|---|---|
| Request Reason | Closed Grant Refund, Expired Payment, Journal Voucher, Reasonableness Check, Restricted Grant, Return of Funds, Other | `PAM_ARRAY_REQUEST_REASONS` |
| Return of Funds — Response to Request | "ACF will not reopen the document number. Please process funds as miscellaneous receipts." / "ACF will work to reopen the document number so the funds can be credited to the appropriate grant." | `PAM_TEXT_MPA_ROF_DETAIL_*` |
| Payment request status (stored) | Open, Needs Routing, Approved, Rejected, Cancelled, Return of Funds | `PAM_TEXT_MPA_STATUS_*` |
| Payment request status (shown) | In Progress, Needs Routing, Overdue, Due Soon, Approved, Rejected, Cancelled, Return of Funds | — |
| Payment request queue tabs | Active, Needs Routing, Overdue, Due Soon (Due in 1 Day), Archive | — |
| Decision (Archive filter) | Approved, Rejected, Cancelled, Return of Funds | — |
| Decision source | In App, Email | `PAM_TEXT_IN_APP`, `PAM_TEXT_EMAIL` |
| Routing option | Document Number; Sub Account and Payee Account Numbers | — |
| PMS status | Open (O), Pending (P), Reopened (R), Closed (C), Unknown | BR-GEN-01 |
| Grant Status filter default | Open, Pending, Reopened, Unknown | GRT |
| GMM/MGM | GMM, MGM | grant program GrantSolutions module |
| Grantor roles | GMS, GMO, PO, PAO (stored as "GMS Assignment", "GMO Assignment", "PO Assignment", "PAO Assignment") | CRMDB assignment ROLE |
| Recipient roles | AO ("Grant ADO"), PI/PD ("Grant PI/PD"), Other; new Recipient Portal roles (four RXP roles, GC-3040) **[Confirm]** names | — |
| Assignment action (Edit Assignment) | Change, Keep, Remove | — |
| Assignment status | Active, Upcoming, Expired | BR-ASG-02 |
| Contact type | Grantor, Recipient | `GMPA_TEXT_CONTACT_TYPE_*` |
| Contact source | GMM User Primary Assignment, MGM Eligible Organizations, PAM, PMS, RXP, ManualEntryByDownstreamUser_PAM, ManualEntryByDownstreamUser_RXP, GrantSolutions, OLDC | data |
| Phone type | Work, Mobile, Home, Fax, Other | GMPA_REF_DATA PHONE_TYPE |
| Email type | Work, Personal, Other | GMPA_REF_DATA EMAIL_TYPE |
| User role | Portfolio Director, Grants Management Officer, Grants Management Specialist, Grant Staff | GMPA_REF_DATA USER_ROLE |
| Application type | POST AWARD AMENDMENT, NON-COMPETING CONTINUATION | `GMPA_ARRAY_APPTYPE_FILTERS` |
| PAA substatus (in progress) | SUBMITTED (POST AWARD), RECEIVED (POST AWARD PAPER SUBMISSION), WORK IN PROGRESS (POST AWARD), REVIEW IN PROGRESS (POST AWARD), (AMENDMENT) APPROVED (PROCESSING) | constants |
| NCC substatus (in progress) | SUBMITTED, WORK IN PROGRESS, REVIEW IN PROGRESS | constants |
| Other application substatus | AWARDED, COMPLETE, COMPLETE (POST AWARD), DISAPPROVED (POST AWARD), NOT FUNDED, RECEIVED (PAPER SUBMISSION) | constants |
| SF-425 report status | (from PMS), plus HQ APPROVED, HQ REJECTED used by rules; status chart buckets Reports Created / Certified / Pending | — |
| SF-425 frequency | Annual, Semi-Annual, Quarterly, Final **[Confirm]** from data | PMS |
| Business type | Alaska Native and Native Hawaiian, County/City/Township Government, For-Profit Org, Indian/Native American, Nonprofit, Other, State Government (translated) | UPV2 calc |
| UEI expiration buckets | Expiring 120 Days, Expiring 60 Days, Expiring 30 Days, Expired | BR-ALR-50–53 |
| Obligation period buckets | In first 120 days; In between first and last 120 days; In last 120 days; Outside of obligation period end date | BR-GEN-09 |
| Alert names | 28 types + New Recipient, UEI Registration Missing, 4 PmtReq tags | BR-ALR-00 |
| Event types | 35 grant/recipient event types (GMPA_EVENT_TYPE); payment request events in PAM_WF_PAYMENT_REQUEST_EVENT_TYPE (approved = 7, rejected = 8; **[Confirm]** full list) | seed |
| Automation type | NONE, RPA, AI, INTEGRATION, OTHER | GMPA_EVENT_AUTOMATION_TYPE |
| Metric categories | 40 METRIC labels (document-number, grant and recipient level) + 14 GMPA_METRIC_TYPE rows | seed |
| Email templates | IDs 1–9 (BR-EML-02) | GMPA_EMAIL_TEMPLATE |
| States, regions, CFDA, grant programs, program offices, portfolios | full lists | seed workbook |
| User account status | Active, Deactivated | — |
| Login status | Succeeded, Failed | NEXUS_USER_LOGIN |
| License groups | from NEXUS_USER_LICENSE.LICENSE_GROUP | data |

## 2. Settings (replace Appian constants)

Store in `PAM_APP_SETTING`. Values marked **Prod** are today's Production values; non-production must differ where noted.

| Setting key | Meaning | Value today | Appian constant |
|---|---|---|---|
| pam.mpa.processing | Process incoming MPA emails | on | `PAM_BOOL_IS_MPA_PROCESSING` |
| pam.mpa.acceptingEmails | Accept intake emails | on | `PAM_BOOL_IS_MPA_ACCEPTING_EMAILS` |
| pam.mpa.testMode | Send all MPA emails to test list only | **on in Dev/Test, off in Prod** | `PAM_BOOL_IS_MPA_TEST_MODE_EMAILING` |
| pam.mpa.testRecipients | Test list | team addresses | `PAM_TEXT_MPA_TEST_EMAILS`, group `PAM_GRP_TESTING_MPA_TO_EMAIL` |
| pam.mpa.intakeAddress | MPA intake mailbox (one per environment) | `<MPA_INTAKE_ADDRESS>` | process model email address |
| pam.mpa.decisionAddress | Mailbox for email decisions | `<MPA_DECISION_ADDRESS>` | `PAM_TEXT_PAYMENT_APPROVAL_EMAIL_DECISION_ADDRESS` |
| pam.mpa.deadLetterMailbox | Needs-routing mailbox | `<DEAD_LETTER_MAILBOX>` (OGM financial review mailbox) | `PAM_TEXT_DEAD_LETTER_QUEUE_EMAIL` |
| pam.mpa.allowedSenderDomains | Domains accepted for intake and decisions | agency domain, contractor domain | `PAM_TEXT_ARRAY_VALID_EMAIL_DOMAINS` |
| pam.mpa.inbox.allowedDomain | Domain required for Payment Review Inbox emails | acf.hhs.gov | `PAM_TEXT_EMAIL_PATTERN` |
| pam.mpa.dueHourET | Due time hour | 20 (8 PM ET) | cast rule |
| pam.mpa.businessDaysToDue | Business days to due | 3 (4 if after due hour) | cast rule |
| pam.mpa.excludeHolidays | Exclude federal holidays from business days | off **[Confirm]** | — |
| pam.mpa.reminderTime | Daily notification time | 08:00 ET | `PAM_TIME_MPA_REMINDER_EMAIL_KICKOFF` |
| pam.mpa.reminderWindowHours | Reminder window | 24 (older constant says 4) **[Confirm]** | `PAM_INT_INTERVAL_MPA_REMINDER_WINDOW_HOURS` |
| pam.mpa.queueRefreshSeconds | Queue auto-refresh | 30 | — |
| pam.email.testMode | User-sent email goes to admins only | on in Dev/Test | `PAM_BOOL_SEND_EMAIL_TEST_MODE` |
| pam.email.bcc | BCC on user-sent and account emails | `<PAM_SUPPORT_MAILBOX>` | `GMPA_TEXT_BCC_ACF_SHARED_EMAIL` |
| pam.email.noReply | System sender | `<NO_REPLY_ADDRESS>`, display "No Reply" | `PAM_TEXT_EMAIL_NO_REPLY` |
| pam.support.mailbox | Support address in emails and help | `<PAM_SUPPORT_MAILBOX>`, display "PAM Support Team" | `GMPA_TEXT_EMAIL_POST_AWARD_MANAGER` |
| pam.email.batchSize / waitMinutes / subjectCharCutoff | Throttling for bulk sends | 4 / 2 / 30 | `PAM_INT_EMAIL_*` |
| pam.feature.contactEdit | Show Add/Edit Recipient Contact | **off in Prod** | record action visibility (GC-3218) |
| pam.feature.assignmentEdit | Show Edit Grantor Assignment | **off in Prod** | record action visibility (GC-3218) |
| pam.feature.upstreamWriteback | Send contact/assignment changes to Upstream | off | writeback process models |
| pam.writeback.retryLimit | Retries on writeback failure | 3 | `GMPA_INT_INTEGRATION_RETRY_LIMIT` |
| pam.feature.inactivityEmails | Account inactivity emails | **off in Prod** | `GMPA_BOOL_RUN_USER_INACTIVITY_EMAIL` |
| pam.accounts.warningDays / disableDays | Inactivity thresholds | 30 / 45 | `GMPA_INT_DISABLED_*` |
| pam.metrics.capture | Run metric capture | on | `GMPA_BOOL_RUN_METRICS_CAPTURE` |
| pam.metrics.trendDays / trendDays.uei | Trend comparison | 30 / 80 | — |
| pam.reports.trendMonths | Trend chart months | 3 (reports), 6 (Management) | `PAM_RULE_getStartDateForReportsData` |
| pam.grid.maxLoadMore | Load More cap | 500 | — |
| pam.export.maxRows | Export cap | 10,000 **[Confirm]** | — |
| pam.history.excludedGrantEvents | Event IDs hidden on grant History | 1, 2, 3, 13 | `GMPA_ARRAY_EXCLUDED_EVENT_HISTORY_GRANTS` |
| pam.history.excludedRecipientEvents | Event IDs hidden on recipient History | 1, 2, 3, 6, 7, 9 | `GMPA_ARRAY_EXCLUDED_EVENT_HISTORY_RECIPIENTS` |
| pam.sync.batchSize | Upstream page size | 750 (large) / 250 (small) / 1000 API max | `GMPA_INT_INTEGRATION_*`, `UPV2_INT_PAGESIZE_1000_MAX` |
| pam.sync.retryLimit / waitMinutes | Upstream retries | 3 / 1 | constants |
| pam.quickLinks | Quick Links | GrantSolutions, PMS, Grants.gov, SAM.gov, USASpending.gov (public URLs) | `PAM_SCT_Quick_Links` |
| pam.job.[name].enabled | On/off per scheduled job | on | `GMPA_BOOL_RUN_*` |

## 3. Colors (UI tokens)

| Token | Hex |
|---|---|
| Alert background blue / green / grey / red / yellow | #EAF6F8 / #ECF3EC / #E9E9E9 / #FFF5F5 / #FFFBF4 |
| Alert icon blue / green / grey / red / yellow | #336A90 / #005C0F / #555555 / #DE0037 / #FFA800 |
| Tag background blue / grey / red / yellow | #E7F6F8 / #E9E9E9 / #F4E3DB / #FAF3D1 |
| Tag text blue / grey / red / yellow | #2E6276 / #434343 / #B50909 / #7A591A |
| Assignment status active / upcoming / expired | #82C272 / #005FAA / #9D9D9D |
| Status tracker green / blue / grey | #009819 / #1D659C / #DADADA |
| Chart lines | #00BDE3, #2E6276, #9D9D9D, #99DEEA, #B50909, #FFBE2E |
| Chart series palette | #507847, #82C272, #00A88F, #0087AC, #005FAA |
| Divider / alternate row / warning | #C4C4C4 / #FAFAFA / #FFF1D2 |
