import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { findGrantIdByDocumentNumber, storeUpstreamGrant } from '../dist/mpaRouting.js';

test('storeUpstreamGrant stores the document mapping and does not duplicate an existing assignment', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE grant_record (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        fain TEXT NOT NULL,
        status TEXT,
        recipient TEXT,
        region TEXT,
        grant_program TEXT,
        program_office TEXT,
        gs_module TEXT
      );
      CREATE TABLE grant_assignment (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        grant_id INTEGER NOT NULL,
        role TEXT NOT NULL,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        email TEXT NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL
      );
    `);
    const grant = {
      fain: 'FAIN-1',
      status: 'Active',
      recipient: 'Recipient',
      region: 'Region',
      grantProgram: 'Program',
      programOffice: 'Office',
      gsModule: 'Module',
      assignments: [{ role: 'GMS', name: 'Owner', email: 'owner@example.com', startDate: '2025-01-01', endDate: '' }],
    };

    const firstId = storeUpstreamGrant(db, grant, ' DOC-1 ');
    const secondId = storeUpstreamGrant(db, grant, 'DOC-1');
    const assignmentCount = Number(db.prepare('SELECT COUNT(*) AS count FROM grant_assignment WHERE grant_id = ?').get(firstId).count);

    assert.equal(secondId, firstId);
    assert.equal(findGrantIdByDocumentNumber(db, 'DOC-1'), firstId);
    assert.equal(assignmentCount, 1);
  } finally {
    db.close();
  }
});
