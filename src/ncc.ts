import type { NonCompetingContinuationRecord } from './contactStore';
import { daysSinceReceived } from './postAwardAmendments';

// AB#ST-020, criterion 1 (FR-GDP-09): an NCC with this status (any letter case) is completed; every other status is open.
// Assumption: the story does not name the statuses; "Complete" is the NCC completed status used by the Grant Progress
// counts (contactStore.grantProgressCounts).
const COMPLETED_STATUS = 'complete';

// AB#ST-020, criterion 1: one row of the NCC grid. daysSinceReceived is null when no valid Date Received is recorded.
export interface NccRow extends NonCompetingContinuationRecord {
  completed: boolean;
  daysSinceReceived: number | null;
}

// AB#ST-020, criteria 1-2 (FR-GDP-09): the NCC rows shown. Open items come first, then the completed ones; each group has the
// newest Date Received first. Completed items are left out unless showCompleted is set (the toggle).
export function nccRowsFor(records: NonCompetingContinuationRecord[], showCompleted: boolean, today: Date): NccRow[] {
  const rows: NccRow[] = records.map((r) => ({
    ...r,
    completed: r.status.trim().toLowerCase() === COMPLETED_STATUS,
    daysSinceReceived: daysSinceReceived(r.dateReceived, today),
  }));
  const shown = showCompleted ? rows : rows.filter((r) => !r.completed);
  return shown.sort(
    (a, b) => Number(a.completed) - Number(b.completed) || b.dateReceived.localeCompare(a.dateReceived) || a.id - b.id
  );
}
