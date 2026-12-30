import assert from 'node:assert/strict';
import test from 'node:test';
import {
  canDeleteNote,
  canEditNote,
  canFollowUpNote,
  canToggleTaskNote,
  taskStatusLabel,
} from '../dist/NoteActions.js';

test('AC1: edit is available only to the note author', () => {
  const note = { id: 1, authorId: 'author@example.gov' };
  assert.equal(canEditNote(note, { id: 'author@example.gov' }), true);
  assert.equal(canEditNote(note, { id: 'other@example.gov' }), false);
});

test('AC2: delete eligibility is limited to the author or OGM Tech', () => {
  const note = { id: 1, authorId: 'author@example.gov' };
  assert.equal(canDeleteNote(note, { id: 'author@example.gov' }), true);
  assert.equal(canDeleteNote(note, { id: 'other@example.gov', isOgmTech: true }), true);
  assert.equal(canDeleteNote(note, { id: 'other@example.gov', isOgmTech: false }), false);
});

test('AC3: a reply cannot be followed up again', () => {
  assert.equal(canFollowUpNote({ id: 1, authorId: 'author@example.gov', parentNoteId: null }), true);
  assert.equal(canFollowUpNote({ id: 2, authorId: 'reply@example.gov', parentNoteId: 1 }), false);
});

test('AC4: task status presents one label and non-tasks have no task action', () => {
  assert.equal(canToggleTaskNote({ id: 1, authorId: 'author@example.gov', isTask: true }), true);
  assert.equal(taskStatusLabel({ id: 1, authorId: 'author@example.gov', isTask: true, taskStatus: 'Completed' }), 'Completed');
  assert.equal(taskStatusLabel({ id: 1, authorId: 'author@example.gov', isTask: true, taskStatus: 'Open' }), 'In Progress');
  assert.equal(taskStatusLabel({ id: 2, authorId: 'author@example.gov' }), null);
});
