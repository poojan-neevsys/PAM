const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');

function loadQueueModule() {
  const filename = path.resolve(__dirname, '../src/PaymentRequestsQueue.tsx');
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      jsx: ts.JsxEmit.ReactJSX,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = mod.require.bind(mod);
  mod.require = (id) => {
    if (id === './Pager') return { Pager() {}, defaultPageSize() { return 10; }, pageWindow() { return { start: 0, end: 0 }; } };
    if (id === 'react/jsx-runtime') return { jsx() { return null; }, jsxs() { return null; }, Fragment: Symbol('Fragment') };
    return originalRequire(id);
  };
  mod._compile(compiled, filename);
  return mod.exports;
}

const { sortAlertsByDisplayOrder, gridAlertStyle } = loadQueueModule();

test('sortAlertsByDisplayOrder orders known alerts and leaves the input unchanged', () => {
  const alerts = ['No GMS', 'PmtReq Overdue', 'New Recipient'];
  assert.deepEqual(sortAlertsByDisplayOrder(alerts), ['New Recipient', 'PmtReq Overdue', 'No GMS']);
  assert.deepEqual(alerts, ['No GMS', 'PmtReq Overdue', 'New Recipient']);
});

test('sortAlertsByDisplayOrder preserves relative order for unlisted alerts', () => {
  assert.deepEqual(
    sortAlertsByDisplayOrder(['Other B', 'No GMS', 'Other A']),
    ['No GMS', 'Other B', 'Other A'],
  );
});

test('gridAlertStyle returns the defined alert colors and blue for the default', () => {
  assert.deepEqual({ ...gridAlertStyle('PmtReq Overdue') }, { background: '#F4E3DB', color: '#B50909' });
  assert.deepEqual({ ...gridAlertStyle('Closeout Ready') }, { background: '#ECF3EC', color: '#005C0F' });
  assert.deepEqual({ ...gridAlertStyle('Unlisted alert') }, { background: '#E7F6F8', color: '#2E6276' });
});
