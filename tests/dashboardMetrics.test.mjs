import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { readDashboardMetrics } from '../src/dashboardMetrics.ts';
import { allowedGroups } from '../src/routes/access.ts';
import { setNavContextSource, topNav } from '../src/layout.ts';

test('Dashboard Metrics aggregates PAM totals and sorted grouped counts', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'pam-dashboard-metrics-'));
  const dbPath = join(dir, 'pam.sqlite');
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      CREATE TABLE grant_record (program_office TEXT);
      CREATE TABLE contact (id INTEGER);
      CREATE TABLE grant_assignment (id INTEGER);
      CREATE TABLE grant_ffr_report (id INTEGER);
      CREATE TABLE grant_alert (active INTEGER, alert_type TEXT);
      INSERT INTO grant_record VALUES ('Office B'), ('Office A'), ('Office B'), (''), (NULL);
      INSERT INTO contact VALUES (1), (2);
      INSERT INTO grant_assignment VALUES (1), (2), (3);
      INSERT INTO grant_ffr_report VALUES (1);
      INSERT INTO grant_alert VALUES (1, 'Type B'), (1, 'Type A'), (1, 'Type B'), (0, 'Inactive');
    `);
  } finally {
    db.close();
  }

  try {
    const metrics = readDashboardMetrics(dbPath);
    assert.deepEqual(metrics.tiles.map(({ key, label, count }) => ({ key, label, count })), [
      { key: 'grants', label: 'Grants', count: 5 },
      { key: 'contacts', label: 'Contacts', count: 2 },
      { key: 'assignments', label: 'Assignments', count: 3 },
      { key: 'sf425', label: 'SF-425 Reports', count: 1 },
      { key: 'alerts', label: 'Active Alerts', count: 3 },
    ]);
    assert.deepEqual(metrics.grantsByProgramOffice, [
      { label: 'Office B', count: 2 },
      { label: 'Not recorded', count: 2 },
      { label: 'Office A', count: 1 },
    ]);
    assert.deepEqual(metrics.alertsByType, [
      { label: 'Type B', count: 2 },
      { label: 'Type A', count: 1 },
    ]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('Dashboard Metrics navigation and route access are limited to OGM Tech users', () => {
  setNavContextSource(() => ({ path: '/dashboard-metrics', userName: 'Test User', groups: [] }));
  assert.equal(topNav('/dashboard-metrics').includes('href="/dashboard-metrics"'), false);

  setNavContextSource(() => ({ path: '/dashboard-metrics', userName: 'Test User', groups: ['OGM_TECH_USERS'] }));
  assert.equal(topNav('/dashboard-metrics').includes('href="/dashboard-metrics"'), true);
  assert.deepEqual(allowedGroups('GET', '/dashboard-metrics'), ['OGM_TECH_USERS']);
  assert.deepEqual(allowedGroups('POST', '/dashboard-metrics'), []);

  setNavContextSource(() => undefined);
});
