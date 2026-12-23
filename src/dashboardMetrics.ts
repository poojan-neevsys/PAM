import { DatabaseSync } from 'node:sqlite';
import { SHOWN_ALERT } from './alertCatalogue';

// AB#PAM-11, criteria 1-2 (FR-MGT-01): the Dashboard Metrics page. Every number is an aggregate computed in SQL over the tables PAM
// already keeps (grant_record, contact, grant_assignment, grant_ffr_report, GMPA_ALERT, GMPA_ALERT_TYPE). No table is loaded into
// memory: each query returns one count or one row per group, and the grouped lists are sorted in SQL.

export interface DashboardTile {
  key: string;
  label: string;
  count: number;
}

export interface DashboardBar {
  label: string;
  count: number;
}

export interface DashboardMetrics {
  tiles: DashboardTile[];
  // Grants per program office (the 20 offices with the most grants), largest first.
  grantsByProgramOffice: DashboardBar[];
  // Active alerts per alert type, largest first. Every active alert type is listed, so the counts add up to the Active Alerts tile.
  alertsByType: DashboardBar[];
}

// AB#PAM-18, criterion 1: the active alerts are the stored rows the reports read: GMPA_ALERT joined to GMPA_ALERT_TYPE, with the
// retired and hidden alert codes left out (SHOWN_ALERT). Every stored row is active (the nightly refresh deletes cleared alerts).
const ACTIVE_ALERTS_FROM = `FROM GMPA_ALERT a JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE WHERE ${SHOWN_ALERT}`;

// Counts of the tiles. Each is a single COUNT(*) over one existing table. The alert count needs the alert tables, which the nightly
// refresh creates; until then it is 0.
const TILE_QUERIES: { key: string; label: string; sql: string; needsAlertTables?: boolean }[] = [
  { key: 'grants', label: 'Grants', sql: 'SELECT COUNT(*) AS n FROM grant_record' },
  { key: 'contacts', label: 'Contacts', sql: 'SELECT COUNT(*) AS n FROM contact' },
  { key: 'assignments', label: 'Assignments', sql: 'SELECT COUNT(*) AS n FROM grant_assignment' },
  { key: 'sf425', label: 'SF-425 Reports', sql: 'SELECT COUNT(*) AS n FROM grant_ffr_report' },
  { key: 'alerts', label: 'Active Alerts', sql: `SELECT COUNT(*) AS n ${ACTIVE_ALERTS_FROM}`, needsAlertTables: true },
];

// Ties are ordered by label, with "Not recorded" after the named values (AB#PAM-11, criterion 2: sorted and limited in SQL).
const GRANTS_BY_OFFICE_SQL =
  'SELECT label, n FROM (' +
  "SELECT COALESCE(NULLIF(program_office, ''), 'Not recorded') AS label, COUNT(*) AS n FROM grant_record GROUP BY label" +
  ") ORDER BY n DESC, CASE WHEN label = 'Not recorded' THEN 1 ELSE 0 END ASC, label ASC LIMIT 20";

// AB#PAM-18, criterion 1: the by-type list groups the same active alerts as the total, with no row limit, so it adds up to the total.
const ALERTS_BY_TYPE_SQL =
  'SELECT label, n FROM (' +
  `SELECT COALESCE(NULLIF(TRIM(t.NAME), ''), 'Not recorded') AS label, COUNT(*) AS n ${ACTIVE_ALERTS_FROM} GROUP BY label` +
  ') ORDER BY n DESC, CASE WHEN label = \'Not recorded\' THEN 1 ELSE 0 END ASC, label ASC';

function countOf(db: DatabaseSync, sql: string): number {
  const row = db.prepare(sql).get() as unknown as { n: number } | undefined;
  return Number(row?.n ?? 0);
}

function barsOf(db: DatabaseSync, sql: string): DashboardBar[] {
  const rows = db.prepare(sql).all() as unknown as { label: string; n: number }[];
  return rows.map((r) => ({ label: String(r.label), count: Number(r.n) }));
}

// AB#PAM-18, criterion 1: true when the alert tables exist (they are created by the nightly alert refresh).
function alertTablesExist(db: DatabaseSync): boolean {
  const rows = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('GMPA_ALERT', 'GMPA_ALERT_TYPE')")
    .all() as unknown as { name: string }[];
  return rows.length === 2;
}

// AB#PAM-11, criteria 1-2: reads the Dashboard Metrics figures from the PAM database file (read-only queries).
export function readDashboardMetrics(dbPath: string): DashboardMetrics {
  const db = new DatabaseSync(dbPath);
  try {
    const alertsReady = alertTablesExist(db);
    return {
      tiles: TILE_QUERIES.map((t) => ({
        key: t.key,
        label: t.label,
        count: t.needsAlertTables && !alertsReady ? 0 : countOf(db, t.sql),
      })),
      grantsByProgramOffice: barsOf(db, GRANTS_BY_OFFICE_SQL),
      alertsByType: alertsReady ? barsOf(db, ALERTS_BY_TYPE_SQL) : [],
    };
  } finally {
    db.close();
  }
}
