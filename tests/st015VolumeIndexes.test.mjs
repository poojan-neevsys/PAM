import assert from 'node:assert/strict';
import test from 'node:test';
import { ContactStore } from '../src/contactStore.ts';

test('volume index installation issues idempotent indexes for grant and history lookups', () => {
  const statements = [];
  const store = Object.create(ContactStore.prototype);
  store.db = { exec: (sql) => statements.push(sql) };

  store.installVolumeIndexes();

  assert.equal(statements.length, 16);
  assert.ok(statements.every((sql) => sql.startsWith('CREATE INDEX IF NOT EXISTS ')));
  assert.ok(statements.some((sql) => sql.includes('grant_pms_fco_line (grant_id)')));
  assert.ok(statements.some((sql) => sql.includes('grant_paa (grant_id)')));
  assert.ok(statements.some((sql) => sql.includes('event_log (record_type, record_id)')));
  assert.ok(statements.some((sql) => sql.includes('grant_history (grant_id)')));
});
