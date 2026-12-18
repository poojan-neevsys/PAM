import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const { ReportsPage } = require('../dist/ReportsPage.js');
const { EMPTY_VALUE } = require('../dist/emptyValue.js');

test('ReportsPage renders every supplied report and safely displays its values', () => {
  const html = renderToStaticMarkup(React.createElement(ReportsPage, {
    reports: [
      {
        fain: 'FAIN-1', recipient: 'Recipient <One>', documentNumber: 'DOC-1',
        reportingPeriod: '2026-Q1', reportingFrequency: 'Quarterly', dueDate: '2026-04-30', submitted: true,
      },
      {
        fain: 'FAIN-2', recipient: 'Recipient Two', documentNumber: '',
        reportingPeriod: '2026-Q2', reportingFrequency: 'Quarterly', dueDate: '2026-07-30', submitted: false,
      },
    ],
  }));

  assert.match(html, /FAIN-1/);
  assert.match(html, /Recipient &lt;One&gt;/);
  assert.match(html, /DOC-1/);
  assert.match(html, /FAIN-2/);
  assert.match(html, /2026-Q2/);
  assert.ok(html.includes(EMPTY_VALUE), 'the empty document number shows the empty value');
  assert.match(html, />Yes</);
  assert.match(html, />No</);
});
