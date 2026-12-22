import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { HomePage } from '../dist/Home.js';
import { NOTE_TAGS, noteTagChoices } from '../dist/routes/grantHelpers.js';

const emptyFilters = {
  q: '', portfolio: [], region: [], grantProgram: [], programOffice: [], recipient: [],
  gmo: [], budgetEnd: [], projectEnd: [], noteTag: [], alert: [],
};

function renderHome(filterLists = {}) {
  return renderToStaticMarkup(createElement(HomePage, {
    assignedCount: 0,
    paymentRequests: [],
    allGrants: [],
    grants: [],
    filters: emptyFilters,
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
    budgetEnd: ['2030-12-31'],
    projectEnd: ['2031-12-31'],
    noteTag: ['Amendment'],
    alert: ['Full alert'],
  });
  const expected = [
    ['portfolio', 'Full portfolio'],
    ['region', 'Region 10'],
    ['grantProgram', 'Full grant program'],
    ['programOffice', 'Full program office'],
    ['gmo', 'GMM'],
    ['budgetEnd', '2030-12-31'],
    ['projectEnd', '2031-12-31'],
    ['noteTag', 'Amendment'],
    ['alert', 'Full alert'],
  ];
  for (const [name, value] of expected) {
    const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    assert.match(html, new RegExp(`<input type="checkbox" name="${name}" value="${escaped}"`));
  }
});

test('NOTE TAG choices include documented tags and title-case stored tags', () => {
  const choices = noteTagChoices([' custom tag ', 'CUSTOM TAG', 'new grant - establishment', '']);
  for (const tag of NOTE_TAGS) assert.ok(choices.includes(tag), `missing documented tag: ${tag}`);
  assert.ok(choices.includes('Custom Tag'));
  assert.ok(choices.includes('New Grant - Establishment'));
  assert.equal(choices.filter((tag) => tag === 'Custom Tag').length, 1);
});
