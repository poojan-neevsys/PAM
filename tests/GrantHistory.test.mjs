import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterGrantHistory,
  grantHistoryView,
  validateGrantHistoryFilter,
} from '../dist/GrantHistory.js';

function entry(createdAt, eventType = 'Grant Updated') {
  return {
    createdAt,
    eventType,
    eventTypeId: 1,
    emailId: 0,
    user: 'Test User',
    field: '',
    oldValue: '',
    newValue: '',
    comment: '',
  };
}

test('history date range accepts equal dates and rejects an earlier end date', () => {
  assert.equal(
    validateGrantHistoryFilter({ startDate: '2026-05-10', endDate: '2026-05-10', eventType: '' }),
    undefined,
  );
  assert.deepEqual(
    validateGrantHistoryFilter({ startDate: '2026-05-11', endDate: '2026-05-10', eventType: '' }),
    { field: 'endDate', message: 'End date must be on or after start date' },
  );
});

test('history filtering includes both date boundaries and applies event type', () => {
  const entries = [
    entry('2026-05-09T23:00:00.000Z', 'Grant Updated'),
    entry('2026-05-10T10:00:00.000Z', 'Grant Updated'),
    entry('2026-05-11T10:00:00.000Z', 'Sent Email'),
    entry('2026-05-12T10:00:00.000Z', 'Grant Updated'),
  ];
  const result = filterGrantHistory(entries, {
    startDate: '2026-05-10',
    endDate: '2026-05-11',
    eventType: 'Grant Updated',
  });
  assert.deepEqual(result.map((e) => e.createdAt), ['2026-05-10T10:00:00.000Z']);
});

test('invalid history date range shows the validation error and still applies event type', () => {
  const entries = [
    entry('2026-05-10T10:00:00.000Z', 'Grant Updated'),
    entry('2026-05-11T10:00:00.000Z', 'Sent Email'),
  ];
  const view = grantHistoryView(
    7,
    new URLSearchParams('start=2026-05-11&end=2026-05-10&eventType=Sent+Email'),
    entries,
  );
  assert.equal(view.error?.message, 'End date must be on or after start date');
  assert.deepEqual(view.entries.map((e) => e.eventType), ['Sent Email']);
});
