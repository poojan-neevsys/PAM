import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

function loadQueueModule() {
  return require('../dist/PaymentRequestsQueue.js');
}

test('queue exposes the four required tabs and a card title for each', () => {
  const { QUEUE_TABS, QUEUE_CARD_TITLES } = loadQueueModule();
  assert.deepEqual(QUEUE_TABS.map(({ key, label }) => ({ key, label })), [
    { key: 'active', label: 'Active' },
    { key: 'needsRouting', label: 'Needs Routing' },
    { key: 'overdue', label: 'Overdue' },
    { key: 'archive', label: 'Archive' },
  ]);
  assert.deepEqual(QUEUE_TABS.map(({ key }) => QUEUE_CARD_TITLES[key]), [
    'Active Payment Requests',
    'Needs Routing Payment Requests',
    'Overdue Payment Requests',
    'Archive Payment Requests',
  ]);
});
