import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GrantDetailRightRail } from '../dist/GrantDetailRightRail.js';
import { AlertCards } from '../dist/PaymentRequestDetail.js';
import { GrantActionLinks } from '../dist/contactsByGrant/panels.js';
import { PAM_CSS } from '../dist/layout.js';

const render = (component) => renderToStaticMarkup(component);

test('Grant Detail and Recipient Alerts selected tabs use rectangular shared tab styling', () => {
  assert.match(PAM_CSS, /\.record-tabs a\{[^}]*border-radius:4px/);
  assert.match(PAM_CSS, /\.view-tabs a\{[^}]*border-radius:2px/);
  assert.match(PAM_CSS, /\.record-tabs a\[aria-current=page\]::after/);
});

test('grant actions put SEND EMAIL before the conditional outlined contact action', () => {
  const html = render(createElement(GrantActionLinks, { grant: { id: 7, gsModule: 'MGM' } }));
  const sendIndex = html.indexOf('SEND EMAIL');
  assert.notEqual(sendIndex, -1);
  const contactIndex = html.indexOf('ADD RECIPIENT CONTACT');
  if (contactIndex !== -1) {
    assert.ok(sendIndex < contactIndex);
    assert.match(html.slice(contactIndex - 200, contactIndex + 100), /btn-outline-brand/);
  }
});

test('UEI Exp 30 Days renders with its short name and yellow warning treatment', () => {
  const html = render(createElement(AlertCards, { alerts: ['UEI Exp 30 Days'] }));
  assert.match(html, /UEI Exp 30 Days/);
  assert.match(html, /background:#FFFBF4/);
  assert.match(html, /border-left:4px solid #FFA800/);
  assert.match(html, /data-icon="exclamation-triangle"/);
});

test('Grant Detail displays a full State/Territory name', () => {
  const html = render(createElement(GrantDetailRightRail, {
    rail: {
      alerts: [], recipient: '', recipientState: 'RI', ein: '', uei: '', ueiRegistrationStatus: '', ueiExpirationDate: '',
      activity: {
        entries: [], total: 0, win: { start: 0, end: 0, page: 1, pages: 1 }, newestFirst: true,
        eventType: '', eventTypes: [], sortKeep: [], filterKeep: [], formAction: '/grants/1', hrefFor: () => '/grants/1',
      },
    },
    assignments: [],
  }));
  assert.match(html, /Rhode Island/);
  assert.doesNotMatch(html, />RI</);
});
