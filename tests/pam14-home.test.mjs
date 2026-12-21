import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomePage } from '../dist/Home.js';
import { PAM_CSS } from '../dist/layout.js';

const filters = {
  q: '', portfolio: '', region: '', grantProgram: '', programOffice: '', recipient: '',
  gmo: '', budgetEnd: '', projectEnd: '', noteTag: '', alert: '',
};

function renderHome() {
  return renderToStaticMarkup(React.createElement(HomePage, {
    assignedCount: 3,
    paymentRequests: [],
    allGrants: [],
    grants: [],
    filters,
    showNav: false,
  }));
}

test('Home info line includes the icon, required sentence, and bold grant count', () => {
  const html = renderHome();
  assert.match(html, /class="home-info"/);
  assert.match(html, /<svg[^>]*aria-hidden="true"/);
  assert.match(html, /The metrics below are based on the <strong>3 Grants<\/strong> that have been assigned to you\./);
});

test('payment request card title has no count and See All is centered', () => {
  const html = renderHome();
  assert.match(html, /<h2 id="pr-h">My Assigned Payment Requests<\/h2>/);
  assert.doesNotMatch(html, /My Assigned Payment Requests \(\d+\)/);
  assert.match(html, /<p style="text-align:center"><a href="\/payment-requests" class="see-all-link">See All<\/a><\/p>/);
  assert.match(PAM_CSS, /\.see-all-link\{color:var\(--text\);text-decoration:underline dotted\}/);
});

test('grants title and note button share a ruled header row with the required button styling', () => {
  const html = renderHome();
  assert.match(html, /class="home-card-head"/);
  assert.match(html, /class="btn-pam-note" disabled[^>]*>Add PAM Note to Selected Grants</);
  assert.match(PAM_CSS, /\.home-card-head\{[^}]*border-bottom:1px solid var\(--rule\)/s);
  assert.match(PAM_CSS, /\.btn-pam-note\{[^}]*background:var\(--button-grey\);color:var\(--text\)[^}]*font-weight:700[^}]*border:0[^}]*border-radius:0/s);
  assert.match(PAM_CSS, /button\.btn-pam-note:disabled\{[^}]*background:var\(--button-grey\);color:var\(--text\)/s);
});

test('Home uses the shared icon controls and the specified column proportions', () => {
  const html = renderHome();
  for (const label of ['Export', 'Saved filters', 'Refresh']) {
    assert.match(html, new RegExp(`aria-label="${label}"`));
  }
  assert.match(PAM_CSS, /\.home-left\{flex:70/);
  assert.match(PAM_CSS, /\.home-right\{flex:28/);
});

test('each Quick Link is followed by an external-link icon', () => {
  const html = renderHome();
  const quickLinks = html.match(/<li[^>]*>[\s\S]*?<\/li>/g) ?? [];
  assert.ok(quickLinks.length > 0);
  for (const item of quickLinks) {
    assert.match(item, /<a\b/);
    assert.match(item, /<svg[^>]*aria-hidden="true"/);
  }
});