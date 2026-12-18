import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { ContactStore, EVENT_TYPE_SENT_EMAIL, grantRecordId } from '../dist/contactStore.js';

test('listRecipientActivity includes recipient emails and UEI events for that recipient’s grants', async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'pam-recipient-activity-'));
  const store = new ContactStore(path.join(dir, 'pam.db'));
  try {
    const grant = store.db.prepare('INSERT INTO grant_record (fain, status, recipient) VALUES (?, ?, ?)').run('F-1', 'O', 'Recipient A');
    const grantId = Number(grant.lastInsertRowid);
    store.recordEvent({
      recordType: 'recipient',
      recordId: 'Recipient A',
      eventTypeId: EVENT_TYPE_SENT_EMAIL,
      eventType: 'Sent Email',
    });
    store.recordEvent({
      recordType: 'grant',
      recordId: grantRecordId(grantId),
      eventTypeId: 20,
      eventType: 'UEI Expiration Changed',
    });
    store.recordEvent({
      recordType: 'grant',
      recordId: grantRecordId(grantId),
      eventTypeId: 21,
      eventType: 'Grant Status Changed',
    });
    store.recordEvent({
      recordType: 'recipient',
      recordId: 'Recipient A',
      eventTypeId: 2,
      eventType: 'Edit Note',
    });

    const events = store.listRecipientActivity('Recipient A').map((e) => ({
      recordType: e.recordType,
      eventType: e.eventType,
    }));
    assert.deepEqual(events, [
      { recordType: 'grant', eventType: 'UEI Expiration Changed' },
      { recordType: 'recipient', eventType: 'Sent Email' },
    ]);
  } finally {
    store.close();
    await rm(dir, { recursive: true, force: true });
  }
});
