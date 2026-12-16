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

// AB#ST-040, TR-DAT-02: the seed no longer writes templates to the older GMPA_ model (gmpa_email_template); the template
// texts stay as constants. ST-034 / TPL-05: the Full Drawdown template has the required body and closing.
test('defines the Full Drawdown template with the required body and closing, without seeding the GMPA_ table', () => {
  const insertedRows = [];
  const seed = loadSeedModule(insertedRows);
  assert.equal(seed.seedEmailTemplates, undefined);
  assert.deepEqual(insertedRows, []);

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
