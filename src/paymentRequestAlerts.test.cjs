const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, 'paymentRequestAlerts.ts'), 'utf8');
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
});
const mod = { exports: {} };
new Function('exports', 'require', 'module', outputText)(mod.exports, require, mod);
const { statusBanners } = mod.exports;

const now = new Date('2025-03-10T16:00:00Z'); // Monday, noon Eastern.

test('shows the needs-routing banner for an undecided request', () => {
  assert.deepEqual(statusBanners({ status: 'Needs Routing', decision: '', dueAt: '' }, now), [
    {
      tone: 'yellow',
      text: 'Payment Request needs routing. Update the routing information to add all necessary information to route the request properly.',
    },
  ]);
});

test('shows the business-day count for a future weekday due date', () => {
  assert.deepEqual(statusBanners({ status: 'Open', decision: '', dueAt: '2025-03-14T20:00:00-04:00' }, now), [
    { tone: 'blue', text: 'Approval due in 4 business days.' },
  ]);
});

test('shows the due-today banner for a due date on the current Eastern calendar day', () => {
  assert.deepEqual(statusBanners({ status: 'Open', decision: '', dueAt: '2025-03-10T20:00:00-04:00' }, now), [
    { tone: 'yellow', text: 'Approval due today.' },
  ]);
});

test('shows the overdue banner after the due instant', () => {
  assert.deepEqual(statusBanners({ status: 'Open', decision: '', dueAt: '2025-03-10T15:59:00Z' }, now), [
    {
      tone: 'red',
      text: 'Approval is overdue (as per three business day rule by 8 PM ET). Please cancel this request and follow up with the Requestor to resubmit if necessary.',
    },
  ]);
});

test('does not show status banners for a decided request', () => {
  assert.deepEqual(statusBanners({ status: 'Open', decision: 'Approved', dueAt: '2025-03-09T20:00:00Z' }, now), []);
});
