// AB#ST-025 (FR-MPA-15, BR-MPA-70, BR-MPA-04): alert tags of payment requests shown on the queue, the report,
// Home and the related grant. Only undecided requests carry time-based tags.

export const PMT_REQ_TAGS = {
  needsRouting: 'PmtReq Needs Routing',
  overdue: 'PmtReq Overdue',
  dueSoon: 'PmtReq Due Soon',
  pending: 'PmtReq Pending',
} as const;

// Statuses that mean the request has been decided (Approve, Reject, Cancel; see mpaDecision.ts).
const DECIDED_STATUSES: readonly string[] = ['Approved', 'Rejected', 'Cancelled'];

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

// Every alert shown for a payment request: the stored alert first, then its computed tags.
export function paymentRequestAlertList(r: { alert: string; alertTags?: string[] }): string[] {
  return [...(r.alert.trim() !== '' ? [r.alert] : []), ...(r.alertTags ?? [])];
}
