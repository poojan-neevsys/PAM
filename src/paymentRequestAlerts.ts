// AB#ST-025 (FR-MPA-15, BR-MPA-70, BR-MPA-04): alert tags of payment requests shown on the queue, the report,
// Home and the related grant. Only undecided requests carry time-based tags.

export const PMT_REQ_TAGS = {
  needsRouting: 'PmtReq Needs Routing',
  overdue: 'PmtReq Overdue',
  dueSoon: 'PmtReq Due Soon',
  pending: 'PmtReq Pending',
} as const;

// AB#ST-029, criterion 1 (BR-MPA-05): the statuses stored on a payment request. Overdue and Due Soon are never stored.
export const STORED_REQUEST_STATUSES: readonly string[] = [
  'Open',
  'Needs Routing',
  'Approved',
  'Rejected',
  'Cancelled',
  'Return of Funds',
];

// Statuses that mean the request has been decided (Approve, Reject, Cancel, Return of Funds; see mpaDecision.ts).
// AB#ST-029, criterion 3 (BR-MPA-05): Decided = Approved, Rejected, Cancelled, Return of Funds.
const DECIDED_STATUSES: readonly string[] = ['Approved', 'Rejected', 'Cancelled', 'Return of Funds'];

// AB#ST-029, criterion 1 (BR-MPA-05): every write of a stored status goes through this check. A value outside
// STORED_REQUEST_STATUSES is refused; the value is not echoed back in the message.
export function assertStoredRequestStatus(status: string): string {
  if (!STORED_REQUEST_STATUSES.includes(status)) throw new Error('Invalid payment request status.');
  return status;
}

// AB#ST-029, criterion 3 (BR-MPA-05): Decided = Approved, Rejected, Cancelled, Return of Funds, or a recorded decision.
// Decided requests are read-only. Status comparison ignores case and surrounding spaces.
export function isDecidedRequest(input: { status: string; decision: string }): boolean {
  if (input.decision.trim() !== '') return true;
  const status = input.status.trim().toLowerCase();
  return DECIDED_STATUSES.some((s) => s.toLowerCase() === status);
}

// AB#ST-025 / G-JOB-15 / G-PRQ-29, BR-MPA-04 "Due Soon" (AC17, AC18, AC19): a request is due soon when it is due after now and
// no later than the due hour (pam.mpa.dueHourET, 8 PM ET by default) on the next business day. The offset is taken from
// today's Eastern weekday, as in Appian (process-due-in-1-day-expression.png): Friday +3, Saturday +2, otherwise +1.
// Business days are Monday to Friday, with no holiday calendar (pam.mpa.excludeHolidays is off, D-003).
// The weekday is read on the Eastern calendar, not the UTC day.
// AB#PAM-14, U-07 G-JOB-15 / G-PRD-36 (AC19): pam.mpa.dueHourET is read from PAM_MPA_DUE_HOUR_ET; a missing or invalid value
// gives 20 (8 PM ET). Kept here, not imported from mpaRouting/dueTime, so this module loads without extension resolution.
const DEFAULT_DUE_HOUR_ET = 20;
function readDueHourEt(env: Record<string, string | undefined> = process.env): number {
  const v = (env.PAM_MPA_DUE_HOUR_ET ?? '').trim();
  return /^\d{1,2}$/.test(v) && Number(v) <= 23 ? Number(v) : DEFAULT_DUE_HOUR_ET;
}

// AB#PAM-14, U-07 G-JOB-15 / AC18: from this Eastern hour (7 PM) on, the window ends at the due hour on the target day
// (Friday after 7 PM ET: Monday 8 PM ET). Before it, the window ends at the same clock time on the target day.
const DUE_SOON_EVENING_HOUR_ET = 19;

// The Due Soon window of now: its end instant, and whether a due time exactly at the end is still Due Soon (the due hour
// case) or is not (the same-clock-time case, which is exclusive as in "before the same clock time").
function dueSoonWindow(now: Date): { end: Date; inclusive: boolean } {
  const parts: Record<string, string> = {};
  for (const p of ET_CLOCK_FORMAT.formatToParts(now)) parts[p.type] = p.value;
  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  // AB#PAM-14, U-07 G-JOB-15 / G-PRQ-29 (AC17): the weekday is the Eastern calendar weekday of now, not the UTC day.
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  const offset = weekday === 5 ? 3 : weekday === 6 ? 2 : 1;
  // Date.UTC carries days past the month end, so the target day is correct across months and years.
  const target = new Date(Date.UTC(year, month - 1, day + offset));
  const dueHour = readDueHourEt();
  const hourNow = Number(parts.hour) % 24;
  const evening = hourNow >= DUE_SOON_EVENING_HOUR_ET;
  const hour = evening ? dueHour : hourNow;
  const minute = evening ? 0 : Number(parts.minute);
  const second = evening ? 0 : Number(parts.second);
  const asUtc = Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), target.getUTCDate(), hour, minute, second);
  // Two passes settle the Eastern offset, including across a DST change.
  const first = asUtc - etOffsetMs(new Date(asUtc));
  return { end: new Date(asUtc - etOffsetMs(new Date(first))), inclusive: evening };
}

export function dueSoonWindowEnd(now: Date): Date {
  return dueSoonWindow(now).end;
}

// AB#ST-025 open decision D-009 (High, payment decision at exact deadline): at due = now, BR-MPA-03 says overdue
// while BR-MPA-70 uses due < now. This is an open question for the business (BA) and is not decided here. The
// exact-deadline case is therefore not encoded: no time-based tag is returned when due = now, and the tags for
// that case must be set only after the question is answered.
export const OPEN_QUESTION_D009 =
  'D-009: payment request due exactly at now. BR-MPA-03 says overdue; BR-MPA-70 uses due < now. Business decision needed.';

// AB#ST-025, criterion 1-5 (BR-MPA-70): tags of one payment request.
// AB#ST-013, criterion 1 (FR-ALR-02): calculated live. The caller passes the status, decision and due time as stored now
// and the current time (`now`); nothing is read from the nightly alert refresh (GMPA_ALERT), which covers grant alerts only.
// - Decided requests (decision recorded, or a decided status) get no tags.
// - Needs Routing is tagged when the status is Needs Routing.
// - One time-based tag, from the literal BR-MPA-70 comparisons: Overdue when due < now; Due Soon when
//   now < due < same time on the next business day; Pending when due > now and not Due Soon.
// - Exact deadline (due = now): open question D-009 (see OPEN_QUESTION_D009); no time-based tag until answered.
// - A missing or unreadable due time gives no time tag.
export function paymentRequestAlertTags(
  input: { status: string; decision: string; dueAt: string },
  now: Date
): string[] {
  const status = input.status.trim();
  if (input.decision.trim() !== '' || DECIDED_STATUSES.includes(status)) return [];
  const tags: string[] = [];
  if (status === 'Needs Routing') tags.push(PMT_REQ_TAGS.needsRouting);
  const dueText = input.dueAt.trim();
  const due = dueText === '' ? Number.NaN : Date.parse(dueText);
  const nowMs = now.getTime();
  if (!Number.isNaN(due)) {
    if (due < nowMs) {
      tags.push(PMT_REQ_TAGS.overdue);
    }
    if (due > nowMs) {
      // AB#PAM-14, U-07 G-JOB-15 (AC18): the window end (due hour on the target day) is itself due soon.
      const window = dueSoonWindow(now);
      const end = window.end.getTime();
      const dueSoon = window.inclusive ? due <= end : due < end;
      tags.push(dueSoon ? PMT_REQ_TAGS.dueSoon : PMT_REQ_TAGS.pending);
    }
  }
  return tags;
}

// AB#ST-029, criterion 4 (BR-MPA-05): the status shown for a request. Open is shown as "In Progress". Overdue and
// Due Soon are calculated from the due time (paymentRequestAlertTags) and are not stored. Overdue takes precedence
// over Due Soon, and Due Soon over Needs Routing (assumption: the story does not give the order). A decided request
// shows its stored status.
export function displayRequestStatus(
  input: { status: string; decision: string; dueAt: string },
  now: Date
): string {
  const status = input.status.trim();
  if (input.decision.trim() !== '' || DECIDED_STATUSES.includes(status)) {
    return status !== '' ? status : input.decision.trim();
  }
  const tags = paymentRequestAlertTags(input, now);
  if (tags.includes(PMT_REQ_TAGS.overdue)) return 'Overdue';
  if (tags.includes(PMT_REQ_TAGS.dueSoon)) return 'Due Soon';
  if (status === 'Needs Routing') return 'Needs Routing';
  if (status === 'Open') return 'In Progress';
  return status;
}

// AB#ST-020 (FR-MPA-11, BR-MPA-24, BR-MPA-26, POP-04, POP-05, BAN-08, VAL-06, N-04b): Return of Funds wording.
// The two Response to Request options are the only ones offered; the wording is exact and is also used in the PMS email.
export const RETURN_OF_FUNDS_OPTIONS: readonly string[] = [
  'ACF will not reopen the document number. Please process funds as miscellaneous receipts.',
  'ACF will work to reopen the document number so the funds can be credited to the appropriate grant.',
];
export const RETURN_OF_FUNDS_REOPEN_OPTION = 'ACF will work to reopen the document number so the funds can be credited to the appropriate grant.';
export const RETURN_OF_FUNDS_REQUIRED_MESSAGE = 'A value is required';
// AB#ST-020, criterion 6 (server guard): the Request Reason a request must carry before Confirm Return of Funds is
// recorded. Assumption: the BR-MPA-30 reason list is not in the repository, so this reason is named here; the
// comparison ignores case and surrounding spaces.
export const RETURN_OF_FUNDS_REQUEST_REASON = 'Return of Funds';
export function isReturnOfFundsRequestReason(reason: string): boolean {
  return reason.trim().toLowerCase() === RETURN_OF_FUNDS_REQUEST_REASON.toLowerCase();
}
// AB#PAM-14, U-18.2 G-PRD-28 (AC1): the two paragraphs of the Return of Funds dialog, word for word from Appian (08D).
export const RETURN_OF_FUNDS_CONFIRM_TEXT =
  'If you need to undo or change your return of funds decision, contact PMS directly through Outlook as it cannot be changed via PAM. (Tip: Check your inbox and Reply All as you will be CC\'d on the decision email back to PMS.)';
export function returnOfFundsConfirmText(requesterEmail: string): string {
  return `Please confirm the return of funds for this payment request. PMS will be notified of the decision at email address ${requesterEmail}.`;
}
export const RETURN_OF_FUNDS_ACTION_REQUIRED_TEXT =
  'Since you have selected the Re-Open option, you will need to take action in GrantSolutions to re-open the document number and then eventually re-close once the processing has been completed.';
export const RETURN_OF_FUNDS_BANNER_TITLE = 'Return of Funds Selected';
// BR-MPA-26: the steps that remain after a reopen. PAM does not reopen the document number itself.
export const RETURN_OF_FUNDS_REMAINING_STEPS: readonly string[] = [
  'In GrantSolutions, the GMS or GMO re-opens the document number.',
  'PMS reapplies the funds to the document number.',
  'In GrantSolutions, the GMS or GMO re-closes the document number once the processing has been completed.',
];

// AB#ST-014 (FR-MPA-06, BR-MPA-30, VAL-01 to VAL-03, POP-08): the Update Request pop-up.
// BR-MPA-30 Request Reasons, in list order (as given in the story).
export const REQUEST_REASONS: readonly string[] = [
  'Closed Grant Refund',
  'Expired Payment',
  'Journal Voucher',
  'Reasonableness Check',
  'Restricted Grant',
  'Return of Funds',
  'Other',
];
export const OTHER_REQUEST_REASON = 'Other';
// BR-MPA-30 / VAL-03: the Other detail is 2 to 32 characters; input stops at 32 (the field's maxLength).
export const OTHER_DETAIL_MIN_LENGTH = 2;
export const OTHER_DETAIL_MAX_LENGTH = 32;
export const OTHER_DETAIL_LENGTH_MESSAGE = 'Enter 2 to 32 characters.';
export const REQUEST_REASON_INVALID_MESSAGE = 'Choose a Request Reason from the list.';
// VAL-02: the requested amount is a number of 0 or more (a currency amount may carry $ and thousands commas).
export const REQUESTED_AMOUNT_INVALID_MESSAGE = 'Enter a number of 0 or more.';
// AB#ST-014, criterion 4: digits with an optional two-decimal part, or with thousands commas in groups of three.
const REQUESTED_AMOUNT_PATTERN = /^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/;
// VAL-01 / VAL-02 / VAL-03: the "A value is required" message.
export const VALUE_REQUIRED_MESSAGE = RETURN_OF_FUNDS_REQUIRED_MESSAGE;

export interface UpdateRequestValues {
  requestReason: string;
  otherDetail: string;
  requestedAmount: string;
}

// Server-side validation of the Update Request values (AB#ST-014, criteria 3-4). Returns the field messages and the
// values to store: the amount without $ and commas, and the Other detail only when the reason is Other.
export function validateUpdateRequestValues(v: UpdateRequestValues): {
  errors: Record<string, string>;
  values: UpdateRequestValues;
} {
  const errors: Record<string, string> = {};
  const reason = v.requestReason.trim();
  if (reason === '') errors.requestReason = VALUE_REQUIRED_MESSAGE;
  else if (!REQUEST_REASONS.includes(reason)) errors.requestReason = REQUEST_REASON_INVALID_MESSAGE;

  // AB#ST-014, criterion 4: a number of 0 or more, shown as currency (formatAmountValue on the detail page).
  let requestedAmount = '';
  const amountText = v.requestedAmount.trim();
  if (amountText === '') {
    errors.requestedAmount = VALUE_REQUIRED_MESSAGE;
  } else {
    // Commas are accepted only as thousands separators (groups of three digits). Malformed grouping such as "1,2" is
    // refused, not stripped, so the stored amount is always the number the user typed.
    const t = amountText.replace(/^\$/, '');
    if (REQUESTED_AMOUNT_PATTERN.test(t)) requestedAmount = t.replace(/,/g, '');
    else errors.requestedAmount = REQUESTED_AMOUNT_INVALID_MESSAGE;
  }

  // AB#ST-014, criterion 2 (VAL-03): the Other detail is required and 2 to 32 characters when the reason is Other.
  let otherDetail = '';
  if (reason === OTHER_REQUEST_REASON) {
    const d = v.otherDetail.trim();
    if (d === '') errors.otherDetail = VALUE_REQUIRED_MESSAGE;
    else if (d.length < OTHER_DETAIL_MIN_LENGTH || d.length > OTHER_DETAIL_MAX_LENGTH) errors.otherDetail = OTHER_DETAIL_LENGTH_MESSAGE;
    else otherDetail = d;
  }
  return { errors, values: { requestReason: reason, otherDetail, requestedAmount } };
}

// AB#ST-018, criterion 2 (FR-MPA-09, BR-MPA-23, VAL-04): Reason for Rejection is required and 8 to 255 characters
// (counted after trimming surrounding spaces). The message is the VAL-04 wording, also used for an empty reason.
export const REJECT_REASON_MIN_LENGTH = 8;
export const REJECT_REASON_MAX_LENGTH = 255;
export const REJECT_REASON_MESSAGE =
  'Reason for Reject action is required. Enter description between 8-255 characters in length.';
// Returns the VAL-04 message when the reason is not valid, otherwise undefined.
export function validateRejectReason(reason: string): string | undefined {
  const length = reason.trim().length;
  return length < REJECT_REASON_MIN_LENGTH || length > REJECT_REASON_MAX_LENGTH ? REJECT_REASON_MESSAGE : undefined;
}

// AB#ST-021 (FR-MPA-12, BAN-01 to BAN-04): status banners of the Payment Request Detail. Wording is exact.
export const BANNER_NEEDS_ROUTING_TEXT =
  'Payment Request needs routing. Update the routing information to add all necessary information to route the request properly.';
export const BANNER_DUE_TODAY_TEXT = 'Approval due today.';
export const BANNER_OVERDUE_TEXT =
  'Approval is overdue (as per three business day rule by 8 PM ET). Please cancel this request and follow up with the Requestor to resubmit if necessary.';
export const bannerDueInBusinessDaysText = (n: number): string => `Approval due in ${n} business days.`;

export type StatusBannerTone = 'yellow' | 'red';
export interface StatusBanner {
  tone: StatusBannerTone;
  text: string;
}

const ET_CALENDAR_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const DAY_MS = 86400000;

const ET_CLOCK_FORMAT = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

// Offset of Eastern time from UTC at an instant, in milliseconds (negative west of Greenwich).
function etOffsetMs(instant: Date): number {
  const parts: Record<string, string> = {};
  for (const p of ET_CLOCK_FORMAT.formatToParts(instant)) parts[p.type] = p.value;
  const wallAsUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour) % 24,
    Number(parts.minute),
    Number(parts.second)
  );
  return wallAsUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

// AB#ST-021, criterion 4 (ST-006, 8:00 PM ET cutoff): the instant of 8:00 PM Eastern on a YYYY-MM-DD calendar day.
// Returns NaN for an impossible date.
function etEightPmInstantMs(dateText: string): number {
  const [y, m, d] = dateText.split('-').map(Number);
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== m - 1 || check.getUTCDate() !== d) return Number.NaN;
  const asUtc = Date.UTC(y, m - 1, d, 20);
  // Two passes settle the offset, including when the guess lands on the other side of a DST change.
  const first = asUtc - etOffsetMs(new Date(asUtc));
  return asUtc - etOffsetMs(new Date(first));
}

// The Eastern calendar date of an instant, as UTC midnight of that date (for day arithmetic).
function etCalendarDayMs(instant: Date): number {
  const parts = ET_CALENDAR_FORMAT.formatToParts(instant);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? Number.NaN);
  return Date.UTC(part('year'), part('month') - 1, part('day'));
}

// Business days (Monday to Friday, no holiday calendar) after fromDayMs up to and including toDayMs.
function businessDaysAfter(fromDayMs: number, toDayMs: number): number {
  let n = 0;
  for (let d = fromDayMs + DAY_MS; d <= toDayMs; d += DAY_MS) {
    const weekday = new Date(d).getUTCDay();
    if (weekday !== 0 && weekday !== 6) n += 1;
  }
  return n;
}

// AB#ST-021, criteria 1-4 (FR-MPA-12, BAN-01 to BAN-04): banners of one payment request.
// - Needs Routing (undecided): yellow routing banner (BAN-01).
// - Undecided and past its due time (now > due, as in requestActions): only the red overdue banner (BAN-04), also when
//   the request is Needs Routing (AB#PAM-14, G-PRD-07, AC1: no yellow routing banner when overdue).
// - Undecided and due on the Eastern calendar day of now: yellow "due today" banner (BAN-03).
// - Undecided and due on a later Eastern calendar day: yellow banner with the business days until the due day (BAN-02;
//   AB#PAM-14, G-PRD-08, AC2: a yellow warning banner, the same style as the routing banner).
//   Assumption: a due day with no business day after today (for example a weekend) gives no count, so no due banner.
// A decided request gets no banner here (decisions have their own banners on the detail page).
export function statusBanners(input: { status: string; decision: string; dueAt: string }, now: Date): StatusBanner[] {
  if (isDecidedRequest({ status: input.status, decision: input.decision })) return [];
  const dueText = input.dueAt.trim();
  // AB#ST-021, criterion 4 (ST-006, 8:00 PM ET cutoff): a date-only due value is read as 8:00 PM ET on that day.
  const due =
    dueText === ''
      ? Number.NaN
      : /^\d{4}-\d{2}-\d{2}$/.test(dueText)
        ? etEightPmInstantMs(dueText)
        : Date.parse(dueText);
  // AB#PAM-14, G-PRD-07 (AC1): an overdue request shows only the red overdue banner.
  if (!Number.isNaN(due) && now.getTime() > due) {
    return [{ tone: 'red', text: BANNER_OVERDUE_TEXT }];
  }
  const banners: StatusBanner[] = [];
  if (input.status.trim().toLowerCase() === 'needs routing') {
    banners.push({ tone: 'yellow', text: BANNER_NEEDS_ROUTING_TEXT });
  }
  if (Number.isNaN(due)) return banners;
  const dueDay = etCalendarDayMs(new Date(due));
  const today = etCalendarDayMs(now);
  if (dueDay === today) {
    banners.push({ tone: 'yellow', text: BANNER_DUE_TODAY_TEXT });
  } else if (dueDay > today) {
    const n = businessDaysAfter(today, dueDay);
    // AB#PAM-14, G-PRD-08 (AC2): the due-in-N banner is a yellow warning banner.
    if (n > 0) banners.push({ tone: 'yellow', text: bannerDueInBusinessDaysText(n) });
  }
  return banners;
}

// Every alert shown for a payment request: the stored alert first, then its computed tags.
export function paymentRequestAlertList(r: { alert: string; alertTags?: string[] }): string[] {
  return [...(r.alert.trim() !== '' ? [r.alert] : []), ...(r.alertTags ?? [])];
}
