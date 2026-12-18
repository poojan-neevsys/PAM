const assert = require('node:assert/strict');
const test = require('node:test');
const ts = require('typescript');

// Load the TypeScript store directly so these tests exercise the module's behavior without a build artifact.
require.extensions['.ts'] = (module, filename) => {
  const fs = require('node:fs');
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    fileName: filename,
  }).outputText;
  module._compile(output, filename);
};

const { ContactStore } = require('./src/contactStore.ts');

test('upcoming and expired assignments include status and source, but omit active assignments', () => {
  const store = new ContactStore(':memory:');
  try {
    store.db.prepare("INSERT INTO grant_record (fain, status, recipient) VALUES (?, ?, ?)").run('F-1', 'O', 'Recipient');
    store.db.prepare(
      "INSERT INTO grant_assignment (grant_id, role, name, start_date, end_date, source) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(1, 'GMS', 'Upcoming Person', '2026-06-02', '', 'PAM');
    store.db.prepare(
      "INSERT INTO grant_assignment (grant_id, role, name, start_date, end_date, source) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(1, 'PO', 'Expired Person', '', '2026-05-31', 'Legacy');
    store.db.prepare(
      "INSERT INTO grant_assignment (grant_id, role, name, start_date, end_date, source) VALUES (?, ?, ?, ?, ?, ?)"
    ).run(1, 'GMO', 'Active Person', '', '', 'PAM');

    const rows = store.listUpcomingExpiredAssignments(1, '2026-06-01').map((row) => ({
      role: row.role,
      name: row.name,
      status: row.status,
      source: row.source,
    }));
    assert.deepEqual(rows, [
      { role: 'GMS', name: 'Upcoming Person', status: 'Upcoming', source: 'PAM' },
      { role: 'PO', name: 'Expired Person', status: 'Expired', source: 'Legacy' },
    ]);
  } finally {
    store.close();
  }
});
