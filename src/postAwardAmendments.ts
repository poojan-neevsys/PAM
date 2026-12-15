import type { PostAwardAmendmentRecord } from './contactStore';

// AB#ST-019, criterion 1 (FR-GDP-08): a Post-Award Amendment with this status (any letter case) is completed; every other
// status is open. Assumption: "Complete" and "Completed" are both the completed status (as in amendmentAlerts.ts).
const COMPLETED_STATUSES: readonly string[] = ['complete', 'completed'];

// AB#ST-019, criterion 1: one row of the PAA grid. daysSinceReceived is null when no valid Date Received is recorded.
export interface PostAwardAmendmentRow extends PostAwardAmendmentRecord {
  completed: boolean;
  daysSinceReceived: number | null;
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86400000;

// AB#ST-019, criterion 1 (Days Since Received): whole calendar days (UTC) from the stored Date Received (yyyy-mm-dd) to today.
// An impossible calendar date (e.g. 2024-02-31) gives null: the parsed year, month and day must round-trip to the input.
export function daysSinceReceived(dateReceived: string, today: Date): number | null {
  const m = DATE_PATTERN.exec(dateReceived.trim().slice(0, 10));
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const receivedDate = new Date(Date.UTC(year, month - 1, day));
  if (
    receivedDate.getUTCFullYear() !== year ||
    receivedDate.getUTCMonth() !== month - 1 ||
    receivedDate.getUTCDate() !== day
  ) {
    return null;
  }
  const received = receivedDate.getTime();
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((now - received) / MS_PER_DAY);
}

// AB#ST-031, criteria 2-3 (BR-ALR-50a): Days Since Received is shown only for an application that is not COMPLETE on a grant that
// is not CLOSED; otherwise it is blank (null). Assumption: CLOSED is the stored status CLOSED or the PMS code C (as in the alert rules).
export function isClosedGrantStatus(status: string | null | undefined): boolean {
  return ['CLOSED', 'C'].includes(String(status ?? '').trim().toUpperCase());
}

export function shownDaysSinceReceived(
  dateReceived: string,
  today: Date,
  completed: boolean,
  grantStatus: string | null | undefined
): number | null {
  if (completed || isClosedGrantStatus(grantStatus)) return null;
  return daysSinceReceived(dateReceived, today);
}

// AB#ST-019, criteria 1-2 (FR-GDP-08): the PAA rows shown. Open items come first, then the completed ones; each group has the
// newest Date Received first. Completed items are left out unless showCompleted is set (the toggle).
// AB#ST-031, criteria 2-3: the rows are for one grant whose status is grantStatus; Days Since Received is blank (null) for a
// completed amendment or one on a CLOSED grant (the same rule as shownDaysSinceReceived).
export function paaRowsFor(
  records: PostAwardAmendmentRecord[],
  showCompleted: boolean,
  today: Date,
  grantStatus: string | null = null
): PostAwardAmendmentRow[] {
  const rows: PostAwardAmendmentRow[] = records.map((r) => {
    const completed = COMPLETED_STATUSES.includes(r.status.trim().toLowerCase());
    return {
      ...r,
      completed,
      daysSinceReceived: shownDaysSinceReceived(r.dateReceived, today, completed, grantStatus),
    };
  });
  const shown = showCompleted ? rows : rows.filter((r) => !r.completed);
  return shown.sort(
    (a, b) => Number(a.completed) - Number(b.completed) || b.dateReceived.localeCompare(a.dateReceived) || a.id - b.id
  );
}
