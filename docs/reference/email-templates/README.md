# Email templates

User-sent templates are copied verbatim from `GMPA_EMAIL_TEMPLATE` (seed). System notifications (N-xx) are rebuilt as HTML from the exact text in requirements doc 08 section 4; the Appian process-model HTML is not in the inventory. Placeholders use `###Name###`; mailbox addresses use `<NAME_ADDRESS>` / `<NAME_MAILBOX>` (values in `../lov/app-settings.csv`). No real person's address appears in any template.

System emails: From `<NO_REPLY_ADDRESS>` (display "No Reply"), HTML. User-sent templates end with "If you have any questions, please contact your Grants Management Team. Thank you," plus the sender's signature.

| File | Template | Subject | Placeholders |
|---|---|---|---|
| [uei-expiring-in-30-days.html](uei-expiring-in-30-days.html) | User-sent: UEI Expiring in 30 Days (id 1, inactive) | UEI Expiring in 30 Days | — |
| [custom-email.html](custom-email.html) | User-sent: Custom Email (id 9, active) | (blank, user fills in) | — |
| [uei-expiring-in-n-of-days.html](uei-expiring-in-n-of-days.html) | User-sent: UEI Expiring in # of Days (id 2, inactive) | ###RecipientName### ###UEINumber### Expiring in ###NumOfDays### | `RecipientName`, `UEINumber`, `NumOfDays`, `ExpirationDate` |
| [uei-30-day-reminder.html](uei-30-day-reminder.html) | User-sent: UEI 30 Day Reminder (id 3, active) | ACF Grant for UEI ###UEINumber### Expiration Date is Approaching | `UEINumber`, `RecipientName`, `ExpirationDate` |
| [uei-60-day-reminder.html](uei-60-day-reminder.html) | User-sent: UEI 60 Day Reminder (id 4, active) | ACF Grant for UEI ###UEINumber### Expiration Date is Approaching | `UEINumber`, `RecipientName`, `ExpirationDate` |
| [uei-expired-reminder.html](uei-expired-reminder.html) | User-sent: UEI Expired Reminder (id 5, active) | ACF Grant for UEI ###UEINumber### Expired | `UEINumber`, `RecipientName`, `ExpirationDate` |
| [sf-425-submission-overdue.html](sf-425-submission-overdue.html) | User-sent: SF-425 Submission Overdue (id 6, active) | ACF Grant ###FAIN### SF-425 Report Submission is Overdue | `FAIN`, `FFRItems` |
| [no-drawdown.html](no-drawdown.html) | User-sent: No Drawdown (id 7, active) | ACF Grant ###FAIN### No Drawdown of Funds | `FAIN`, `DocumentNumber`, `ObligationPeriod` |
| [full-drawdown.html](full-drawdown.html) | User-sent: Full Drawdown (id 8, active) | ACF Grant ###FAIN### Full Drawdown of Funds | `FAIN`, `DocumentNumber`, `ObligationPeriod` |
| [n-01-payment-request-assigned.html](n-01-payment-request-assigned.html) | System N-01: Payment Request Assigned | You Have a Payment Request Assignment for Document Number ###DocumentNumber### | `DocumentNumber`, `PaymentRequestId`, `ReceivedDate`, `DueDate`, `GrantNumber`, `RecipientName`, `RequestedAmount`, `ApproveLink`, `RejectLink`, `CancelLink`, `RequestLink`, `OriginalFrom`, `OriginalSent`, `OriginalTo`, `OriginalCc`, `OriginalSubject`, `OriginalBody` |
| [n-02-decision-reply-pre-filled.html](n-02-decision-reply-pre-filled.html) | System N-02: Decision Reply (pre-filled) | ###Decision### Payment Request ###PaymentRequestId### | `Decision`, `PaymentRequestId`, `DecisionKey`, `MPA_DECISION_ADDRESS` |
| [n-03-needs-routing.html](n-03-needs-routing.html) | System N-03: Needs Routing | [Action Required] Unable to Process Payment Request ###PaymentRequestId### | `PaymentRequestId`, `PAM_SUPPORT_MAILBOX`, `OriginalFrom`, `OriginalSent`, `OriginalTo`, `OriginalCc`, `OriginalSubject`, `OriginalBody` |
| [n-04-decision-to-pms-approved-or-rejected.html](n-04-decision-to-pms-approved-or-rejected.html) | System N-04: Decision to PMS (Approved or Rejected) | RE: ###OriginalSubject### | `OriginalSubject`, `PaymentRequestId`, `Decision`, `DocumentNumber`, `DecisionUser`, `DecisionDate`, `OriginalFrom`, `OriginalSent`, `OriginalTo`, `OriginalCc`, `OriginalBody` |
| [n-04b-return-of-funds-to-pms.html](n-04b-return-of-funds-to-pms.html) | System N-04b: Return of Funds to PMS | RE: ###OriginalSubject### | `OriginalSubject`, `PaymentRequestId`, `ReturnOfFundsText`, `DocumentNumber`, `DecisionUser`, `DecisionDate`, `OriginalFrom`, `OriginalSent`, `OriginalTo`, `OriginalCc`, `OriginalBody` |
| [n-05-decision-already-submitted.html](n-05-decision-already-submitted.html) | System N-05: Decision Already Submitted | A Decision Has Already Been Submitted | `PaymentRequestId`, `PAM_SUPPORT_MAILBOX` |
| [n-06-pending-action-daily.html](n-06-pending-action-daily.html) | System N-06: Pending Action (daily) | Notification - Payment Request(s) Pending Action | `DueDay`, `RequestLink`, `PaymentRequestId`, `RequestStatus`, `RequiredAction`, `DueTime` |
| [n-07-overdue-daily.html](n-07-overdue-daily.html) | System N-07: Overdue (daily) | Notification - Payment Request(s) Overdue | `PaymentRequestId`, `RequestStatus`, `RequiredAction`, `DocumentNumber` |
| [n-08-account-deactivation-warning.html](n-08-account-deactivation-warning.html) | System N-08: Account Deactivation Warning | Post-Award Manager (PAM) Account Deactivation in 15 Days | `UserFullName` |
| [n-09-account-deactivated.html](n-09-account-deactivated.html) | System N-09: Account Deactivated | Post-Award Manager (PAM) Account Deactivated | — |
| [n-10-scheduled-job-failure.html](n-10-scheduled-job-failure.html) | System N-10: Scheduled Job Failure | ###ProcessName### failed | `ProcessName`, `FailureTime`, `ErrorMessage` |

Not found: a **UEI 120 Day Reminder** template (doc 08 lists 120/60/30, seed has only 30 and 60); full bodies of N-08, N-09, N-10.
