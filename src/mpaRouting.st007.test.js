const test = require('node:test');
const assert = require('node:assert/strict');
const { computeOwnerEmails } = require('../dist/mpaRouting.js');

test('computeOwnerEmails includes only active primary GMS/GMO assignments from allowed sources and deduplicates addresses', () => {
  const assignments = [
    { role: 'GMS', email: ' owner@example.gov ', startDate: '2025-01-01', endDate: '2025-12-31', primary: true, source: 'GMM User Primary Assignment' },
    { role: 'GMO', email: 'OWNER@example.gov', startDate: '2025-01-01', endDate: '2025-12-31', primary: true, source: 'PAM' },
    { role: 'GMS', email: 'wrong-source@example.gov', startDate: '2025-01-01', endDate: '2025-12-31', primary: true, source: 'Other' },
    { role: 'GMO', email: 'inactive@example.gov', startDate: '2024-01-01', endDate: '2024-12-31', primary: true, source: 'PAM' },
    { role: 'GMS', email: 'nonprimary@example.gov', startDate: '2025-01-01', endDate: '2025-12-31', primary: false, source: 'PAM' },
  ];

  const owners = computeOwnerEmails(assignments, [' INBOX@example.gov ', 'inbox@example.gov'], '2025-06-15');
  assert.deepEqual(owners, ['owner@example.gov', 'INBOX@example.gov']);
});
