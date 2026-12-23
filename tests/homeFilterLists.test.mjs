import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomePage } from '../dist/Home.js';
import { NOTE_TAGS, noteTagChoices } from '../dist/routes/grantHelpers.js';

const emptyFilters = {
  q: '', portfolio: [], region: [], grantProgram: [], programOffice: [], recipient: [],
  gmo: [], budgetEndFrom: '', budgetEndTo: '', projectEndFrom: '', projectEndTo: '', noteTag: [], alert: [],
};

function renderHome(filterLists = {}, filters = emptyFilters) {
  return renderToStaticMarkup(createElement(HomePage, {
    assignedCount: 0,
    paymentRequests: [],
    allGrants: [],
    grants: [],
    filters,
    filterLists,
    showNav: false,
  }));
}

test('Home provides search boxes only for the four specified dropdowns', () => {
  const html = renderHome();
  for (const id of ['h-grantProgram', 'h-programOffice', 'h-noteTag', 'h-alert']) {
    assert.match(html, new RegExp(`data-filter-search="${id}"`));
  }
  for (const id of ['h-portfolio', 'h-region', 'h-gmo']) {
    assert.doesNotMatch(html, new RegExp(`data-filter-search="${id}"`));
  }
  assert.match(html, /type="search"[^>]*placeholder="Search"/);
});

test('Home renders supplied full filter values when there are no assigned grants', () => {
  const html = renderHome({
    portfolio: ['Full portfolio'],
    region: ['Region 10'],
    grantProgram: ['Full grant program'],
    programOffice: ['Full program office'],
    gmo: ['GMM'],
    noteTag: ['Amendment'],
    alert: ['Full alert'],
  }, { ...emptyFilters, budgetEndFrom: '2030-01-01', budgetEndTo: '2030-12-31', projectEndFrom: '2031-01-01', projectEndTo: '2031-12-31' });
  const expected = [
    ['portfolio', 'Full portfolio'],
    ['region', 'Region 10'],
    ['grantProgram', 'Full grant program'],
    ['programOffice', 'Full program office'],
    ['gmo', 'GMM'],
    ['noteTag', 'Amendment'],
    ['alert', 'Full alert'],
  ];
  for (const [name, value] of expected) {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(html, new RegExp(`<input type="checkbox" name="${name}"[^>]* value="${escaped}"`));
  }
  // The two end date filters are From and To dates, not lists.
  for (const [name, value] of [
    ['budgetEndFrom', '2030-01-01'], ['budgetEndTo', '2030-12-31'], ['projectEndFrom', '2031-01-01'], ['projectEndTo', '2031-12-31'],
  ]) {
    assert.match(html, new RegExp(`<input(?=[^>]*type="hidden")(?=[^>]*name="${name}")(?=[^>]*value="${value}")[^>]*>`));
  }
});

test('NOTE TAG choices include documented tags and title-case stored tags', () => {
  const choices = noteTagChoices([' custom tag ', 'CUSTOM TAG', 'new grant - establishment', '']);
  for (const tag of NOTE_TAGS) assert.ok(choices.includes(tag), `missing documented tag: ${tag}`);
  assert.ok(choices.includes('Custom Tag'));
  assert.ok(choices.includes('New Grant - Establishment'));
  assert.equal(choices.filter((tag) => tag === 'Custom Tag').length, 1);
});
