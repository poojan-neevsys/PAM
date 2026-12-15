import { test } from 'node:test';
import assert from 'node:assert/strict';
import listener from '../dist/mpaMailboxListener.js';

const { readMpaMailboxSettings } = listener;

test('mailbox settings default to a 60-second poll interval', () => {
  assert.deepEqual(
    readMpaMailboxSettings({ PAM_MPA_MAILBOX_DIR: '/mailbox' }),
    { directory: '/mailbox', pollSeconds: 60 }
  );
});

test('mailbox settings accept the 120-second maximum and reject intervals outside the allowed range', () => {
  assert.equal(
    readMpaMailboxSettings({ PAM_MPA_MAILBOX_DIR: '/mailbox', PAM_MPA_MAILBOX_POLL_SECONDS: '120' }).pollSeconds,
    120
  );
  assert.throws(
    () => readMpaMailboxSettings({ PAM_MPA_MAILBOX_DIR: '/mailbox', PAM_MPA_MAILBOX_POLL_SECONDS: '121' }),
    /poll interval/
  );
  assert.throws(
    () => readMpaMailboxSettings({ PAM_MPA_MAILBOX_DIR: '/mailbox', PAM_MPA_MAILBOX_POLL_SECONDS: '0' }),
    /poll interval/
  );
});
