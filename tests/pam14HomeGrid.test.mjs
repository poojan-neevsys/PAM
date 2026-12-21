import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomePage, HOME_SCRIPT } from '../dist/Home.js';
import { homeShell } from '../dist/layout.js';

const props = {
  assignedCount: 0,
  paymentRequests: [],
  allGrants: [],
  grants: [],
  filters: {
    q: '', portfolio: [], region: [], grantProgram: [], programOffice: [],
    recipient: [], gmo: [], budgetEnd: [], projectEnd: [], noteTag: [], alert: [],
  },
  showNav: false,
};

function renderHome(overrides = {}) {
  return renderToStaticMarkup(createElement(HomePage, { ...props, ...overrides }));
}

function section(markup, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = markup.match(new RegExp(`<section\\b(?=[^>]*aria-label="${escaped}")[^>]*>[\\s\\S]*?<\\/section>`));
  assert.ok(match, `missing card section: ${label}`);
  return match[0];
}

test('home grid starts with select-all before FAIN', () => {
  const html = renderHome();
  const header = html.match(/<thead>[\\s\\S]*?<\\/thead>/)?.[0];
  assert.ok(header);
  assert.match(header, /<th[^>]*>\\s*<input[^>]*type="checkbox"[^>]*aria-label="Select all grants"/);
  assert.ok(header.indexOf('Select all grants') < header.indexOf('>FAIN</a>'));
});

test('default sort is Project Period End Date descending with a thin preceding arrow', () => {
  const html = renderHome();
  assert.match(html, /aria-sort="descending"[^>]*>[\\s\\S]*?<a[^>]*>[^<]*<span[^>]*font-weight:300[^>]*>↓<\\/span>Project Period End Date/);
});

test('home grid shell retains one selected-count footer', () => {
  const page = renderHome();
  const shell = homeShell('Home', page, `<script>${HOME_SCRIPT}</script>`);
  assert.match(shell, /0 selected/);
  assert.doesNotMatch(page, /<p[^>]*role="status"[^>]*>0 selected<\\/p>/);
});

test('alert cards use the four navy solid icon types', () => {
  const html = renderHome();
  for (const label of ['Drawdowns', 'Amendments (PAA)', 'SF-425s', 'UEIs']) {
    const card = section(html, label);
    assert.match(card, /<svg[^>]*style="[^"]*color:#264A64/);
    assert.match(card, /fill="currentColor"/);
  }
  assert.match(section(html, 'Drawdowns'), /<circle[^>]*fill="currentColor"/);
  assert.match(section(html, 'Amendments (PAA)'), /<text[^>]*>\$<\\/text>/);
  assert.match(section(html, 'SF-425s'), /fill="currentColor"[\\s\\S]*?<rect/);
  assert.match(section(html, 'UEIs'), /<rect[^>]*fill="currentColor"/);
});

test('alert card name, count, and Grants with Alerts appear on separate lines; no level line appears', () => {
  const html = renderHome();
  const card = section(html, 'Drawdowns');
  assert.match(card, /<h2[^>]*font-size:20px[^>]*>Drawdowns<\\/h2>\\s*<strong[^>]*font-size:28px[^>]*>0<\\/strong>\\s*<p[^>]*>Grants with Alerts<\\/p>/);
  assert.doesNotMatch(html, /Level:\\s*Grant/);
});

test('alert sub-count links remain functional and use dark text', () => {
  const card = section(renderHome(), 'UEIs');
  assert.match(card, /<a href="\\/home\\?alert=UEI(?:\\+|%20)Expired[^>]*style="color:#222222"[^>]*><strong>0<\\/strong><br\\/>UEI Expired<\\/a>/);
});

test('UEI sub-count rows use the Appian order', () => {
  const card = section(renderHome(), 'UEIs');
  const labels = ['UEI Expired', 'UEI Exp 120 Days', 'UEI Exp 60 Days', 'UEI Exp 30 Days'];
  const positions = labels.map((label) => card.indexOf(label));
  assert.ok(positions.every((position) => position >= 0));
  assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
});
