import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const { recipientGridRows } = createRequire(import.meta.url)('../dist/recipientGrid.js');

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
