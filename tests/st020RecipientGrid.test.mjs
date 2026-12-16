import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import * as ts from 'typescript';

const source = await readFile(new URL('../src/recipientGrid.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const { recipientGridRows } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

function grant(recipient, alert) {
  return {
    id: recipient,
    recipient,
    uei: `UEI-${recipient}`,
    recipientState: 'California',
    businessType: 'NONPROFIT',
    ueiExpirationDate: '2027-01-01',
    portfolio: 'Portfolio A',
    region: 'Region A',
    grantProgram: 'Program A',
    programOffice: 'Office A',
    alerts: [alert],
    status: 'Active',
  };
}

function filters(alert) {
  return {
    portfolio: [],
    region: [],
    grantProgram: [],
    programOffice: [],
    recipientState: [],
    businessType: [],
    alert: [alert],
  };
}

test('UEI Expiring in 30 Days selection matches the grid label UEI Exp 30 Days', () => {
  const rows = recipientGridRows(
    [grant('recipient-1', 'UEI Exp 30 Days'), grant('recipient-2', 'UEI Exp 60 Days')],
    filters('UEI Expiring in 30 Days'),
    'all',
    '',
    '2026-01-01',
  );

  assert.deepEqual(rows.map((row) => row.name), ['recipient-1']);
});

test('UEI Expired selection matches only expired UEI alerts', () => {
  const rows = recipientGridRows(
    [grant('recipient-1', 'UEI Expired'), grant('recipient-2', 'UEI Exp 30 Days')],
    filters('UEI Expired'),
    'all',
    '',
    '2026-01-01',
  );

  assert.deepEqual(rows.map((row) => row.name), ['recipient-1']);
});
