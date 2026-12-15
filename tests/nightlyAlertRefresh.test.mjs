import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const { ALERT_RULES } = require('../dist/nightlyAlertRefresh.js');

function rule(code) {
  const found = ALERT_RULES.find((item) => item.code === code);
  assert.ok(found, `expected rule ${code} to exist`);
  return found;
}

function mockDb(rows) {
  return {
    prepare() {
      return { all: () => rows };
    },
  };
}

test('closed grant rule maps each matching row to a grant candidate', () => {
  const candidates = rule('CLOSED_GRANT').evaluate(mockDb([{ fain: 'F-001' }]));
  assert.deepEqual(candidates, [{ subjectKey: 'F-001', grantFain: 'F-001' }]);
});

test('active grant without GMS rule maps each matching row to a grant candidate', () => {
  const candidates = rule('ACTIVE_GRANT_NO_GMS').evaluate(mockDb([{ fain: 'F-002' }]));
  assert.deepEqual(candidates, [{ subjectKey: 'F-002', grantFain: 'F-002' }]);
});

test('recipient rule maps each matching row to a recipient candidate', () => {
  const candidates = rule('RECIPIENT_CLOSED_GRANT').evaluate(mockDb([{ recipient: 'Recipient A' }]));
  assert.deepEqual(candidates, [{ subjectKey: 'Recipient A', grantFain: null }]);
});
