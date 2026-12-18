import assert from 'node:assert/strict';
import test from 'node:test';
import layout from '../dist/layout.js';

let context = { path: '/', userName: '', groups: [] };
layout.setNavContextSource(() => context);

function navFor(groups, path = '/') {
  context = { path, userName: '', groups };
  return layout.topNav(path);
}

test('Reports menu links to every report entry with a page href', () => {
  const html = navFor([], '/reports');
  assert.ok(layout.REPORT_MENU_ITEMS.length > 0);
  for (const item of layout.REPORT_MENU_ITEMS) {
    assert.equal(typeof item.href, 'string', `${item.label} should link to its page`);
    assert.ok(html.includes(`<a href="${item.href}"`), `${item.label} link should be rendered`);
  }
});

test('Payment Review Inboxes is shown to permitted groups and hidden from other groups', () => {
  const permitted = navFor([layout.FEATURE_MPA_ROUTING_GROUP]);
  assert.ok(permitted.includes('<a href="/payment-review-inboxes"'));

  const denied = navFor([]);
  assert.ok(!denied.includes('href="/payment-review-inboxes"'));
});

test('Combined Metrics is shown to both metrics feature groups', () => {
  for (const group of [layout.COMBINED_METRICS_ALERTS_GROUP, layout.COMBINED_METRICS_USERS_GROUP]) {
    const html = navFor([group]);
    assert.ok(html.includes('<a href="/combined-metrics"'), `${group} should see Combined Metrics`);
  }
});
