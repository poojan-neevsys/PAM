const test = require('node:test');
const assert = require('node:assert/strict');
const { queueExportTable } = require('../dist/PaymentRequestsQueue.js');

const row = {
  requestNumber: 'PR-1',
  alert: 'Routing alert',
  alertTags: ['Due soon'],
  fain: 'FAIN-1',
  fainValues: ['FAIN-1', 'FAIN-2'],
  recipient: 'Recipient A',
  recipientValues: ['Recipient A'],
  receivedDate: '2024-01-02',
  dueDate: '2024-01-03',
  owners: 'Owner A',
  decision: 'Approved',
  decisionBy: 'Reviewer A',
  decisionOn: '2024-01-04',
};

test('queue export table includes the active grid headers and displayed row values', () => {
  const table = queueExportTable([row], false);
  assert.deepEqual(table[0], [
    'Request ID', 'Alerts', 'FAIN', 'Recipient', 'Received Date', 'Due Date', 'Owner(s)',
  ]);
  assert.deepEqual(table[1], [
    'PR-1',
    'Routing alert, Due soon',
    'FAIN-1, FAIN-2',
    'Recipient A',
    '01/02/2024 12:00 AM ET',
    '01/03/2024 12:00 AM ET',
    'Owner A',
  ]);
});

test('archive queue export includes its decision columns and values', () => {
  const table = queueExportTable([row], true);
  assert.deepEqual(table[0].slice(-3), ['Decision', 'Decision By', 'Decision On']);
  assert.deepEqual(table[1].slice(-3), [
    'Approved',
    'Reviewer A',
    '01/04/2024 12:00 AM ET',
  ]);
});
