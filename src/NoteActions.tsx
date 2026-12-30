// Shared note actions for Recipient Detail (Notes tab) and Grant Detail (PAM Notes).
// AB#R-82: Edit (author only), Delete (author or OGM Tech, confirmed, soft-hidden),
// Follow Up (any user, one reply level), Mark Complete / Mark In Progress (tasks, any user).
// The pages are server-rendered, so each action is a link to the same page (Edit, Delete, Follow Up open a form or a
// confirmation on the page) or a POST form. The server enforces the same rules; these checks only decide which links to show.

export interface NoteActionUser {
  id: string;
  isOgmTech?: boolean;
}

export interface NoteActionNote {
  id: number;
  authorId: string;
  isTask?: boolean;
  taskStatus?: 'open' | 'completed' | string;
  parentNoteId?: number | null;
}

// AB#R-82, criterion 1: only the author can edit.
export function canEditNote(note: NoteActionNote, user: NoteActionUser): boolean {
  return note.authorId === user.id;
}

// AB#R-82, criterion 2: author or OGM Tech can delete.
export function canDeleteNote(note: NoteActionNote, user: NoteActionUser): boolean {
  return note.authorId === user.id || user.isOgmTech === true;
}

// AB#R-82, criterion 3: a reply has no Follow Up link (one level only).
export function canFollowUpNote(note: NoteActionNote): boolean {
  return !note.parentNoteId;
}

// AB#R-82, criterion 4: tasks can be completed or reopened by any user.
export function canToggleTaskNote(note: NoteActionNote): boolean {
  return note.isTask === true;
}

// Shows one status tag at a time.
export function isTaskCompleted(note: NoteActionNote): boolean {
  return String(note.taskStatus ?? '').toLowerCase() === 'completed';
}

export function taskStatusLabel(note: NoteActionNote): 'Completed' | 'In Progress' | null {
  if (!note.isTask) return null;
  return isTaskCompleted(note) ? 'Completed' : 'In Progress';
}

// The page's name and UEI, posted with each action (the server checks them with the note id).
function HiddenFields({ id, fields }: { id: number; fields: Record<string, string> }) {
  return (
    <>
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <input type="hidden" name="id" value={String(id)} />
    </>
  );
}

interface NoteActionsProps {
  note: NoteActionNote;
  user: NoteActionUser;
  // The POST route base, e.g. /recipient-detail/note.
  actionPath: string;
  hiddenFields: Record<string, string>;
  // A link to the current page with one extra query field (opens the Edit, Delete or Follow Up step).
  pageHref: (extra: Record<string, string>) => string;
}

// The action links and the task status tag of one note.
export function NoteActions({ note, user, actionPath, hiddenFields, pageHref }: NoteActionsProps) {
  const status = taskStatusLabel(note);
  const completed = isTaskCompleted(note);

  return (
    <div className="note-actions" style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
      {status && <span className="badge">{status}</span>}
      {canEditNote(note, user) && (
        <a className="link-button" href={pageHref({ editNote: String(note.id) })}>
          Edit
        </a>
      )}
      {canDeleteNote(note, user) && (
        // AB#R-82, criterion 2: the Delete step asks "Delete this note?" first (NoteDeleteConfirm).
        <a className="link-button" href={pageHref({ deleteNote: String(note.id) })}>
          Delete
        </a>
      )}
      {canFollowUpNote(note) && (
        <a className="link-button" href={pageHref({ replyNote: String(note.id) })}>
          Follow Up
        </a>
      )}
      {canToggleTaskNote(note) && (
        // AB#R-82, criterion 4: saves who completed the task and when (the server).
        <form method="post" action={`${actionPath}/complete`} style={{ display: 'inline' }}>
          <HiddenFields id={note.id} fields={hiddenFields} />
          <button type="submit" className="link-button">
            {completed ? 'Mark In Progress' : 'Mark Complete'}
          </button>
        </form>
      )}
    </div>
  );
}

// AB#R-82, criteria 1 and 3: the Edit form of a note (mode edit) or the Follow Up form of a note (mode reply, one level).
export function NoteEditForm({
  note,
  mode,
  text,
  tag,
  actionPath,
  hiddenFields,
  cancelHref,
}: {
  note: NoteActionNote;
  mode: 'edit' | 'reply';
  text: string;
  tag: string;
  actionPath: string;
  hiddenFields: Record<string, string>;
  cancelHref: string;
}) {
  const isReply = mode === 'reply';
  const idBase = `note-${mode}-${note.id}`;
  return (
    <form
      method="post"
      action={`${actionPath}/${isReply ? 'follow-up' : 'edit'}`}
      aria-label={isReply ? 'Follow up on note' : 'Edit note'}
      style={{ marginTop: '0.5rem' }}
    >
      <HiddenFields id={note.id} fields={hiddenFields} />
      <p>
        <label htmlFor={`${idBase}-tag`}>Note Tag</label>{' '}
        <input id={`${idBase}-tag`} name="tag" type="text" maxLength={50} defaultValue={tag} />
      </p>
      <p>
        <label htmlFor={`${idBase}-text`}>{isReply ? 'Follow Up' : 'Note'}</label>
        <br />
        <textarea id={`${idBase}-text`} name="note" rows={3} cols={50} maxLength={2000} required defaultValue={text} />
      </p>
      <p>
        <button type="submit">{isReply ? 'SAVE FOLLOW UP' : 'SAVE'}</button>{' '}
        <a href={cancelHref}>Cancel</a>
      </p>
    </form>
  );
}

// AB#R-82, criterion 2: "Delete this note?" before the note is hidden (its record is kept).
export function NoteDeleteConfirm({
  note,
  actionPath,
  hiddenFields,
  cancelHref,
}: {
  note: NoteActionNote;
  actionPath: string;
  hiddenFields: Record<string, string>;
  cancelHref: string;
}) {
  return (
    <form method="post" action={`${actionPath}/delete`} aria-label="Delete note" style={{ marginTop: '0.5rem' }}>
      <HiddenFields id={note.id} fields={hiddenFields} />
      <p>
        <strong>Delete this note?</strong>
      </p>
      <p>
        <button type="submit">Delete</button>{' '}
        <a href={cancelHref}>Cancel</a>
      </p>
    </form>
  );
}
