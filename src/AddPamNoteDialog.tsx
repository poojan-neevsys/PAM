// AB#R-81, criteria 3-4: the Add PAM Note pop-up of Recipient Detail (?addNote=1, any tab). It is the note pop-up that Home uses
// (note text and Note Tag, from home-note-form), naming the recipient, with "This is a task" and, only for a task, Task Due Date.
// It is server-rendered with no browser script: the task fields show only while "This is a task" is ticked, and SAVE looks off
// while the note text is empty (CSS only). The server still refuses an empty note (see POST /recipient-detail/note).

import { ModalFrame } from './ModalFrame';

// Field limits as on the Home note form.
export const PAM_NOTE_TEXT_MAX = 2000;
export const PAM_NOTE_TAG_MAX = 50;

// CSS only: the Task Due Date shows when "This is a task" is ticked; SAVE looks off while the note text is empty.
const PAM_NOTE_CSS = `
#pn-form:not(:has(#pn-task:checked)) .pn-task-fields { display: none; }
#pn-form:has(#pn-note:placeholder-shown) #pn-save { opacity: 0.5; cursor: not-allowed; }
`;

export interface AddPamNoteDialogProps {
  // The recipient the note is for (the page title and the form's hidden field).
  recipientName: string;
  uei: string;
  // The tab the dialog was opened from (the × and Cancel links go back to it).
  closeHref: string;
  // The validation message when the note was refused.
  error?: string;
}

export function AddPamNoteDialog({ recipientName, uei, closeHref, error }: AddPamNoteDialogProps) {
  return (
    <ModalFrame titleId="pn-title" title={`Add PAM Note: ${recipientName}`} closeHref={closeHref}>
      <style>{PAM_NOTE_CSS}</style>
      <form id="pn-form" method="post" action="/recipient-detail/note">
        <input type="hidden" name="name" value={recipientName} />
        <input type="hidden" name="uei" value={uei} />
        <p>
          <label htmlFor="pn-tag">Note Tag</label>
          <br />
          <input id="pn-tag" name="tag" maxLength={PAM_NOTE_TAG_MAX} />
        </p>
        <p>
          <label htmlFor="pn-note">Note</label>
          <br />
          {/* The placeholder is a single space, so :placeholder-shown marks an empty note for the CSS above. */}
          <textarea
            id="pn-note"
            name="note"
            rows={4}
            cols={50}
            maxLength={PAM_NOTE_TEXT_MAX}
            placeholder=" "
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'pn-error' : undefined}
            autoFocus
          />
        </p>
        <p>
          <input type="checkbox" id="pn-task" name="task" value="1" />{' '}
          <label htmlFor="pn-task">This is a task</label>
        </p>
        <div className="pn-task-fields">
          <p>
            <label htmlFor="pn-due">Task Due Date</label>
            <br />
            <input id="pn-due" name="dueDate" type="date" />
          </p>
        </div>
        {error && (
          <p id="pn-error" role="alert">
            {error}
          </p>
        )}
        <footer className="modal-footer">
          <a href={closeHref} role="button">
            Cancel
          </a>
          <button id="pn-save" type="submit">
            SAVE
          </button>
        </footer>
      </form>
    </ModalFrame>
  );
}
