import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { NoteCell } = require('../dist/NotesReport.js');
const renderToStaticMarkup = require('react-dom/server').renderToStaticMarkup;

const note = (taskDue) => ({
  fain: 'FAIN-123',
  recipient: 'Example Recipient',
  tag: 'Carryover',
  type: 'Grant note',
  date: '10/15/2026',
  text: 'Example note text',
  taskDue,
  createdBy: 'Example User',
  createdOn: '10/15/2026',
  taskStatus: 'In Progress',
  gms: '',
  gmo: '',
  po: '',
  pao: ''
});

test('renders the note tag, type, date, text, and task due line', () => {
  const markup = renderToStaticMarkup(NoteCell({ note: note('10/20/2026') }));
  for (const value of ['Carryover', 'Grant note', '10/15/2026', 'Example note text', 'Task Due: 10/20/2026']) {
    assert.ok(markup.includes(value), `expected rendered note to contain ${value}`);
  }
  assert.match(markup, /class="note-task-due"/);
});

test('does not render a task due line when there is no due date', () => {
  const markup = renderToStaticMarkup(NoteCell({ note: note(null) }));
  assert.ok(!markup.includes('Task Due:'));
});
