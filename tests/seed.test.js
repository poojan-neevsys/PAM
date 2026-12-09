const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

let tables;

function resetTables() {
  tables = { grant_record: [], grant_assignment: [], contact: [] };
}

class FakeDatabaseSync {
  exec() {}
  close() {}

  prepare(sql) {
    return {
      get(...params) {
        if (sql.includes('SELECT COUNT(*) AS c FROM')) {
          const table = sql.match(/FROM (\w+)/)[1];
          return { c: tables[table].length };
        }
        if (sql.includes('FROM grant_record')) {
          return tables.grant_record.find((row) => row.fain === params[0]);
        }
        if (sql.includes('FROM contact')) {
          return tables.contact.find((row) => row.email === params[0]);
        }
        if (sql.includes('FROM grant_assignment')) {
          return tables.grant_assignment.find(
            (row) => row.grant_id === params[0] && row.role === params[1] && row.name === params[2]
          );
        }
        throw new Error(`Unexpected query: ${sql}`);
      },
      run(...params) {
        if (sql.includes('INSERT INTO grant_record')) {
          const row = { id: tables.grant_record.length + 1, fain: params[0], status: params[1] };
          tables.grant_record.push(row);
          return { changes: 1, lastInsertRowid: row.id };
        }
        if (sql.includes('INSERT INTO contact')) {
          const row = { id: tables.contact.length + 1, name: params[0], email: params[1] };
          tables.contact.push(row);
          return { changes: 1, lastInsertRowid: row.id };
        }
        if (sql.includes('INSERT INTO grant_assignment')) {
          const row = {
            id: tables.grant_assignment.length + 1,
            grant_id: params[0], role: params[1], name: params[2],
          };
          tables.grant_assignment.push(row);
          return { changes: 1, lastInsertRowid: row.id };
        }
        throw new Error(`Unexpected statement: ${sql}`);
      },
    };
  }
}

const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'node:sqlite') return { DatabaseSync: FakeDatabaseSync };
  return originalLoad.call(this, request, parent, isMain);
};
let seedDemoData;
let demoTablesEmpty;
try {
  ({ seedDemoData, demoTablesEmpty } = require('../dist/seed.js'));
} finally {
  Module._load = originalLoad;
}

test('seeding populates demo rows and a second run adds no duplicates', () => {
  resetTables();
  assert.equal(demoTablesEmpty('unused.db'), true);

  seedDemoData('unused.db');
  const firstCounts = {
    grants: tables.grant_record.length,
    assignments: tables.grant_assignment.length,
    contacts: tables.contact.length,
  };
  assert.equal(firstCounts.grants, 8);
  assert.equal(firstCounts.assignments, 45);
  assert.equal(firstCounts.contacts, 16);
  assert.equal(tables.grant_record.filter((grant) => grant.status === 'ACTIVE').length, 6);
  assert.equal(tables.grant_record.filter((grant) => grant.status === 'CLOSED').length, 2);
  assert.equal(demoTablesEmpty('unused.db'), false);

  seedDemoData('unused.db');
  assert.equal(tables.grant_record.length, firstCounts.grants);
  assert.equal(tables.grant_assignment.length, firstCounts.assignments);
  assert.equal(tables.contact.length, firstCounts.contacts);
});
