import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AlertCharts } from '../dist/AlertCharts.js';
import { formatEtDateTime, gridAlertStyle } from '../dist/PaymentRequestsQueue.js';
import { PAM_CSS } from '../dist/layout.js';
import { nccAlertTiles } from '../dist/nccAlerts.js';
import { SF425_ALERT_NAMES, sf425AlertTiles } from '../dist/sf425Alerts.js';

test('queue date-time formatting omits the zone suffix', () => {
  assert.equal(formatEtDateTime('2026-12-18T20:00:00-05:00'), '12/18/2026 8:00 PM');
  assert.equal(formatEtDateTime('2026-12-18'), '12/18/2026 12:00 AM');
});

test('alert badge styling changes shape without changing the BR-ALR-02 tone', () => {
  assert.deepEqual(gridAlertStyle('PmtReq Needs Routing'), { background: '#E7F6F8', color: '#2E6276' });
  assert.match(PAM_CSS, /\.badge\{[^}]*border-radius:2px;[^}]*padding:2px 4px;[^}]*font-size:9px;[^}]*font-weight:600/);
});

test('shared report tile CSS defines the required tile and label/value typography', () => {
  assert.match(PAM_CSS, /\.report-tiles li\{[^}]*min-height:84px;[^}]*border:1px solid #D4D4D4;[^}]*border-radius:0;[^}]*padding:10px;[^}]*background:var\(--card-bg\)/);
  assert.match(PAM_CSS, /\.report-tiles \.tile-label\{[^}]*font-size:11px;[^}]*color:var\(--muted\)/);
  assert.match(PAM_CSS, /\.report-tiles \.tile-count\{[^}]*font-size:20px;[^}]*font-weight:700;[^}]*color:var\(--brand\)/);
});

test('SF-425 and NCC share percentages are whole numbers', () => {
  const sf = sf425AlertTiles(
    [{ id: 1 }, { id: 2 }, { id: 3 }],
    [{ grantId: 1, alert: SF425_ALERT_NAMES[0] }],
  );
  assert.equal(sf.percent, 33);
  assert.equal(nccAlertTiles([{ grantId: 1, completed: false }, { grantId: 2, completed: false }, { grantId: 3, completed: true }], 3).at(0).share, '67% of all Active Grants');
});

test('alert chart renders a donut with leader labels and no visible bar or hover note', () => {
  const html = renderToStaticMarkup(React.createElement(AlertCharts, {
    items: [{ label: 'Reports Pending', value: 614 }, { label: 'Reports Created', value: 10160 }],
  }));
  assert.match(html, /<circle/);
  assert.match(html, /<line/);
  assert.match(html, /Reports Pending/);
  assert.match(html, /614/);
  assert.match(html, /font-weight="bold"/);
  assert.doesNotMatch(html, /<rect/);
  assert.doesNotMatch(html, /Hover over the data visualizations/);
  assert.doesNotMatch(html, /chart-legend/);
});

test('grid captions remain available to assistive technology but are visually clipped', () => {
  assert.match(PAM_CSS, /caption\{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect\(0 0 0 0\);white-space:nowrap\}/);
});