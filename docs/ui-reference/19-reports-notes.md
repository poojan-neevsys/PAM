# 19 Reports - Notes

Image: `screens/19_Reports_Notes.png`. Route: Reports > Notes. Uses `00-shared.md`.

## Layout

- Page title "Notes". One card "All Notes", centered with wide side margins (about 150px each side at 1900px). No right column, no tabs.

## Card "All Notes"

- Filters, row 1: Search, NOTE TAG, NOTE CREATED BY, NOTE CREATED ON (range), NOTE DUE DATE (range), TASK STATUS, then Export, Saved filters, Refresh.
- Filters, row 2: RECIPIENT, GMS, GMO, PO, PAO.
- Grid columns: FAIN, Recipient, Notes, Note Created By, Note Created On, Task Status, GMS, GMO, PO, PAO.
- Recipient is plain text here (not a link).
- Notes cell, top to bottom:
  1. The note tag in 9px italic #336A90 (for example "Carryover", "New Grant - Establishment").
  2. "Grant note" in bold.
  3. The note date.
  4. A blank line, then the note text.
  5. When the note has a task due date: "Task Due: M/D/YYYY" in bold #E41D3D, indented.
- Task Status shows a dash when there is no task.
