const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadSeedModule(insertedRows) {
  class FakeDatabaseSync {
    prepare(sql) {
      if (sql.startsWith('SELECT id FROM gmpa_email_template')) {
        return { get: () => undefined };
      }
      if (sql.startsWith('INSERT INTO gmpa_email_template')) {
        return { run: (...values) => insertedRows.push(values) };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    }
    close() {}
  }

  const source = fs.readFileSync(path.join(__dirname, '../src/seed.ts'), 'utf8');
  const javascript = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  const localRequire = (specifier) => {
    if (specifier === 'node:sqlite') return { DatabaseSync: FakeDatabaseSync };
    throw new Error(`Unexpected module: ${specifier}`);
  };
  localRequire.main = undefined;
  vm.runInNewContext(javascript, { exports: module.exports, module, require: localRequire });
  return module.exports;
}

// AB#FIX-03, criterion 1: the alert templates (TPL-01 to TPL-05) are seeded into gmpa_email_template again, by
// seedEmailTemplates, and only when it is called (loading the module writes nothing). ST-034 / TPL-05: the Full Drawdown
// template is one of them and has the required body and closing.
test('defines the Full Drawdown template with the required body and closing, and seeds it only on request', () => {
  const insertedRows = [];
  const seed = loadSeedModule(insertedRows);
  assert.equal(typeof seed.seedEmailTemplates, 'function');
  assert.deepEqual(insertedRows, []);
  assert.ok(seed.ALERT_EMAIL_TEMPLATES.includes(seed.FULL_DRAWDOWN_TEMPLATE));

  const { name, subject, body } = seed.FULL_DRAWDOWN_TEMPLATE;
  assert.equal(name, 'Full Drawdown');
  assert.equal(subject, 'Full Drawdown');
  assert.ok(body.includes(
    'there has been a full drawdown of funds for Grant ###FAIN### and Document Number ###DocumentNumber### with Obligation Period from ###ObligationPeriod###. ' +
    'No additional funds will be available for the remainder of the obligation period. ' +
    'We may choose to review transactions and reach back if any questions or concerns arise.'
  ));
  assert.ok(body.endsWith(
    'If you have any questions, please contact your Grants Management Team.\n\nThank you,'
  ));
});
