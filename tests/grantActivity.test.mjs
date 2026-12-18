import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore, grantRecordId } from '../dist/contactStore.js';

test('grant activity includes supported grant keys and orders events by timestamp newest first', () => {
  const store = new ContactStore(':memory:');
  try {
    const insert = store.db.prepare(`
      INSERT INTO event_log
        (record_type, record_id, event_type_id, event_type, user_name, created_at, email_id)
      VALUES ('grant', ?, 20, ?, 'Reviewer', ?, 0)
    `);
    insert.run('1', 'Legacy-key event', '2025-01-02T00:00:00.000Z');
    insert.run(grantRecordId(1), 'Newer event', '2025-01-03T00:00:00.000Z');
    insert.run(grantRecordId(1), 'Older event inserted last', '2025-01-01T00:00:00.000Z');

    const activity = store.listGrantActivity(1, 10).map((event) => event.eventType);
    assert.deepEqual(activity, ['Newer event', 'Legacy-key event', 'Older event inserted last']);
  } finally {
    store.close();
  }
});
