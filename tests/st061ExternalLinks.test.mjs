import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = await readFile(new URL('../src/RecordLinks.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;
const module = { exports: {} };
const jsxRuntime = {
  jsx: (type, props) => ({ type, props }),
  jsxs: (type, props) => ({ type, props }),
};
vm.runInNewContext(compiled, {
  exports: module.exports,
  module,
  require: (name) => {
    if (name === 'react/jsx-runtime') return jsxRuntime;
    throw new Error(`Unexpected module: ${name}`);
  },
});

function resolveElement(element) {
  while (element && typeof element.type === 'function') {
    element = element.type(element.props);
  }
  return element;
}

test('ExternalLink opens in a new tab with opener protection', () => {
  const element = resolveElement(module.exports.ExternalLink({ href: 'https://example.test', children: 'Example' }));
  assert.equal(element.type, 'a');
  assert.equal(element.props.href, 'https://example.test');
  assert.equal(element.props.target, '_blank');
  assert.equal(element.props.rel, 'noopener noreferrer');
});

test('UsaSpendingLink opens a valid HTTPS URL in a new tab', () => {
  const element = resolveElement(module.exports.UsaSpendingLink({ href: 'https://www.usaspending.gov/award/123' }));
  assert.equal(element.type, 'a');
  assert.equal(element.props.href, 'https://www.usaspending.gov/award/123');
  assert.equal(element.props.target, '_blank');
  assert.equal(element.props.rel, 'noopener noreferrer');
  assert.equal(element.props.children, 'USASpending');
});

test('UsaSpendingLink omits an unsafe URL', () => {
  assert.equal(module.exports.UsaSpendingLink({ href: 'javascript:alert(1)' }), null);
});
