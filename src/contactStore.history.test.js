import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

test('grant and recipient history omit their excluded event types', () => {
  const store = new ContactStore(':memory:');
  try {
    store.recordEvent({ recordType: 'grant', recordId: 'g-1', eventTypeId: 1, eventType: 'Add Note' });
    store.recordEvent({ recordType: 'grant', recordId: 'g-1', eventTypeId: 13, eventType: 'Excluded grant event' });
    store.recordEvent({ recordType: 'grant', recordId: 'g-1', eventTypeId: 4, eventType: 'Sent Email' });
    store.recordEvent({ recordType: 'recipient', recordId: 'r-1', eventTypeId: 6, eventType: 'Excluded recipient event' });
    store.recordEvent({ recordType: 'recipient', recordId: 'r-1', eventTypeId: 4, eventType: 'Sent Email' });
    store.db.prepare('INSERT INTO grant_history (grant_id, event, created_at) VALUES (?, ?, ?)').run(1, 'PAM Note Added', '2026-01-01T00:00:00.000Z');
    store.db.prepare('INSERT INTO grant_history (grant_id, event, created_at) VALUES (?, ?, ?)').run(1, 'Grantor Assignment Edited', '2026-01-02T00:00:00.000Z');

    assert.deepEqual(store.listGrantHistory(1).map((event) => event.event).sort(), ['Grantor Assignment Edited', 'Sent Email']);
    assert.deepEqual(store.listRecipientHistory('r-1').map((event) => event.event), ['Sent Email']);
  } finally {
    store.db.close();
  }
});
