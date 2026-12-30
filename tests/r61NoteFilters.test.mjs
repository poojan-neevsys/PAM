import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactStore } from '../dist/contactStore.js';
import { NotesReport } from '../dist/NotesReport.js';
import { filterNoteRows, noteFilterOptions, noteFiltersFrom } from '../dist/noteFilters.js';

const nobody = { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] };
const note = (id, extra) => ({
  grantId: id, fain: `F${id}`, recipient: 'ALPHA', type: 'Grant note', tag: '', text: `note ${id}`, createdBy: 'Pat', createdAt: '2026-09-10T12:00:00.000Z',
  taskDue: '', taskStatus: '', people: nobody, ...extra,
});
const notes = [
  note(1, { tag: 'Carryover, Closeout', people: { ...nobody, GMS: ['Lee', 'Kim'] }, taskDue: '2026-09-20', taskStatus: 'In Progress' }),
  note(2, { tag: 'Closeout', createdAt: '2026-09-12T23:59:00.000Z', people: { ...nobody, GMO: ['Kim'] }, taskStatus: 'Completed' }),
  note(0, { fain: '', recipient: 'BETA', type: 'Recipient note', tag: 'Contact', createdBy: 'Sam', createdAt: '2026-09-15T00:00:00.000Z' }),
];
const found = (query) => filterNoteRows(notes, noteFiltersFrom(new URLSearchParams(query))).map((n) => n.grantId);

test('each filter narrows the notes, and the filters work together', () => {
  assert.deepEqual(found(''), [1, 2, 0]);
  assert.deepEqual(found('tag=Carryover'), [1]);
  assert.deepEqual(found('tag=Closeout'), [1, 2]);
  assert.deepEqual(found('createdBy=Sam'), [0]);
  assert.deepEqual(found('recipient=BETA&recipient=ALPHA'), [1, 2, 0]);
  assert.deepEqual(found('taskStatus=Completed'), [2]);
  assert.deepEqual(found('gms=Kim'), [1]);
  assert.deepEqual(found('gmo=Kim'), [2]);
  assert.deepEqual(found('tag=Closeout&gms=Lee'), [1]);
});

test('date ranges include both ends, and a note with no due date is left out of a due date range', () => {
  assert.deepEqual(found('createdFrom=2026-09-12&createdTo=2026-09-15'), [2, 0]);
  assert.deepEqual(found('createdTo=2026-09-12'), [1, 2]);
  assert.deepEqual(found('dueFrom=2026-09-20&dueTo=2026-09-20'), [1]);
  assert.deepEqual(found('dueFrom=2026-01-01'), [1]);
  assert.deepEqual(found('createdFrom=nonsense'), [1, 2, 0]);
});

test('each tag is listed once', () => {
  assert.deepEqual(noteFilterOptions(notes).tag, ['Carryover', 'Closeout', 'Contact']);
});

test('the filters show in the order of the screen', () => {
  const html = renderToStaticMarkup(createElement(NotesReport, { rows: [] }));
  const names = [...html.matchAll(/class="pam-filter-label"[^>]*>([^<]+)</g)].map((m) => m[1]);
  assert.deepEqual(names, ['Note Tag', 'Note Created By', 'Note Created On', 'Note Due Date', 'Task Status', 'Recipient', 'GMS', 'GMO', 'PO', 'PAO']);
});

test('a database without the task columns still opens and keeps its notes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-notes-'));
  const path = join(dir, 'old.db');
  try {
    const db = new DatabaseSync(path);
    db.exec(`CREATE TABLE recipient_note (id INTEGER PRIMARY KEY AUTOINCREMENT, uei TEXT NOT NULL, note TEXT NOT NULL, tag TEXT NOT NULL DEFAULT '', created_by TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
      INSERT INTO recipient_note (uei, note, created_at) VALUES ('UEI1', 'old note', '2026-09-01T00:00:00.000Z')`);
    db.close();
    const store = new ContactStore(path);
    const [row] = store.listGrantNoteRows();
    store.db.close();
    assert.deepEqual([row.text, row.taskDue, row.taskStatus], ['old note', '', '']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
