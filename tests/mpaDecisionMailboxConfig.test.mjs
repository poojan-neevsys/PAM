import test from 'node:test';
import assert from 'node:assert/strict';
import { readMpaDecisionMailboxDirectory } from '../dist/mpaMailboxListener.js';

test('decision mailbox directory defaults to empty when not configured', () => {
  assert.equal(readMpaDecisionMailboxDirectory({}), '');
});

test('decision mailbox directory trims configured values', () => {
  assert.equal(
    readMpaDecisionMailboxDirectory({ PAM_MPA_DECISION_MAILBOX_DIR: '  /mail/decisions  ' }),
    '/mail/decisions'
  );
});
