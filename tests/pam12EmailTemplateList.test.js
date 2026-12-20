import test from 'node:test';
import assert from 'node:assert/strict';
import { EmailStore } from '../dist/stores/emails.js';

test('includes Custom Blank with alert-matched templates and excludes unmatched templates', () => {
  const templates = [
    { id: 1, name: 'Matching alert', alertType: 'alert-a', subject: 'Subject', body: 'Body' },
    { id: 2, name: 'Unmatched alert', alertType: 'alert-b', subject: 'Subject', body: 'Body' },
    { id: 9, name: 'Custom Blank', alertType: 'custom', subject: 'Stored subject', body: 'Stored body' },
  ];
  const store = {
    activeAlertRows: () => [{ alert: 'alert-a' }],
    db: { prepare: () => ({ all: () => templates }) },
  };

  const result = EmailStore.prototype.listEmailTemplates.call(store, 42);
  assert.deepEqual(result.map(({ id }) => id), [1, 9]);
});
