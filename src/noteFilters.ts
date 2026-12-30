// AB#R-61: the filters of the Notes report. The page, the count and the export all use the rows filterNoteRows returns.
import { dateFilterValue } from './paymentRequestAlertsReport';
import { distinctSorted, multiParam } from './routes/context';
import type { GrantNoteRow } from './stores/grants';

// The filter boxes that hold a list of values, and the values a note has for each. A note can have several tags in one field.
const NOTE_VALUES = {
  tag: (n: GrantNoteRow) => n.tag.split(','),
  createdBy: (n: GrantNoteRow) => [n.createdBy],
  taskStatus: (n: GrantNoteRow) => [n.taskStatus],
  recipient: (n: GrantNoteRow) => [n.recipient],
  gms: (n: GrantNoteRow) => n.people.GMS,
  gmo: (n: GrantNoteRow) => n.people.GMO,
  po: (n: GrantNoteRow) => n.people.PO,
  pao: (n: GrantNoteRow) => n.people.PAO,
};
export type NoteListFilter = keyof typeof NOTE_VALUES;
const NOTE_LISTS = Object.keys(NOTE_VALUES) as NoteListFilter[];

// The two date ranges, yyyy-mm-dd, both ends included ('' = no bound).
export const NOTE_DATES = ['createdFrom', 'createdTo', 'dueFrom', 'dueTo'] as const;
export type NoteFilters = Record<NoteListFilter, string[]> & Record<(typeof NOTE_DATES)[number], string>;

export function noteFiltersFrom(p: URLSearchParams): NoteFilters {
  return Object.fromEntries([
    ...NOTE_LISTS.map((k) => [k, multiParam(p, k)]),
    ...NOTE_DATES.map((k) => [k, dateFilterValue(p.get(k))]),
  ]) as NoteFilters;
}

export function noteFilterOptions(notes: readonly GrantNoteRow[]): Record<NoteListFilter, string[]> {
  return Object.fromEntries(NOTE_LISTS.map((k) => [k, distinctSorted(notes.flatMap(NOTE_VALUES[k]))])) as Record<NoteListFilter, string[]>;
}

const norm = (v: string): string => v.trim().toLowerCase();
// The day of a stored date or time, as the grid shows it.
const inRange = (value: string, from: string, to: string): boolean => {
  if (from === '' && to === '') return true;
  const day = value.trim().slice(0, 10);
  return day !== '' && (from === '' || day >= from) && (to === '' || day <= to);
};

// The notes that match every filter that is set. Within one list any picked value matches.
export function filterNoteRows(notes: readonly GrantNoteRow[], f: NoteFilters): GrantNoteRow[] {
  const wanted = NOTE_LISTS.filter((k) => f[k].length > 0).map((k) => [k, f[k].map(norm)] as const);
  return notes.filter((n) =>
    wanted.every(([k, values]) => NOTE_VALUES[k](n).some((v) => values.includes(norm(v)))) &&
    inRange(n.createdAt, f.createdFrom, f.createdTo) &&
    inRange(n.taskDue, f.dueFrom, f.dueTo)
  );
}
