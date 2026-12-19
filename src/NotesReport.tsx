import { MultiFilterSelect } from './ContactsByGrant';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { Pager } from './Pager';
import type { GridPaging } from './Pager';
import { FainLink } from './RecordLinks';
import { ReportDateRange, ReportFilterForm } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';
import type { GrantNoteFilters } from './stores/grants';

// AB#ST-028, criterion 1 (spec 19-reports-notes.md): one note as shown in the Notes cell.
export interface NoteRow {
  fain: string;
  recipient: string;
  tag: string; // note tag, for example "Carryover" or "New Grant - Establishment"
  type: string; // note type, shown bold as "Grant note" in the spec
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
  // The rows of the page (already matched and paged in SQL).
  rows: NoteRow[];
  // AB#ST-013, FR-GRID-03: the count of all matching notes and the paging of the page (the Pager is shown when given).
  total?: number;
  paging?: GridPaging;
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls?: ReportControls;
  // AB#PAM-10, FR-FLT-01 (AC1, AC3): the selected value of each filter box, and the choices of each box (reference lists and people).
  filters?: GrantNoteFilters;
  options?: Record<string, string[]>;
  // The report's path (the filter form submits to it); defaults to the Notes report.
  path?: string;
}

const GRID_HEADERS = [
  'FAIN', 'Recipient', 'Notes', 'Note Created By', 'Note Created On', 'Task Status', 'GMS', 'GMO', 'PO', 'PAO',
] as const;

// AB#ST-028, criterion 1 (spec 19-reports-notes.md, Notes cell): top to bottom, the tag (9px italic), "Grant note" (bold),
// the note date, a blank line, the note text, and the red "Task Due" line when the note has a task due date.
export function NoteCell({ note }: { note: NoteRow }) {
  const hasTask = note.taskDue !== null && note.taskDue.trim() !== '';
  return (
    <div className="note-cell">
      <div className="note-tag">{orEmptyDash(note.tag)}</div>
      <div className="note-type">{orEmptyDash(note.type)}</div>
      <div className="note-date">{orEmptyDash(note.date)}</div>
      <div className="note-text">{note.text}</div>
      {hasTask && <div className="note-task-due">{`Task Due: ${note.taskDue}`}</div>}
    </div>
  );
}

// AB#ST-028, criterion 1 (FR-UI-14, spec 19-reports-notes.md): the Notes report. The page title "Notes" and one centred
// "All Notes" card. Read-only; the values are rendered as React text (escaped).
export function NotesReport({ rows, total, paging, controls, filters = {}, options = {}, path = REPORT_GRIDS.notes.path }: NotesReportProps) {
  return (
    <main>
      <h1>Notes</h1>
      <section className="card notes-report" aria-labelledby="notes-grid-h">
        <h2 id="notes-grid-h">All Notes</h2>
        {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls (search, export, saved filters). */}
        {/* AB#PAM-10, FR-FLT-01 (AC1, AC3): the filter boxes in the order of the screen 19: Note Tag, Note Created By, Note Created On
            (range), Note Due Date (range), Task Status, then Recipient, GMS, GMO, PO, PAO. */}
        <ReportFilterForm
          gridKey={REPORT_GRIDS.notes.key}
          gridName={REPORT_GRIDS.notes.name}
          path={path}
          clearHref={path}
          controls={controls}
        >
          <MultiFilterSelect name="tag" label="Note Tag" selected={filters.tag ?? []} options={options.tag ?? []} />
          <MultiFilterSelect name="createdBy" label="Note Created By" selected={filters.createdBy ?? []} options={options.createdBy ?? []} />
          <ReportDateRange
            idPrefix="notes-created-on"
            legend="Note Created On"
            fromName="createdFrom"
            toName="createdTo"
            from={filters.createdFrom ?? ''}
            to={filters.createdTo ?? ''}
          />
          <ReportDateRange
            idPrefix="notes-due-date"
            legend="Note Due Date"
            fromName="dueFrom"
            toName="dueTo"
            from={filters.dueFrom ?? ''}
            to={filters.dueTo ?? ''}
          />
          <MultiFilterSelect name="taskStatus" label="Task Status" selected={filters.taskStatus ?? []} options={options.taskStatus ?? []} />
          <MultiFilterSelect name="recipient" label="Recipient" selected={filters.recipient ?? []} options={options.recipient ?? []} />
          <MultiFilterSelect name="gms" label="GMS" selected={filters.gms ?? []} options={options.gms ?? []} />
          <MultiFilterSelect name="gmo" label="GMO" selected={filters.gmo ?? []} options={options.gmo ?? []} />
          <MultiFilterSelect name="po" label="PO" selected={filters.po ?? []} options={options.po ?? []} />
          <MultiFilterSelect name="pao" label="PAO" selected={filters.pao ?? []} options={options.pao ?? []} />
        </ReportFilterForm>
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
                  <td><FainLink fain={r.fain} /></td>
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
