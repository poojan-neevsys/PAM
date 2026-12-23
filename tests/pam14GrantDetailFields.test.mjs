import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GrantDetailRightRail, GrantSummaryCard, periodText } from '../dist/GrantDetailRightRail.js';
import { ContactsByGrant } from '../dist/contactsByGrant/page.js';

const summary = {
  fain: 'FAIN-1',
  currentDocumentNumber: 'DOC-2',
  currentBudgetStart: '2024-07-01',
  currentBudgetEnd: '2026-08-31',
  projectPeriodStart: '2024-07-01',
  projectPeriodEnd: '2026-08-31',
  fundingOpportunityNumber: 'OPP-3',
  gsModule: 'GMM',
  grantProgram: 'CH - HEAD START PROJECTS',
  programOffice: 'OHS - HEAD START',
  portfolio: 'SR - SCHOOL READINESS',
  region: 'Region 1',
  usaspendingUrl: 'https://www.usaspending.gov/award/1',
};

const noActivity = {
  entries: [], total: 0, win: { page: 1, pages: 1, start: 0, end: 0 }, newestFirst: true, eventType: '', eventTypes: [],
  sortKeep: [], filterKeep: [], formAction: '/grants/1', hrefFor: (page) => `/grants/1?page=${page}`,
};

test('Grant Detail puts the summary first in the main column', () => {
  const selected = { id: 1, fain: 'FAIN-1', grantProgram: 'Program', programOffice: 'Office' };
  const html = renderToStaticMarkup(createElement(ContactsByGrant, {
    selected,
    detail: true,
    tab: 'info',
    renderers: { summary: () => createElement('div', { id: 'summary-marker' }, 'Grant Summary') },
  }));
  const marker = html.indexOf('id="summary-marker"');
  assert.ok(marker >= 0);
  assert.ok(marker < html.indexOf('PAM Notes'));
});

test('Grant Summary renders its required fields in three bold-label columns', () => {
  const html = renderToStaticMarkup(createElement(GrantSummaryCard, { summary }));
  for (const value of ['FAIN-1', 'DOC-2', 'GMM', 'CH - HEAD START PROJECTS', 'OHS - HEAD START', 'SR - SCHOOL READINESS', 'OPP-3', 'Region 1']) {
    assert.ok(html.includes(value), `missing ${value}`);
  }
  assert.equal((html.match(/<dl/g) ?? []).length, 3);
  assert.ok(html.includes('grid-template-columns:repeat(3'));
  assert.ok(html.includes('font-weight:bold'));
});

test('periods display both dates in the required month/day/year format', () => {
  assert.equal(periodText('2024-07-01', '2026-08-31'), '7/1/2024 - 8/31/2026');
});

test('USA Spending Link has the required label, text, dotted underline, and new-tab target', () => {
  const html = renderToStaticMarkup(createElement(GrantSummaryCard, { summary }));
  assert.ok(html.includes('USA Spending Link'));
  assert.match(html, /href="https:\/\/www\.usaspending\.gov\/award\/1"[^>]*target="_blank"/);
  assert.ok(html.includes('text-decoration:underline dotted'));
  assert.ok(html.includes('Open in new tab'));
});

test('grantor primary assignments render one bordered row per role with names', () => {
  const rail = {
    alerts: [], recipient: '', recipientState: '', ein: '', uei: '', ueiRegistrationStatus: '', ueiExpirationDate: '', activity: noActivity,
  };
  const html = renderToStaticMarkup(createElement(GrantDetailRightRail, {
    rail,
    assignments: [{ name: 'Alex Example', email: 'alex@example.gov', role: 'GMS' }],
  }));
  assert.equal((html.match(/class="grantor-primary-row"/g) ?? []).length, 4);
  assert.ok(html.includes('<strong>GMS</strong>'));
  assert.ok(html.includes('Alex Example'));
  assert.ok(html.includes('border:1px solid #c4c4c4'));
  assert.ok(html.includes('text-align:right'));
});

test('Recipient Details uses the requested labels and uppercase linked recipient name', () => {
  const rail = {
    alerts: [], recipient: 'Example Recipient', recipientState: 'CA', ein: '12-3456789', uei: '', ueiRegistrationStatus: '', ueiExpirationDate: '', activity: noActivity,
  };
  const html = renderToStaticMarkup(createElement(GrantDetailRightRail, { rail, assignments: [] }));
  assert.ok(html.includes('Recipient</dt>'));
  assert.ok(html.includes('STATE/TERRITORY') || html.includes('State/Territory'));
  assert.ok(html.includes('EIN</dt>'));
  assert.ok(html.includes('>EXAMPLE RECIPIENT</a>'));
});
