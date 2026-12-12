import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import Module from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');

function loadDecisionModuleWithMocks() {
  const filename = path.resolve('src/mpaDecision.ts');
  const source = fs.readFileSync(filename, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const loaded = new Module(filename);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));

  const mocks = {
    './mailer': { smtpMailer: async () => {} },
    './contactStore': { ContactStore: class {} },
    './mpaIntake': {},
    './mpaRouting': {},
    './paymentRequestAlerts': {},
  };
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === filename && Object.hasOwn(mocks, request)) return mocks[request];
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    loaded._compile(compiled, filename);
  } finally {
    Module._load = originalLoad;
  }
  return loaded.exports;
}

test('rejects an unsupported decision source before opening storage', async () => {
  const { recordPaymentRequestDecision } = loadDecisionModuleWithMocks();
  await assert.rejects(
    recordPaymentRequestDecision('', '', '', { name: '', email: '' }, {}, async () => {}, new Date(), 'Other'),
    /Invalid decision source\./
  );
});
