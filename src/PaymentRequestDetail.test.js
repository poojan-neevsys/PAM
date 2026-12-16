const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(new URL('./PaymentRequestDetail.tsx', `file://${__filename}`), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
    jsx: ts.JsxEmit.ReactJSX,
  },
}).outputText;
const moduleUnderTest = { exports: {} };
vm.runInNewContext(compiled, {
  module: moduleUnderTest,
  exports: moduleUnderTest.exports,
  require(specifier) {
    if (specifier === './PaymentRequestsQueue') return { formatEtDateTime: () => '', sortAlertsByDisplayOrder: (alerts) => alerts };
    // AB#ST-029, criterion 3: the decided-request rule (isDecidedRequest) lives in paymentRequestAlerts; the real one is used.
    if (specifier === './paymentRequestAlerts') return require('../dist/paymentRequestAlerts.js');
    if (specifier === './EmailLink') return { EmailLink: () => null, EmailLinks: () => null };
    if (specifier === './RecordLinks') {
      return { ValueLink: () => null, grantDetailHref: () => '', grantProgramHref: () => '', recipientDetailHref: () => '' };
    }
    if (specifier === 'react/jsx-runtime') return { jsx: () => null, jsxs: () => null, Fragment: Symbol('Fragment') };
    throw new Error(`Unexpected dependency: ${specifier}`);
  },
});
const { requestActions } = moduleUnderTest.exports;
const dueAt = '2030-01-01T12:00:00.000Z';
const beforeDue = Date.parse(dueAt) - 1;
const actions = (state) => Array.from(requestActions({
  status: 'Open', decision: '', requestReason: 'Other', dueAt, nowMs: beforeDue, ...state,
}));

test('offers the Needs Routing actions when not overdue', () => {
  assert.deepEqual(actions({ status: 'Needs Routing' }), ['Update Routing', 'Update Request', 'Cancel']);
});

test('offers decision actions for Open and In Review requests by reason', () => {
  assert.deepEqual(actions({ status: 'Open', requestReason: 'Other' }), ['Approve', 'Reject', 'Update Routing', 'Update Request', 'Cancel']);
  assert.deepEqual(actions({ status: 'In Review', requestReason: 'Other' }), ['Approve', 'Reject', 'Update Routing', 'Update Request', 'Cancel']);
  assert.deepEqual(actions({ status: 'In Review', requestReason: 'Return of Funds' }), ['Confirm Return of Funds', 'Update Routing', 'Update Request', 'Cancel']);
});

// Overdue is "due < now" (BR-MPA-70), the same rule as the server-side check (mpaDecision.isRequestOverdue). The exact due
// instant is open decision D-009 (see paymentRequestAlerts.OPEN_QUESTION_D009), so it is not asserted here.
test('offers only Cancel once past the due time for routed and unrouted requests', () => {
  const pastDue = Date.parse(dueAt) + 1;
  assert.deepEqual(actions({ status: 'Needs Routing', nowMs: pastDue }), ['Cancel']);
  assert.deepEqual(actions({ status: 'In Review', nowMs: pastDue }), ['Cancel']);
});

test('offers no actions for decided or cancelled requests', () => {
  for (const decision of ['Approved', 'Rejected', 'Return of Funds']) {
    assert.deepEqual(actions({ decision }), []);
  }
  assert.deepEqual(actions({ status: 'Cancelled' }), []);
});
