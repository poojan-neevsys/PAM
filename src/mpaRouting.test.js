import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchMissingGrant } from '../dist/mpaRouting.js';

test('fetchMissingGrant requests a trimmed document number when no PAM grant is found', async () => {
  const db = {
    prepare() {
      return { get: () => undefined };
    },
  };
  const grant = {
    fain: 'FAIN-1',
    status: 'Active',
    recipient: 'Recipient',
    region: 'Region',
    grantProgram: 'Program',
    programOffice: 'Office',
    gsModule: 'Module',
    assignments: [],
  };
  const requested = [];
  const source = {
    async findGrantByDocumentNumber(documentNumber) {
      requested.push(documentNumber);
      return grant;
    },
  };

  const result = await fetchMissingGrant(db, '  DOC-1  ', source);

  assert.deepEqual(requested, ['DOC-1']);
  assert.equal(result, grant);
});

test('fetchMissingGrant does not query Upstream for a blank document number', async () => {
  const source = {
    async findGrantByDocumentNumber() {
      assert.fail('Upstream should not be called for a blank document number');
    },
  };

  const result = await fetchMissingGrant({}, '  ', source);

  assert.equal(result, null);
});
