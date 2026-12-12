import test from 'node:test';
import assert from 'node:assert/strict';
import { parseUpstreamGrant } from '../dist/upstreamGrantSource.js';

test('parseUpstreamGrant maps a valid grant and defaults missing assignments to an empty list', () => {
  const grant = parseUpstreamGrant({
    fain: ' FAIN-1 ',
    status: 'Active',
    recipient: 'Recipient',
    region: 'Region',
    grantProgram: 'Program',
    programOffice: 'Office',
    gsModule: 'Module',
  });

  assert.equal(grant.fain, 'FAIN-1');
  assert.equal(grant.status, 'Active');
  assert.deepEqual(grant.assignments, []);
});

test('parseUpstreamGrant rejects a non-object assignment', () => {
  assert.throws(
    () => parseUpstreamGrant({ fain: 'FAIN-1', assignments: [null] }),
    { message: 'Upstream grant response is invalid.' }
  );
});
