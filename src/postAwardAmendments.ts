import type { PostAwardAmendmentRecord } from './contactStore';

// AB#ST-019, criterion 1 (FR-GDP-08): a Post-Award Amendment with this status (any letter case) is completed; every other
// status is open. Assumption: the story does not name the statuses, so "Completed" is the completed status.
const COMPLETED_STATUS = 'completed';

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

// AB#ST-019, criteria 1-2 (FR-GDP-08): the PAA rows shown. Open items come first, then the completed ones; each group has the
// newest Date Received first. Completed items are left out unless showCompleted is set (the toggle).
export function paaRowsFor(records: PostAwardAmendmentRecord[], showCompleted: boolean, today: Date): PostAwardAmendmentRow[] {
  const rows: PostAwardAmendmentRow[] = records.map((r) => ({
    ...r,
    completed: r.status.trim().toLowerCase() === COMPLETED_STATUS,
    daysSinceReceived: daysSinceReceived(r.dateReceived, today),
  }));
  const shown = showCompleted ? rows : rows.filter((r) => !r.completed);
  return shown.sort(
    (a, b) => Number(a.completed) - Number(b.completed) || b.dateReceived.localeCompare(a.dateReceived) || a.id - b.id
  );
}
