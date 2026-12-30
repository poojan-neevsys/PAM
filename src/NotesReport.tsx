import type { ReactNode } from 'react';
import { MultiFilterSelect } from './ContactsByGrant';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { FilterDateRange } from './gridControls';
import { htmlToPlainText } from './displayFormat';
import { Pager } from './Pager';
import type { GridPaging } from './Pager';
import { FainLink } from './RecordLinks';
import { ReportFilterForm } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';
import { noteFiltersFrom } from './noteFilters';
import type { NoteFilters, NoteListFilter } from './noteFilters';

// AB#ST-028, criterion 1 (spec 19-reports-notes.md): one note as shown in the Notes cell.
export interface NoteRow {
  fain: string;
  recipient: string;
  tag: string; // note tag, for example "Carryover" or "New Grant - Establishment"
  type: string; // note type, shown bold: "Grant note" or "Recipient note"
  date: string; // note date, M/D/YYYY
  text: string;
  taskDue: string | null; // "M/D/YYYY" when the note has a task due date, otherwise null
  createdBy: string;
  createdOn: string;
  taskStatus: string;
  gms: string;
  gmo: string;
  po: string;
  pao: string;
}

export interface NotesReportProps {
  // The rows of the page (already filtered and paged).
  rows: NoteRow[];
  // AB#ST-013, FR-GRID-03: the count of all matching notes and the paging of the page (the Pager is shown when given).
  total?: number;
  paging?: GridPaging;
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls?: ReportControls;
  // AB#R-61: the picked filters and the choices of each filter box.
  filters?: NoteFilters;
  options?: Partial<Record<NoteListFilter, string[]>>;
}

// AB#R-61: the filter boxes. Row 1 follows the search box and ends with the Export, Saved filters and Refresh icons.
const FILTER_ROWS = [
  ['tag', 'createdBy', 'createdOn', 'due', 'taskStatus'],
  ['recipient', 'gms', 'gmo', 'po', 'pao'],
];
const LIST_LABELS: Record<NoteListFilter, string> = {
  tag: 'Note Tag', createdBy: 'Note Created By', taskStatus: 'Task Status', recipient: 'Recipient', gms: 'GMS', gmo: 'GMO', po: 'PO', pao: 'PAO',
};

const GRID_HEADERS = [
  'FAIN', 'Recipient', 'Notes', 'Note Created By', 'Note Created On', 'Task Status', 'GMS', 'GMO', 'PO', 'PAO',
] as const;

// AB#ST-028, criterion 1 (spec 19-reports-notes.md, Notes cell): top to bottom, the tag (9px italic), the type (bold),
// the note date, a blank line, the note text, and the red "Task Due" line when the note has a task due date.
export function NoteCell({ note }: { note: NoteRow }) {
  const hasTask = note.taskDue !== null && note.taskDue.trim() !== '';
  return (
    <div className="note-cell">
      <div className="note-tag">{orEmptyDash(note.tag)}</div>
      <div className="note-type">{orEmptyDash(note.type)}</div>
      <div className="note-date">{orEmptyDash(note.date)}</div>
      {/* AB#R-50, criterion 1 (AC1): the note as plain text with its line breaks; stored HTML is never drawn as HTML. */}
      <div className="note-text" style={{ whiteSpace: 'pre-line' }}>{htmlToPlainText(note.text)}</div>
      {hasTask && <div className="note-task-due">{`Task Due: ${note.taskDue}`}</div>}
    </div>
  );
}

// AB#ST-028, criterion 1 (FR-UI-14, spec 19-reports-notes.md): the Notes report. The page title "Notes" and one full-width
// "All Notes" card. Read-only; the values are rendered as React text (escaped).
export function NotesReport({ rows, total, paging, controls, filters = noteFiltersFrom(new URLSearchParams()), options = {} }: NotesReportProps) {
  const boxes: Record<string, ReactNode> = {
    createdOn: (
      <FilterDateRange label="Note Created On" fromId="notes-created-from" fromName="createdFrom" from={filters.createdFrom}
        toId="notes-created-to" toName="createdTo" to={filters.createdTo} />
    ),
    due: (
      <FilterDateRange label="Note Due Date" fromId="notes-due-from" fromName="dueFrom" from={filters.dueFrom}
        toId="notes-due-to" toName="dueTo" to={filters.dueTo} />
    ),
  };
  for (const name of Object.keys(LIST_LABELS) as NoteListFilter[]) {
    boxes[name] = <MultiFilterSelect name={name} label={LIST_LABELS[name]} selected={filters[name]} options={options[name] ?? []} />;
  }
  return (
    <main>
      <h1>Notes</h1>
      <section className="card notes-report" aria-labelledby="notes-grid-h">
        <h2 id="notes-grid-h">All Notes</h2>
        {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls (search, export, saved filters). */}
        <ReportFilterForm
          gridKey={REPORT_GRIDS.notes.key}
          gridName={REPORT_GRIDS.notes.name}
          path={REPORT_GRIDS.notes.path}
          clearHref={REPORT_GRIDS.notes.path}
          controls={controls}
          rows={FILTER_ROWS}
          boxes={boxes}
        />
        {rows.length === 0 ? (
          <p className="grid-empty" role="status">No items available</p>
        ) : (
          <table>
            <caption>All notes</caption>
            <thead>
              <tr>
                {GRID_HEADERS.map((h) => (
                  <th key={h} scope="col">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={i}>
                  {/* AB#ST-003, criterion 1: a FAIN opens Grant Detail. */}
                  <td>{r.fain.trim() === '' ? EMPTY_VALUE : <FainLink fain={r.fain} />}</td>
                  <td>{orEmptyDash(r.recipient)}</td>
                  <td><NoteCell note={r} /></td>
                  <td>{orEmptyDash(r.createdBy)}</td>
                  <td>{orEmptyDash(r.createdOn)}</td>
                  <td>{r.taskStatus.trim() === '' ? EMPTY_VALUE : r.taskStatus}</td>
                  <td>{orEmptyDash(r.gms)}</td>
                  <td>{orEmptyDash(r.gmo)}</td>
                  <td>{orEmptyDash(r.po)}</td>
                  <td>{orEmptyDash(r.pao)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {/* AB#ST-013, FR-GRID-03: paging controls and the count of the matching notes. */}
        {paging && <Pager idPrefix="notes" label="Notes pages" total={total ?? rows.length} {...paging} />}
      </section>
    </main>
  );
}
