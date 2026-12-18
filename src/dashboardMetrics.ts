import { DatabaseSync } from 'node:sqlite';

// AB#PAM-11, criteria 1-2 (FR-MGT-01): the Dashboard Metrics page. Every number is an aggregate computed in SQL over the tables PAM
// already keeps (grant_record, contact, grant_assignment, grant_ffr_report, grant_alert). No table is loaded into memory: each query
// returns one count or one row per group, and the grouped lists are sorted and limited in SQL.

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
  // Active alerts per alert type (the 20 types with the most active alerts), largest first.
  alertsByType: DashboardBar[];
}

// Counts of the tiles. Each is a single COUNT(*) over one existing table; the alert count is the active alerts only.
const TILE_QUERIES: { key: string; label: string; sql: string }[] = [
  { key: 'grants', label: 'Grants', sql: 'SELECT COUNT(*) AS n FROM grant_record' },
  { key: 'contacts', label: 'Contacts', sql: 'SELECT COUNT(*) AS n FROM contact' },
  { key: 'assignments', label: 'Assignments', sql: 'SELECT COUNT(*) AS n FROM grant_assignment' },
  { key: 'sf425', label: 'SF-425 Reports', sql: 'SELECT COUNT(*) AS n FROM grant_ffr_report' },
  { key: 'alerts', label: 'Active Alerts', sql: 'SELECT COUNT(*) AS n FROM grant_alert WHERE active = 1' },
];

// Ties are ordered by label, with "Not recorded" after the named values (AB#PAM-11, criterion 2: sorted and limited in SQL).
const GRANTS_BY_OFFICE_SQL =
  'SELECT label, n FROM (' +
  "SELECT COALESCE(NULLIF(program_office, ''), 'Not recorded') AS label, COUNT(*) AS n FROM grant_record GROUP BY label" +
  ") ORDER BY n DESC, CASE WHEN label = 'Not recorded' THEN 1 ELSE 0 END ASC, label ASC LIMIT 20";

const ALERTS_BY_TYPE_SQL =
  'SELECT label, n FROM (' +
  "SELECT COALESCE(NULLIF(alert_type, ''), 'Not recorded') AS label, COUNT(*) AS n FROM grant_alert WHERE active = 1 GROUP BY label" +
  ") ORDER BY n DESC, CASE WHEN label = 'Not recorded' THEN 1 ELSE 0 END ASC, label ASC LIMIT 20";

function countOf(db: DatabaseSync, sql: string): number {
  const row = db.prepare(sql).get() as unknown as { n: number } | undefined;
  return Number(row?.n ?? 0);
}

function barsOf(db: DatabaseSync, sql: string): DashboardBar[] {
  const rows = db.prepare(sql).all() as unknown as { label: string; n: number }[];
  return rows.map((r) => ({ label: String(r.label), count: Number(r.n) }));
}

// AB#PAM-11, criteria 1-2: reads the Dashboard Metrics figures from the PAM database file (read-only queries).
export function readDashboardMetrics(dbPath: string): DashboardMetrics {
  const db = new DatabaseSync(dbPath);
  try {
    return {
      tiles: TILE_QUERIES.map((t) => ({ key: t.key, label: t.label, count: countOf(db, t.sql) })),
      grantsByProgramOffice: barsOf(db, GRANTS_BY_OFFICE_SQL),
      alertsByType: barsOf(db, ALERTS_BY_TYPE_SQL),
    };
  } finally {
    db.close();
  }
}
