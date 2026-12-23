import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomePage } from '../dist/Home.js';

const baseProps = {
  assignedCount: 0,
  paymentRequests: [],
  allGrants: [],
  grants: [],
  filters: {
    q: '', portfolio: [], region: [], grantProgram: [], programOffice: [], recipient: [],
    gmo: [], budgetEndFrom: '', budgetEndTo: '', projectEndFrom: '', projectEndTo: '', noteTag: [], alert: [],
  },
  sort: 'fain',
  dir: 'asc',
  showNav: false,
};

function renderHome(myActivity) {
  return renderToStaticMarkup(createElement(HomePage, { ...baseProps, myActivity }));
}

test('Home displays activity as a link to its record with its timestamp', () => {
  const html = renderHome([
    { at: '2026-12-15T12:00:00Z', action: 'Sent Email', detail: 'Quarterly update', href: '/grants/7' },
  ]);

  assert.match(html, /<h2 id="act-h">My PAM Activity<\/h2>/);
  // The time is shown in US Eastern time.
  assert.match(html, /<a href="\/grants\/7">Sent Email: Quarterly update<\/a> <span>12\/15\/2026 7:00 AM( EST)?<\/span>/);
});

test('Home shows the empty-activity message when there are no rows', () => {
  const html = renderHome([]);
  assert.match(html, /No recent activity\./);
});
