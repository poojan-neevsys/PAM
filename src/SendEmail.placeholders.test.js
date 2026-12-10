const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const sourcePath = path.join(__dirname, 'SendEmail.tsx');
const compiled = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
    jsx: ts.JsxEmit.ReactJSX,
  },
}).outputText;
const loaded = new Module(sourcePath, module);
loaded.filename = sourcePath;
loaded.paths = Module._nodeModulePaths(path.dirname(sourcePath));
loaded._compile(compiled, sourcePath);

const { convertEmailTemplateToEmailText } = loaded.exports;

test('No Drawdown uses the current document number when the obligation period is empty', () => {
  assert.equal(
    convertEmailTemplateToEmailText('###ObligationPeriod###', {
      templateName: 'No Drawdown',
      documentNumber: 'DOC-42',
      budgetStarts: [],
      budgetEnds: [],
    }),
    'DOC-42'
  );
});

test('other templates leave an empty obligation period empty', () => {
  assert.equal(
    convertEmailTemplateToEmailText('###ObligationPeriod###', {
      templateName: 'Standard Alert',
      documentNumber: 'DOC-42',
      budgetStarts: [],
      budgetEnds: [],
    }),
    ''
  );
});
