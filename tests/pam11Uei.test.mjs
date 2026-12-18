import assert from 'node:assert/strict';
import test from 'node:test';
import { ContactStore } from '../dist/contactStore.js';

test('UEI changes retain prior values and mark only the latest value current', () => {
  const store = new ContactStore(':memory:');
  try {
    store.db.prepare('INSERT INTO grant_record (fain, status, recipient) VALUES (?, ?, ?)')
      .run('25-TEST-0001', 'ACTIVE', 'Test Recipient');

    assert.equal(store.setGrantUei(1, 'FIRST-UEI', ''), true);
    assert.equal(store.setGrantUei(1, 'SECOND-UEI', ''), true);

    const history = store.listGrantUeis(1).map((row) => ({
      uei: row.uei,
      startDate: row.startDate,
      isCurrent: row.isCurrent,
    }));
    assert.equal(history.length, 2);
    assert.equal(history[0].uei, 'SECOND-UEI');
    assert.equal(history[0].isCurrent, true);
    assert.match(history[0].startDate, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(history[1].uei, 'FIRST-UEI');
    assert.equal(history[1].isCurrent, false);
    assert.equal(store.getGrantUei(1), 'SECOND-UEI');
  } finally {
    store.close();
  }
});
