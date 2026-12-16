import test from 'node:test';
import assert from 'node:assert/strict';
import { upstreamWritebackEnabled, writebackIfEnabled } from '../src/upstreamWriteback.ts';

test('upstream writeback switch is off unless explicitly true', () => {
  assert.equal(upstreamWritebackEnabled({}), false);
  assert.equal(upstreamWritebackEnabled({ PAM_UPSTREAM_WRITEBACK_ENABLED: 'false' }), false);
  assert.equal(upstreamWritebackEnabled({ PAM_UPSTREAM_WRITEBACK_ENABLED: ' TRUE ' }), true);
});

test('writebackIfEnabled does not call Upstream or log when disabled', async () => {
  let calls = 0;
  let logs = 0;
  const result = await writebackIfEnabled(
    false,
    async () => { calls += 1; },
    { grantId: 1, fain: 'F1', assignments: [] },
    () => { logs += 1; }
  );
  assert.equal(result, false);
  assert.equal(calls, 0);
  assert.equal(logs, 0);
});

test('writebackIfEnabled invokes Upstream when enabled', async () => {
  let calls = 0;
  const result = await writebackIfEnabled(
    true,
    async () => { calls += 1; },
    { grantId: 1, fain: 'F1', assignments: [] },
    () => {}
  );
  assert.equal(result, true);
  assert.equal(calls, 1);
});
