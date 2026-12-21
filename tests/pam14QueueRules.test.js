const test = require('node:test');
const assert = require('node:assert/strict');
const queue = require('../dist/PaymentRequestsQueue.js');
const alerts = require('../dist/paymentRequestAlerts.js');
const dueTime = require('../dist/mpaRouting/dueTime.js');

function row(overrides = {}) {
  return {
    id: 1,
    requestNumber: 'PA-1',
    alert: '',
    alertTags: [],
    fain: '',
    fainValues: [],
    recipient: '',
    recipientValues: [],
    owners: '',
    portfolio: '',
    region: '',
    grantProgram: '',
    programOffice: '',
    gsModule: '',
    gms: '',
    gmo: '',
    decision: 'Approved',
    decisionBy: '',
    decisionOn: '2024-01-02T12:00:00Z',
    receivedDate: '2024-01-02T12:00:00Z',
    dueDate: '2024-01-05T12:00:00Z',
    ...overrides,
  };
}

test('keyword search matches grant fields and date-range filters include both endpoint days', () => {
  const grantMatch = row({ requestNumber: 'PA-GRANT', grantProgram: 'Community Health' });
  const other = row({ requestNumber: 'PA-OTHER', grantProgram: 'Other' });
  const noKeyword = { ...queue.QUEUE_DEFAULT_FILTERS, keyword: ['community'] };
  assert.deepEqual(queue.applyQueueFilters([grantMatch, other], 'archive', noKeyword).map((r) => r.requestNumber), ['PA-GRANT']);

  const range = {
    ...queue.QUEUE_DEFAULT_FILTERS,
    decisionOnFrom: ['2024-01-02'],
    decisionOnTo: ['2024-01-02'],
  };
  assert.deepEqual(queue.applyQueueFilters([grantMatch, row({ requestNumber: 'PA-OUT', decisionOn: '2024-01-03T12:00:00Z' })], 'archive', range).map((r) => r.requestNumber), ['PA-GRANT']);
});

test('DECISION choices preserve the specified Appian order', () => {
  assert.deepEqual(queue.QUEUE_DECISION_CHOICES, ['Approved', 'Rejected', 'Return of Funds', 'Cancelled']);
});

test('Received Date is the export header and formats the full received timestamp', () => {
  assert.equal(queue.queueExportTable([row({ receivedDate: '2026-08-27T16:20:00Z' })], false)[0][4], 'Received Date');
  assert.equal(queue.formatEtDateTime('2026-08-27T16:20:00Z'), '8/27/2026 12:20 PM');
});

test('Due Soon uses the Eastern weekday and includes Monday 8 PM ET after Friday 7 PM ET', () => {
  const now = new Date('2024-01-13T00:30:00Z'); // Friday 7:30 PM ET; UTC is already Saturday.
  const mondayEightPmEt = '2024-01-16T01:00:00Z';
  assert.equal(alerts.dueSoonWindowEnd(now).toISOString(), `${mondayEightPmEt}.000Z`);
  assert.ok(alerts.paymentRequestAlertTags({ status: 'Open', decision: '', dueAt: mondayEightPmEt }, now).includes(alerts.PMT_REQ_TAGS.dueSoon));
});

test('due-time calculation uses configurable values and their required defaults', () => {
  const received = new Date('2024-01-08T15:00:00Z'); // Monday 10 AM ET.
  assert.equal(dueTime.calculateDueTime(received, { PAM_MPA_DUE_HOUR_ET: '18', PAM_MPA_BUSINESS_DAYS_TO_DUE: '2' }).toISOString(), '2024-01-10T23:00:00.000Z');
  assert.equal(dueTime.calculateDueTime(received, {}).toISOString(), '2024-01-12T01:00:00.000Z');
});
