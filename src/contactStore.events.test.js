import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

function withStore(fn) {
  const store = new ContactStore(':memory:');
  try {
    fn(store);
  } finally {
    store.db.close();
  }
}

test('recordEvent stores event fields and defaults an empty user to System', () => {
  withStore((store) => {
    store.recordEvent({
      recordType: 'grant',
      recordId: 'g-1',
      eventTypeId: 20,
      eventType: 'Grant Start Date',
      user: '  ',
      oldValue: '2026-01-01',
      newValue: '2026-02-01',
      comment: 'Updated start date',
    });

    const [event] = store.listEvents('grant', 'g-1', []);
    assert.deepEqual(
      {
        recordType: event.recordType,
        recordId: event.recordId,
        eventTypeId: event.eventTypeId,
        eventType: event.eventType,
        user: event.user,
        oldValue: event.oldValue,
        newValue: event.newValue,
        comment: event.comment,
      },
      {
        recordType: 'grant',
        recordId: 'g-1',
        eventTypeId: 20,
        eventType: 'Grant Start Date',
        user: 'System',
        oldValue: '2026-01-01',
        newValue: '2026-02-01',
        comment: 'Updated start date',
      }
    );
    assert.ok(!Number.isNaN(Date.parse(event.createdAt)));
  });
});

test('listEvents excludes configured grant and recipient types but retains payment request types', () => {
  withStore((store) => {
    store.recordEvent({ recordType: 'grant', recordId: 'g-1', eventTypeId: 1, eventType: 'Hidden grant event' });
    store.recordEvent({ recordType: 'grant', recordId: 'g-1', eventTypeId: 4, eventType: 'Visible grant event' });
    store.recordEvent({ recordType: 'recipient', recordId: 'r-1', eventTypeId: 6, eventType: 'Hidden recipient event' });
    store.recordEvent({ recordType: 'recipient', recordId: 'r-1', eventTypeId: 4, eventType: 'Visible recipient event' });
    store.recordEvent({ recordType: 'paymentRequest', recordId: 'p-1', eventTypeId: 1, eventType: 'Payment request event' });

    assert.deepEqual(store.listEvents('grant', 'g-1').map((event) => event.eventType), ['Visible grant event']);
    assert.deepEqual(store.listEvents('recipient', 'r-1').map((event) => event.eventType), ['Visible recipient event']);
    assert.deepEqual(store.listEvents('paymentRequest', 'p-1').map((event) => event.eventType), ['Payment request event']);
  });
});
