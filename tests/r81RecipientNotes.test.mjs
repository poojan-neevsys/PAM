import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { RecipientDetailTabs } from '../dist/GrantHistory.js';
import { recipientNotesView, RecipientNotesSection } from '../dist/RecipientDetail.js';
import { AddPamNoteDialog } from '../dist/AddPamNoteDialog.js';

const note = (id, tag, text, createdBy, createdAt) => ({
  id,
  tag,
  text,
  createdBy,
  createdAt,
  taskDueDate: '',
  taskStatus: '',
});

test('AC1: recipient detail tabs appear in the required order', () => {
  const html = renderToStaticMarkup(createElement(RecipientDetailTabs, {
    name: 'Recipient',
    uei: 'UEI-1',
    active: 'notes',
  }));
  const labels = ['Recipient Information', 'Contacts', 'Notes', 'History'];
  const positions = labels.map((label) => html.indexOf(label));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});

test('AC2: newest note is first and its tag, author, and time are rendered', () => {
  const records = [
    note(1, 'Older tag', 'Older note text', 'old.author@example.gov', '2026-01-01T12:00:00.000Z'),
    note(2, 'Newest tag', 'Newest note text', 'new.author@example.gov', '2026-01-02T12:00:00.000Z'),
  ];
  const view = recipientNotesView(records, new URLSearchParams());
  assert.deepEqual(view.notes.map((item) => item.id), [2, 1]);
  const html = renderToStaticMarkup(createElement(RecipientNotesSection, {
    view,
    today: '2026-01-03',
    hiddenFields: { name: 'Recipient', uei: 'UEI-1' },
    path: '/recipient-detail',
  }));
  assert.ok(html.indexOf('Newest note text') < html.indexOf('Older note text'));
  assert.match(html, /Newest tag/);
  assert.match(html, /new\.author@example\.gov/);
  assert.match(html, /2026/);
});

test('AC3: task date control is provided and SAVE is disabled while the note is empty', () => {
  const html = renderToStaticMarkup(createElement(AddPamNoteDialog, {
    recipientName: 'Recipient',
    uei: 'UEI-1',
    closeHref: '/recipient-detail?name=Recipient&tab=notes',
  }));
  assert.match(html, /type="checkbox"[^>]*name="task"/);
  assert.match(html, /id="pn-due"[^>]*type="date"/);
  assert.match(html, /<button\b(?=[^>]*\bdisabled(?:="")?)[^>]*>\s*SAVE\s*<\/button>/);
});

test('AC4: search and user, tag, and inclusive date filters narrow recipient notes', () => {
  const records = [
    note(1, 'Planning', 'Budget review', 'alex@example.gov', '2026-01-01T12:00:00.000Z'),
    note(2, 'Urgent', 'Budget follow-up', 'sam@example.gov', '2026-01-02T12:00:00.000Z'),
    note(3, 'Planning', 'Other subject', 'alex@example.gov', '2026-01-03T12:00:00.000Z'),
  ];
  const view = recipientNotesView(records, new URLSearchParams(
    'q=budget&user=alex&tag=planning&start=2026-01-01&end=2026-01-01',
  ));
  assert.deepEqual(view.notes.map((item) => item.id), [1]);
});
