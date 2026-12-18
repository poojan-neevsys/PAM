import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseReportSavedValues,
  reportExportHref,
  reportKeywordFrom,
  reportRowMatches,
  reportSavedHref,
  reportSavedValues,
} from '../src/reportGrid.ts';

test('report keyword is trimmed and capped at 100 characters', () => {
  assert.equal(reportKeywordFrom(new URLSearchParams('q=%20grant%20')), 'grant');
  assert.equal(reportKeywordFrom(new URLSearchParams(`q=${'x'.repeat(120)}`)).length, 100);
});

test('row keyword matching is case-insensitive and an empty keyword matches all rows', () => {
  assert.equal(reportRowMatches(['Grant ABC', 'Recipient'], 'abc'), true);
  assert.equal(reportRowMatches(['Grant ABC', 'Recipient'], 'missing'), false);
  assert.equal(reportRowMatches(['Grant ABC'], '   '), true);
});

test('export href retains filters and tab while dropping paging and save controls', () => {
  const href = reportExportHref(new URL('https://example.test/reports/ncc-alerts?tab=all&alert=A&page=3&size=20&saveFilter=1'));
  const parsed = new URL(href, 'https://example.test');
  assert.equal(parsed.pathname, '/reports/ncc-alerts');
  assert.equal(parsed.searchParams.get('tab'), 'all');
  assert.equal(parsed.searchParams.get('alert'), 'A');
  assert.equal(parsed.searchParams.get('export'), '1');
  assert.equal(parsed.searchParams.has('page'), false);
  assert.equal(parsed.searchParams.has('size'), false);
  assert.equal(parsed.searchParams.has('saveFilter'), false);
});

test('saved values exclude control parameters and saved links restore filters and keyword', () => {
  const values = reportSavedValues(new URLSearchParams('tab=all&alert=A&alert=B&q=needle&page=2&export=1'));
  assert.deepEqual(values, { tab: ['all'], alert: ['A', 'B'] });
  assert.equal(reportSavedHref('/reports/ncc-alerts', values, 'needle'), '/reports/ncc-alerts?tab=all&alert=A&alert=B&q=needle');
});

test('saved filter JSON parser rejects malformed values and keeps only string arrays', () => {
  assert.deepEqual(parseReportSavedValues('{bad'), {});
  assert.deepEqual(parseReportSavedValues('{"ok":["a",2,"b"],"bad":"x","empty":[]}'), { ok: ['a', 'b'] });
});
