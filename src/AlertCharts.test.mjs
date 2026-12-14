import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const Module = require('node:module');
const sourcePath = fileURLToPath(new URL('./AlertCharts.tsx', import.meta.url));
const source = readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;
const chartModule = new Module(sourcePath);
chartModule.filename = sourcePath;
chartModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
chartModule._compile(compiled, sourcePath);
const { AlertCharts } = chartModule.exports;

test('chart tooltips and legend use the same label and value', () => {
  const html = renderToStaticMarkup(React.createElement(AlertCharts, {
    items: [{ label: 'UEI Expired', value: 2, href: '/home?alert=UEI', selected: false }],
  }));

  assert.ok(html.includes('<title>UEI Expired: 2</title>'));
  assert.ok(html.includes('>UEI Expired: 2</a>'));
});

test('chart links use the supplied filter URL and the note is rendered verbatim', () => {
  const note = 'Hover over the data visualizations to view tooltips containing labels and their associated values.';
  const html = renderToStaticMarkup(React.createElement(AlertCharts, {
    items: [{ label: 'UEI Expired', value: 2, href: '/home?alert=UEI', selected: true }],
  }));

  assert.ok(html.includes('href="/home?alert=UEI"'));
  assert.ok(html.includes(note));
});
