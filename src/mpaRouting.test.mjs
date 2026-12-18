import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { uniqueEmails, selectAssignmentRecipients } = require('../dist/mpaRouting.js');

test('uniqueEmails trims addresses and deduplicates without regard to case', () => {
  assert.deepEqual(uniqueEmails([' owner@example.com ', 'OWNER@example.com', '', 'second@example.com']), [
    'owner@example.com',
    'second@example.com',
  ]);
});

test('selectAssignmentRecipients emails all owners after a document change', () => {
  assert.deepEqual(
    selectAssignmentRecipients(
      { owners: ['old@example.com'], documentNumber: 'DOC-1' },
      { owners: ['old@example.com', 'new@example.com'], documentNumber: 'DOC-2' },
    ),
    ['old@example.com', 'new@example.com'],
  );
});

test('selectAssignmentRecipients emails only added owners when the document is unchanged', () => {
  assert.deepEqual(
    selectAssignmentRecipients(
      { owners: ['old@example.com'], documentNumber: 'DOC-1' },
      { owners: ['OLD@example.com', 'new@example.com'], documentNumber: 'DOC-1' },
    ),
    ['new@example.com'],
  );
});
