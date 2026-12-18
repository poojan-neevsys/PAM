const test = require('node:test');
const assert = require('node:assert/strict');

const { sortAlertsByDisplayOrder, gridAlertStyle } = require('../dist/PaymentRequestsQueue.js');

test('sortAlertsByDisplayOrder orders known alerts and leaves the input unchanged', () => {
  const alerts = ['No GMS', 'PmtReq Overdue', 'New Recipient'];
  assert.deepEqual(sortAlertsByDisplayOrder(alerts), ['New Recipient', 'PmtReq Overdue', 'No GMS']);
  assert.deepEqual(alerts, ['No GMS', 'PmtReq Overdue', 'New Recipient']);
});

test('sortAlertsByDisplayOrder preserves relative order for unlisted alerts', () => {
  assert.deepEqual(
    sortAlertsByDisplayOrder(['Other B', 'No GMS', 'Other A']),
    ['No GMS', 'Other B', 'Other A'],
  );
});

test('gridAlertStyle returns the defined alert colors and blue for the default', () => {
  assert.deepEqual({ ...gridAlertStyle('PmtReq Overdue') }, { background: '#F4E3DB', color: '#B50909' });
  assert.deepEqual({ ...gridAlertStyle('Closeout Ready') }, { background: '#ECF3EC', color: '#005C0F' });
  assert.deepEqual({ ...gridAlertStyle('Unlisted alert') }, { background: '#E7F6F8', color: '#2E6276' });
});
