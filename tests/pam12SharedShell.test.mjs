import test from 'node:test';
import assert from 'node:assert/strict';
import * as layout from '../dist/layout.js';
import { dataFreshnessText } from '../dist/dataFreshness.js';

test('shared header shows the agency brand without Appian branding or a grid icon', () => {
  const html = layout.htmlPage('Home', '', '/home');
  assert.match(html, /class="brand"/);
  assert.match(html, /ADMINISTRATION FOR/);
  assert.match(html, /CHILDREN &amp; FAMILIES/);
  assert.doesNotMatch(html, /appian|app-grid|appian-launcher/i);
});

test('top-level navigation is uppercase and regular weight, with the current section underlined', () => {
  const nav = layout.topNav('/grants');
  assert.match(nav, /href="\/grants"[^>]*aria-current="page"[^>]*class="active"|href="\/grants"[^>]*class="active"[^>]*aria-current="page"/);
  assert.ok(layout.PAM_CSS.includes('.topnav a{color:#fff;text-decoration:none;padding:0 12px;display:flex;align-items:center;height:48px;box-sizing:border-box;font-size:11px;text-transform:uppercase;border-bottom:2px solid transparent}'));
  assert.ok(layout.PAM_CSS.includes('.topnav a.active{font-weight:400;border-bottom-color:#fff}'));
  assert.ok(layout.PAM_CSS.includes('.topnav details.active>summary{font-weight:400;border-bottom-color:#fff}'));
});

test('freshness is omitted when load time is unknown and shown when it is known', () => {
  assert.equal(dataFreshnessText({}), '');
  assert.match(dataFreshnessText({ PAM_DATA_LOADED_AT: '2026-01-01T12:00:00Z' }), /Data loaded:/);

  layout.setDataFreshnessSource(() => '');
  try {
    assert.doesNotMatch(layout.htmlPage('Home', '', '/home'), /class="data-freshness"/);
    layout.setDataFreshnessSource(() => 'Data loaded: known');
    assert.match(layout.htmlPage('Home', '', '/home'), /class="data-freshness"[^>]*>Data loaded: known/);
  } finally {
    layout.setDataFreshnessSource(() => '');
  }
});
