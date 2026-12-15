import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const ts = require('typescript');

function loadPager() {
  const path = fileURLToPath(new URL('../src/Pager.tsx', import.meta.url));
  const source = readFileSync(path, 'utf8');
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
    },
  });
  const module = { exports: {} };
  const localRequire = createRequire(path);
  const wrapper = vm.runInThisContext(`(function (require, module, exports) { ${outputText}\n})`);
  wrapper(localRequire, module, module.exports);
  return module.exports;
}

test('NoItemsMessage renders the required text as a status message', () => {
  const { NoItemsMessage } = loadPager();
  const element = NoItemsMessage();

  assert.equal(element.type, 'p');
  assert.equal(element.props.role, 'status');
  assert.equal(element.props.children, 'No items available');
});
