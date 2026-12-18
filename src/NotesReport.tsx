import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { FilterIconButtons, FilterSearchBox } from './gridControls';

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
  rows: NoteRow[];
  // AB#P-10, criteria 1-2 (FR-EXP-01, FR-GRID-01): the keyword search shown in the form, and the Excel export link.
  keyword?: string;
  path?: string;
  exportHref?: string;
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
export function NotesReport({ rows, keyword = '', path = '/reports/notes', exportHref }: NotesReportProps) {
  return (
    <main>
      <h1>Notes</h1>
      <section className="card notes-report" aria-labelledby="notes-grid-h">
        <h2 id="notes-grid-h">All Notes</h2>
        <form method="get" action={path} aria-label="Filters">
          <FilterSearchBox id="notes-q" name="q" value={keyword} />
          <button type="submit">Apply filters</button>{' '}
          <FilterIconButtons idPrefix="notes" exportHref={exportHref} exportLabel="Export notes to Excel" />
        </form>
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
                  <td>{orEmptyDash(r.fain)}</td>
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
      </section>
    </main>
  );
}
