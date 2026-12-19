import assert from 'node:assert/strict';
import test from 'node:test';
import { setNavContextSource, topNav } from '../dist/layout.js';
import { allowedGroups } from '../dist/routes/access.js';

function renderNav(groups, path = '/home') {
  setNavContextSource(() => ({ path, userName: '', groups }));
  return topNav(path);
}

test('AC1: renders the requested top-level menu order without a top-level User Metrics link', (t) => {
  t.after(() => setNavContextSource(() => undefined));
  const html = renderNav(['OGM_TECH_USERS']);
  const positions = [
    html.indexOf('<summary>Home</summary>'),
    html.indexOf('href="/grants"'),
    html.indexOf('href="/recipients"'),
    html.indexOf('href="/contacts-by-grant"'),
    html.indexOf('<summary>Reports</summary>'),
    html.indexOf('<summary>Management</summary>'),
  ];
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
  const management = html.indexOf('<summary>Management</summary>');
  const userMetrics = html.indexOf('href="/user-metrics"');
  assert.ok(userMetrics > management);
  assert.equal((html.match(/href="\/user-metrics"/g) ?? []).length, 1);
});

test('AC2: Management is OGM_TECH_USERS-only and lists the required items', (t) => {
  t.after(() => setNavContextSource(() => undefined));
  const html = renderNav(['OGM_TECH_USERS']);
  for (const href of ['/alert-metrics', '/user-metrics', '/dashboard-metrics', '/payment-review-inboxes']) {
    assert.ok(html.includes(`href="${href}"`), `missing ${href}`);
  }
  assert.ok(renderNav(['ADMINISTRATORS']).includes('<summary>Management</summary>') === false);
  assert.deepEqual(allowedGroups('GET', '/user-metrics'), ['OGM_TECH_USERS']);
});

test('AC3: Administration contains its required links and is available to admin users', (t) => {
  t.after(() => setNavContextSource(() => undefined));
  const html = renderNav(['ADMINISTRATORS']);
  for (const href of ['/admin/email-templates', '/admin/settings', '/admin/data-load', '/admin/users']) {
    assert.ok(html.includes(`href="${href}"`), `missing ${href}`);
  }
  assert.ok(renderNav(['USER_MANAGEMENT']).includes('<summary>Administration</summary>'));
  assert.equal(renderNav(['OGM_TECH_USERS']).includes('<summary>Administration</summary>'), false);
});

test('AC4: linked record pages allow the same ALL_USERS audience as their grids', () => {
  for (const path of ['/grant-programs', '/program-offices', '/portfolios']) {
    assert.deepEqual(allowedGroups('GET', path), ['ALL_USERS']);
  }
});
