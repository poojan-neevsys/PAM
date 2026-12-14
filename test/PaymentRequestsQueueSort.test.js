const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');

// Load the TSX module under test and its TypeScript dependencies without requiring a separate runner.
function registerTypeScript(extension, jsx) {
  require.extensions[extension] = function compile(module, filename) {
    const source = fs.readFileSync(filename, 'utf8');
    const output = ts.transpileModule(source, {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
        jsx,
        esModuleInterop: true,
      },
      fileName: filename,
    }).outputText;
    module._compile(output, filename);
  };
}
registerTypeScript('.ts', ts.JsxEmit.ReactJSX);
registerTypeScript('.tsx', ts.JsxEmit.ReactJSX);

const { sortQueueRows } = require('../src/PaymentRequestsQueue.tsx');

function row(requestNumber, receivedDate, overrides = {}) {
  return {
    id: requestNumber,
    requestNumber,
    alert: '',
    alertTags: [],
    fain: '',
    recipient: '',
    receivedDate,
    dueDate: '',
    owners: '',
    decision: '',
    decisionBy: '',
    decisionOn: '',
    ...overrides,
  };
}

test('sortQueueRows sorts a text column ascending and does not mutate the input', () => {
  const input = [row('PR-2', ''), row('PR-1', '')];
  const sorted = sortQueueRows(input, 'requestNumber', 'asc');

  assert.deepEqual(sorted.map((item) => item.requestNumber), ['PR-1', 'PR-2']);
  assert.deepEqual(input.map((item) => item.requestNumber), ['PR-2', 'PR-1']);
});

test('sortQueueRows sorts a date column descending and keeps blank dates last', () => {
  const input = [
    row('old', '2025-01-01'),
    row('blank', ''),
    row('new', '2025-03-01'),
  ];
  const sorted = sortQueueRows(input, 'receivedDate', 'desc');

  assert.deepEqual(sorted.map((item) => item.requestNumber), ['new', 'old', 'blank']);
});