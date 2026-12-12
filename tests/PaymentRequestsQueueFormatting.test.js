const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const test = require('node:test');

const sourcePath = path.resolve(__dirname, '../src/PaymentRequestsQueue.tsx');
const source = fs.readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    jsx: ts.JsxEmit.ReactJSX,
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;
const loaded = new Module(sourcePath, module);
loaded.filename = sourcePath;
loaded.paths = Module._nodeModulePaths(path.dirname(sourcePath));
loaded._compile(compiled, sourcePath);
const { formatEtDateTime } = loaded.exports;

test('formats date-only values using the required queue date shape', () => {
  assert.equal(formatEtDateTime('2024-02-09'), '02/09/2024 12:00 AM ET');
});

test('formats timestamps across Eastern daylight-saving time', () => {
  assert.equal(formatEtDateTime('2024-07-15T16:05:00Z'), '07/15/2024 12:05 PM ET');
});

test('returns an empty string for an invalid date', () => {
  assert.equal(formatEtDateTime('not-a-date'), '');
});
