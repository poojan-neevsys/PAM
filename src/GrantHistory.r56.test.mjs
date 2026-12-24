import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { EVENT_TYPE_SENT_EMAIL } from '../dist/contactStore.js';
import { ActivityEventCard } from '../dist/GrantDetailRightRail.js';
import { GrantHistoryCard, grantHistoryView } from '../dist/GrantHistory.js';
import { ContactsByGrant } from '../dist/contactsByGrant/page.js';

function event(i, overrides = {}) {
  const day = String(27 - i).padStart(2, '0');
  return {
    grantId: 1,
    createdAt: `2026-10-${day} 06:00:00`,
    eventTypeId: 1,
    eventType: 'Update',
    user: `User ${i}`,
    field: '',
    oldValue: '',
    newValue: `Event ${i}`,
    comment: '',
    emailId: 0,
    ...overrides,
  };
}

test('History tab excludes summary, Last Updated, payment alerts, and the right rail', () => {
  const html = renderToStaticMarkup(createElement(ContactsByGrant, {
    detail: true,
    tab: 'history',
    selected: { id: 1, fain: 'F-1', grantProgram: 'Program', programOffice: 'Office' },
    selectedUpdatedAt: '2026-10-27',
    paymentRequestAlerts: ['alert'],
    history: {},
    renderers: {
      history: () => createElement('div', null, 'History card'),
      paymentAlerts: () => createElement('div', null, 'Payment alert sentinel'),
      summary: () => createElement('div', null, 'Summary sentinel'),
      rail: () => createElement('div', null, 'Right rail sentinel'),
    },
  }));
  assert.match(html, /History card/);
  assert.doesNotMatch(html, /Last Updated|Summary sentinel|Right rail sentinel|Payment alert sentinel/);
});

test('History page contains at most five grey-card events with user, date/time, and event text', () => {
  const view = grantHistoryView(1, new URLSearchParams(), Array.from({ length: 7 }, (_, i) => event(i)));
  assert.equal(view.entries.length, 5);
  const html = renderToStaticMarkup(createElement(GrantHistoryCard, { view }));
  assert.match(html, /User 0/);
  assert.match(html, /Oct 27, 2026 2:00 AM/);
  assert.match(html, /Event 0/);
  assert.match(html, /1 - 5 of 7/);
  assert.equal((html.match(/background:#f2f2f2/g) ?? []).length, 5);
});

test('History order and filters persist through pagination, and filter controls do not submit stale duplicates', () => {
  const query = new URLSearchParams({
    tab: 'history',
    feedOrder: 'oldest',
    start: '2026-10-01',
    end: '2026-10-31',
    eventType: 'Update',
    page: '2',
  });
  const view = grantHistoryView(1, query, Array.from({ length: 12 }, (_, i) => event(i)));
  assert.deepEqual(view.entries.map((e) => e.newValue), ['Event 6', 'Event 5', 'Event 4', 'Event 3', 'Event 2']);
  const html = renderToStaticMarkup(createElement(GrantHistoryCard, { view }));
  const nextHref = html.match(/href="([^"]*page=3[^"]*)"/)?.[1];
  const previousHref = html.match(/href="([^"]*page=1[^"]*)"/)?.[1];
  for (const href of [nextHref, previousHref]) {
    assert.ok(href);
    const url = new URL(href.replaceAll('&amp;', '&'), 'http://example.test');
    assert.equal(url.searchParams.get('feedOrder'), 'oldest');
    assert.equal(url.searchParams.get('start'), '2026-10-01');
    assert.equal(url.searchParams.get('end'), '2026-10-31');
    assert.equal(url.searchParams.get('eventType'), 'Update');
  }
  const filterForm = html.match(/<form[^>]*aria-label="History filters"[^>]*>[\s\S]*?<\/form>/)?.[0];
  assert.ok(filterForm);
  for (const name of ['start', 'end', 'eventType']) {
    assert.equal((filterForm.match(new RegExp(`name="${name}"`, 'g')) ?? []).length, 1);
  }
});

test('sent-email History events retain a View Email link', () => {
  const html = renderToStaticMarkup(createElement(ActivityEventCard, {
    entry: event(0, { eventTypeId: EVENT_TYPE_SENT_EMAIL, emailId: 42 }),
  }));
  assert.match(html, /href="\/sent-emails\/42"[^>]*>View Email<\/a>/);
});
