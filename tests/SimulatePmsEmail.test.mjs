import test from 'node:test';
import assert from 'node:assert/strict';
import { simulationPresets } from '../dist/SimulatePmsEmail.js';

test('AC1: simulation presets provide the requested document, reason, and amount details', () => {
  const presets = simulationPresets({
    inReview: 'DOC-REVIEW',
    returnOfFunds: 'DOC-RETURN',
    twoGrants: 'DOC-TWO-GRANTS',
  });

  assert.match(presets['In Review'].body, /DOC-REVIEW/);
  assert.match(presets['In Review'].body, /Expired Payment/);
  assert.match(presets['In Review'].body, /\$1000\.00/);

  assert.doesNotMatch(presets['Needs Routing'].body, /Document number:/);

  assert.match(presets['Return of Funds'].body, /DOC-RETURN/);
  assert.match(presets['Return of Funds'].body, /Return of Funds/);
  assert.match(presets['Return of Funds'].body, /\$1000\.00/);

  assert.match(presets['Two grants'].body, /DOC-TWO-GRANTS/);
  assert.deepEqual(presets.Custom, { subject: '', body: '' });
});
