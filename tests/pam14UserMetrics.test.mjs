import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { UserMetricsPage } from '../dist/UserMetricsPage.js';
import { lastSuccessfulSignInByUser, parseUserMetricsTab } from '../dist/userMetrics.js';

const data = {
  range: { start: '2026-12-01', end: '2026-12-31', days: [] },
  accountBars: [],
  accounts: [{
    username: 'ada@example.com',
    status: 'active',
    portfolioGroups: ['investments', 'grants'],
    roleGroups: [],
    allGroups: ['investments', 'ADMINISTRATORS'],
  }],
  daily: [],
  monthly: [],
  activity: [],
  logins: [{
    event: 'sign_in',
    result: 'success',
    userEmail: 'ada@example.com',
    occurredAt: '2026-12-16T20:17:00.000Z',
  }],
};

function htmlFor(tab = 'accounts') {
  return renderToStaticMarkup(createElement(UserMetricsPage, {
    data,
    tab,
    path: '/user-metrics',
  }));
}

function sectionCards(html) {
  return [...html.matchAll(/<section\b[^>]*class="card"[^>]*>/g)].length;
}

test('User Metrics starts with tabs, and Accounts is the default tab', () => {
  assert.equal(parseUserMetricsTab(null), 'accounts');
  const html = htmlFor();
  assert.match(html, /<main>\s*<nav/);
  assert.doesNotMatch(html, /<h1\b/);
  const accounts = html.indexOf('User Accounts');
  const logins = html.indexOf('User Logins');
  const activity = html.indexOf('User Activity');
  assert.ok(accounts >= 0 && accounts < logins && logins < activity);
});

test('Accounts, Logins, and Activity each render their titled card', () => {
  for (const [tab, title] of [
    ['accounts', 'User Accounts'],
    ['logins', 'User Logins'],
    ['activity', 'User Activity'],
  ]) {
    const html = htmlFor(tab);
    assert.equal(sectionCards(html), 1);
    assert.match(html, new RegExp(`<h2[^>]*>${title}</h2>`));
  }
});

test('Accounts exposes search, active status, export, saved filters, and refresh controls', () => {
  const html = htmlFor();
  assert.match(html, /type="search"/);
  assert.match(html, /<button[^>]*>SEARCH<\/button>/);
  assert.match(html, /<option[^>]*value="active"[^>]*selected[^>]*>Active<\/option>/);
  assert.match(html, /Export/i);
  assert.match(html, /Saved filters/i);
  assert.match(html, /Refresh/i);
});

test('Accounts renders the linked username, last login, and requested columns', () => {
  const html = htmlFor();
  for (const heading of ['Username', 'Status', 'Last Login Date &amp; Time', 'Portfolio Groups', 'Role Groups', 'All Groups']) {
    assert.ok(html.includes(heading), `missing column ${heading}`);
  }
  assert.match(html, /<a[^>]*text-decoration:underline dotted[^>]*>ada@example\.com<\/a>/);
  assert.match(html, /12\/16\/2026/);
  assert.match(html, /EST/);
});

test('Groups are uppercase, line-separated, and empty groups show a dash', () => {
  const html = htmlFor();
  assert.match(html, /INVESTMENTS/);
  assert.match(html, /GRANTS/);
  assert.match(html, /ADMINISTRATORS/);
  assert.match(html, /<span style="display:block">INVESTMENTS<\/span>/);
  assert.match(html, /–/);
});

test('last successful sign-in is selected case-insensitively and ignores failed events', () => {
  const last = lastSuccessfulSignInByUser([
    { event: 'sign_in', result: 'success', userEmail: ' ADA@example.com ', occurredAt: '2026-12-15T12:00:00.000Z' },
    { event: 'sign_in', result: 'failed', userEmail: 'ada@example.com', occurredAt: '2026-12-17T12:00:00.000Z' },
    { event: 'sign_in', result: 'success', userEmail: 'ada@example.com', occurredAt: '2026-12-16T12:00:00.000Z' },
  ]);
  assert.equal(last.get('ada@example.com'), '2026-12-16T12:00:00.000Z');
  assert.equal(last.size, 1);
});
