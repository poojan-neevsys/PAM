const assert = require('node:assert/strict');
const test = require('node:test');
const { PAYMENT_APPROVAL_GROUP, setNavContextSource, topNav } = require('../dist/layout.js');

test('Payment Requests is omitted from the Home menu for users outside the feature group', () => {
  setNavContextSource(() => ({ path: '/home', userName: 'A User', groups: [] }));
  assert.doesNotMatch(topNav('/home'), />Payment Requests</);
});

test('Payment Requests is shown and selected for members of the feature group', () => {
  setNavContextSource(() => ({ path: '/payment-requests', userName: 'A User', groups: [PAYMENT_APPROVAL_GROUP] }));
  const nav = topNav('/home');
  assert.match(nav, />Payment Requests</);
  assert.match(nav, /href="\/payment-requests" aria-current="page"/);
});
