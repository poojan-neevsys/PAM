const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');

function loadDecisionModule() {
  const filename = path.join(__dirname, 'mpaDecision.ts');
  const source = fs.readFileSync(filename, 'utf8');
  const javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = loaded.require.bind(loaded);
  loaded.require = (request) => {
    if (request === './mpaRouting') return { DECISION_KEY_LABEL: 'Decision Key (DO NOT EDIT): ' };
    if (request === 'node:sqlite') return { DatabaseSync: class DatabaseSync {} };
    if (request === './mailer' || request === './contactStore' || request === './mpaIntake' || request === './paymentRequestAlerts') return {};
    return originalRequire(request);
  };
  loaded._compile(javascript, filename);
  return loaded.exports;
}

const { parseDecisionEmail } = loadDecisionModule();

test('parses an Approved decision, request ID, and 36-character key from the email', () => {
  const key = '12345678-1234-1234-1234-123456789012';
  const result = parseDecisionEmail(
    'Approved Payment Request PA-12345678-20261212',
    `Decision Key (DO NOT EDIT): ${key}\n`
  );
  assert.deepEqual(result, {
    action: 'Approve',
    requestRef: 'PA-12345678-20261212',
    decisionKey: key,
  });
});

test('uses Rejected when Approved is absent, and Cancel otherwise', () => {
  assert.equal(parseDecisionEmail('Rejected Payment Request PA-12345678-20261212', '').action, 'Reject');
  assert.equal(parseDecisionEmail('Payment Request PA-12345678-20261212', '').action, 'Cancel');
});

test('Approved takes precedence when both decision words occur in the subject', () => {
  assert.equal(parseDecisionEmail('Rejected and Approved Payment Request PA-12345678-20261212', '').action, 'Approve');
});
