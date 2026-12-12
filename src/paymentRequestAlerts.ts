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

// BR-MPA-04 "Due Soon": the due time is before the same clock time on the next business day.
// Business days are Monday to Friday, with no holiday calendar (same rule as addBusinessDays in mpaRouting.ts,
// which is not imported here to avoid a circular import with contactStore).
export function dueSoonWindowEnd(now: Date): Date {
  const d = new Date(now.getTime());
  do {
    d.setUTCDate(d.getUTCDate() + 1);
  } while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d;
}

// AB#ST-025 open decision D-009 (High, payment decision at exact deadline): at due = now, BR-MPA-03 says overdue
// while BR-MPA-70 uses due < now. This is an open question for the business (BA) and is not decided here. The
// exact-deadline case is therefore not encoded: no time-based tag is returned when due = now, and the tags for
// that case must be set only after the question is answered.
export const OPEN_QUESTION_D009 =
  'D-009: payment request due exactly at now. BR-MPA-03 says overdue; BR-MPA-70 uses due < now. Business decision needed.';

// AB#ST-025, criterion 1-5 (BR-MPA-70): tags of one payment request.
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
      tags.push(due < dueSoonWindowEnd(now).getTime() ? PMT_REQ_TAGS.dueSoon : PMT_REQ_TAGS.pending);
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

// Every alert shown for a payment request: the stored alert first, then its computed tags.
export function paymentRequestAlertList(r: { alert: string; alertTags?: string[] }): string[] {
  return [...(r.alert.trim() !== '' ? [r.alert] : []), ...(r.alertTags ?? [])];
}
