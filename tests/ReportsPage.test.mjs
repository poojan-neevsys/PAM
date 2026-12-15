import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const sourcePath = fileURLToPath(new URL('../src/ReportsPage.tsx', import.meta.url));
const source = readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const exports = {};
const componentModule = { exports };
vm.runInNewContext(compiled, {
  exports,
  module: componentModule,
  require(id) {
    if (id === 'react') return React;
    if (id === './emptyValue') return { EMPTY_VALUE: '—' };
    throw new Error(`Unexpected module: ${id}`);
  },
});
const { ReportsPage } = componentModule.exports;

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
  assert.match(html, /—/);
  assert.match(html, />Yes</);
  assert.match(html, />No</);
});
