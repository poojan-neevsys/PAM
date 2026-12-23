import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { DashboardMetricsPage, POST_AWARD_CARDS, postAwardMonths } from '../dist/DashboardMetricsPage.js';

const metrics = { tiles: [], grantsByProgramOffice: [], alertsByType: [] };

function render(values = {}) {
  return renderToStaticMarkup(
    createElement(DashboardMetricsPage, {
      metrics,
      postAwardValues: values,
      now: new Date('2026-12-21T12:00:00Z'),
    })
  );
}

test('dashboard title and underline tabs are rendered', () => {
  const html = render();
  assert.match(html, /<h1[^>]*>Metrics Dashboard<\/h1>/);
  assert.match(html, /Post-Award Metrics/);
  assert.match(html, /User Metrics/);
  assert.match(html, /aria-current="page"/);
  assert.match(html, /border-bottom:1px solid #DDE3EA/);
  assert.match(html, /font-weight:bold/);
  assert.match(html, /border-bottom:3px solid #26448C/);
});

test('four white chart cards include requested text, download glyph, labels and legends', () => {
  const values = Object.fromEntries(
    POST_AWARD_CARDS.flatMap((card) => card.lines.map((line) => [line.label, [1, 2, 3, 4, 5, 6]]))
  );
  const html = render(values);
  assert.equal((html.match(/<section class="card"[^>]*background:#FFFFFF/g) ?? []).length, 4);
  assert.match(html, /Avg # Active Grants with Carryover Alerts/);
  assert.match(html, /Avg # Active Grants with Closeout Alerts/);
  assert.match(html, /Avg Avg # Active Grants with Grantor Assignment Alerts/);
  assert.match(html, /Resolve GMM Grants in GS vs\. MGM Grants in PAM/);
  assert.match(html, /No GMS Assigned/);
  assert.match(html, /No GMO Assigned/);
  assert.match(html, /No PO Assigned/);
  assert.match(html, /No PAO Assigned/);
  assert.match(html, /Avg # Active Grants with Drawdown Alerts/);
  assert.match(html, /No drawdown &amp; Full drawdrawn may need a nudge or checkpoint/);
  assert.match(html, /No Draw 90 Days/);
  assert.match(html, /No Draw 120 Days/);
  assert.match(html, /No Draw 180 Days/);
  assert.match(html, /Full Draw 120 Days/);
  assert.match(html, /viewBox="0 0 16 16"/);
  assert.match(html, /<text[^>]*>6<\/text>/);
  assert.match(html, /chart-legend/);
});

test('post-award charts expose six consecutive monthly labels', () => {
  const months = postAwardMonths(new Date('2026-12-21T12:00:00Z'));
  assert.equal(months.length, 6);
  assert.deepEqual(months, ["Jul '26", "Aug '26", "Sep '26", "Oct '26", "Nov '26", "Dec '26"]);
});
