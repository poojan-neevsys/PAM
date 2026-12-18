const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

// Loads the built seed module with node:sqlite replaced by a fake that records every INSERT, so the test can check that
// loading the module writes nothing and seedEmailTemplates writes the templates.
function loadSeedModule(insertedRows) {
  class FakeDatabaseSync {
    exec() {}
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

  const seedPath = require.resolve('../dist/seed.js');
  delete require.cache[seedPath];
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'node:sqlite' && parent?.filename === seedPath) return { DatabaseSync: FakeDatabaseSync };
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return require(seedPath);
  } finally {
    Module._load = originalLoad;
    delete require.cache[seedPath];
  }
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

  seed.seedEmailTemplates('fake.db');
  assert.ok(insertedRows.some(([rowName]) => rowName === 'Full Drawdown'));
});
