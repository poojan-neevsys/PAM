import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const layout = readFileSync(new URL('../src/layout.ts', import.meta.url), 'utf8');
const report = readFileSync(new URL('../src/PaymentRequestAlertsReportView.tsx', import.meta.url), 'utf8');

test('payment request alerts place the main report and summary in the specified columns', () => {
  assert.match(report, /className="report-cols"/);
  assert.match(report, /className="report-main"/);
  assert.match(report, /className="report-side"/);
  assert.match(layout, /\.report-cols\{display:flex;gap:12px;align-items:flex-start;width:100%\}/);
  assert.match(layout, /\.report-main\{flex:73 1 0;min-width:0\}/);
  assert.match(layout, /\.report-side\{flex:26 1 0;min-width:0\}/);
});
