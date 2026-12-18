import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';
import { ensureAlertSchema } from '../dist/nightlyAlertRefresh.js';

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
  // AB#FIX-02 / FIX-03: active alerts are the GMPA_ALERT rows on the grant's FAIN, named as GMPA_ALERT_TYPE (alertCatalogue.ts).
  store.db.prepare('INSERT INTO grant_record (id, fain, status) VALUES (?, ?, ?)').run(42, 'FAIN-42', 'O');
  ensureAlertSchema(store.db);
  const insertType = store.db.prepare('INSERT INTO GMPA_ALERT_TYPE (CODE, NAME, SUBJECT_KIND) VALUES (?, ?, ?)');
  const insertAlert = store.db.prepare(
    "INSERT INTO GMPA_ALERT (ALERT_TYPE_CODE, SUBJECT_KIND, SUBJECT_KEY, GRANT_FAIN, RAISED_AT) VALUES (?, 'GRANT', 'FAIN-42', 'FAIN-42', '2026-01-02')"
  );
  for (const [code, alert] of [
    ['UEI30', 'UEI Exp 30 Days'],
    ['UEI60', 'UEI Exp 60 Days'],
    ['UEIX', 'UEI Expired'],
    ['SF425', 'SF-425 Delinquent'],
    ['SF425_14', 'SF-425 Delinquent 14+ Days'],
    ['ND90', 'No Draw 90 Days'],
    ['FD120', 'Full Draw 120 Days'],
  ]) {
    insertType.run(code, alert, 'GRANT');
    insertAlert.run(code);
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
