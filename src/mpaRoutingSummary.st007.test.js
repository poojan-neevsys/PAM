const test = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { findDocumentNumberSummary } = require('../dist/mpaRouting.js');

test('findDocumentNumberSummary returns every grant associated with a document number', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE grant_record (
        id INTEGER PRIMARY KEY,
        fain TEXT NOT NULL,
        grant_program TEXT
      );
      CREATE TABLE grant_document_budget (
        grant_id INTEGER NOT NULL,
        document_number TEXT NOT NULL
      );
      INSERT INTO grant_record (id, fain, grant_program) VALUES
        (1, 'FAIN-1', 'Program A'),
        (2, 'FAIN-2', 'Program B');
      INSERT INTO grant_document_budget (grant_id, document_number) VALUES
        (1, 'DOC-7'),
        (2, 'DOC-7');
    `);

    const results = findDocumentNumberSummary(db, ' DOC-7 ').map((grant) => ({
      grantId: grant.grantId,
      fain: grant.fain,
      grantProgram: grant.grantProgram,
    }));
    assert.deepEqual(results, [
      { grantId: 1, fain: 'FAIN-1', grantProgram: 'Program A' },
      { grantId: 2, fain: 'FAIN-2', grantProgram: 'Program B' },
    ]);
  } finally {
    db.close();
  }
});
