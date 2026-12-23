import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactDetail } from '../dist/ContactDetail.js';
import { isContactEditEnabled } from '../dist/featureFlags.js';

const detail = {
  name: 'A Contact', email: 'a@example.gov', phone: '555-0100', jobTitle: 'Director', comment: 'Call first',
  recipients: ['Recipient One'], departments: ['Research'], sources: ['PAM'], lastUpdated: '2024-01-03T15:04:00.000Z',
  assignments: [
    { role: 'AO', fain: 'FAIN-1', projectPeriod: '1/1/2024-12/31/2024', pmsStatus: 'Active', startDate: '2024-01-02', endDate: '2024-12-31', status: 'Active', statusColor: 'green', source: 'PAM' },
    { role: 'PI/PD', fain: 'FAIN-2', projectPeriod: '1/1/2024-12/31/2024', pmsStatus: 'Active', startDate: '2024-01-02', endDate: '2024-12-31', status: 'Active', statusColor: 'green', source: 'PAM' },
  ],
  grantAssociations: [{ fain: 'FAIN-1', role: 'AO', projectPeriod: '1/1/2024-12/31/2024', pmsStatus: 'Active' }],
};

function markup(props = {}) {
  return renderToStaticMarkup(createElement(ContactDetail, { detail, ...props }));
}

test('contact detail formats dates and displays role labels', () => {
  const html = markup();
  assert.match(html, /1\/2\/2024/);
  assert.match(html, /12\/31\/2024/);
  assert.match(html, /1\/3\/2024\s+10:04\s+AM/); // 15:04 UTC in US Eastern time
  assert.match(html, /AO/);
  assert.match(html, /Grant PI\/PD/);
});

test('assignment scope uses ACTIVE and ALL tabs without radio controls or Apply', () => {
  const html = markup({ scope: 'all' });
  assert.match(html, />ACTIVE</);
  assert.match(html, />ALL</);
  assert.match(html, /aria-current="page"/);
  assert.doesNotMatch(html, /type="radio"|>Apply</);
});

test('contact detail sections have card classes and Edit follows the feature switch', () => {
  const html = markup();
  assert.equal((html.match(/class="card"/g) ?? []).length, 4);
  assert.equal(/>Edit</.test(html), isContactEditEnabled());
});
