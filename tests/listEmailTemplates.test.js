import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../src/contactStore.ts';

function makeStore() {
  const store = new ContactStore(':memory:');
  const insertTemplate = store.db.prepare(
    'INSERT INTO gmpa_email_template (id, name, alert_type, active) VALUES (?, ?, ?, ?)'
  );
  for (const row of [
    [1, 'UEI Expiring in 30 Days', 'UEI Exp 30 Days', 0],
    [2, 'UEI Expiring in # of Days', 'UEI Exp 60 Days', 0],
    [3, 'UEI 30 Day Reminder', 'unrelated', 1],
    [4, 'UEI 60 Day Reminder', 'unrelated', 1],
    [5, 'UEI Expired Reminder', 'unrelated', 1],
    [6, 'SF-425 Submission Overdue', 'unrelated', 1],
    [7, 'No Drawdown', 'unrelated', 1],
    [8, 'Full Drawdown', 'unrelated', 1],
    [9, 'Custom Email', 'always', 1],
  ]) {
    insertTemplate.run(...row);
  }
  return store;
}

test('offers active templates matching the record alerts and always offers Custom Email', (t) => {
  const store = makeStore();
  t.after(() => store.db.close());
  const insertAlert = store.db.prepare(
    'INSERT INTO grant_alert (grant_id, alert_type, active) VALUES (?, ?, 1)'
  );
  for (const alert of [
    'UEI Exp 30 Days',
    'UEI Exp 60 Days',
    'UEI Expired',
    'SF-425 Delinquent',
    'Delinquent 14+ Days',
    'No Drawdown - 30 Days',
    'Full Drawdown 120 Days',
  ]) {
    insertAlert.run(42, alert);
  }

  const ids = store.listEmailTemplates(42).map((template) => template.id).sort((a, b) => a - b);
  assert.deepEqual(ids, [3, 4, 5, 6, 7, 8, 9]);
});

test('offers Custom Email even when the record has no alerts', (t) => {
  const store = makeStore();
  t.after(() => store.db.close());

  assert.deepEqual(
    store.listEmailTemplates(42).map((template) => template.id),
    [9]
  );
});
