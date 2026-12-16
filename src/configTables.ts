import { DatabaseSync } from 'node:sqlite';

// AB#ST-030 (NFR-MNT-02, "Configuration over code"): alert colors and order, request reasons and reference lists are rows in
// the table pam_config_item, not constants in code. Each reader opens the database, makes sure the table exists, seeds the
// default rows once (INSERT OR IGNORE, so an edited row is never reset), then reads the active rows in sort order. A changed
// row is used by the next read, with no code change. To take a value out of use, set its row active = 0 (the row is kept).
// Email templates are in gmpa_email_template and Payment Review Inboxes in payment_review_inbox (see those modules).
//
// This module has no relative imports, so the tests can load it directly.

export const CONFIG_CATEGORY_ALERT_COLOR = 'alert_color';
export const CONFIG_CATEGORY_REQUEST_REASON = 'request_reason';
export const CONFIG_CATEGORY_REFERENCE_LIST = 'reference_list';

// AB#ST-030, criterion 1: default alert order (catalogue IDs 1 to 28, then the calculated alerts). Same names as alertCatalogue.ts.
const DEFAULT_ALERT_NAMES: readonly string[] = [
  'No GMO',
  'No GMS',
  'SF-425 Delinquent',
  'SF-425 Delinquent 14+ Days',
  'SF-425 Review',
  'SF-425 Review 14+ Days',
  'UEI Exp 60 Days',
  'UEI Exp 30 Days',
  'UEI Expired',
  'PAA Active 45+ Days',
  'PAA Active 1+ Year',
  'PAA Past End Date',
  'PAA Open',
  'NCC 90 Days Until Close',
  'NCC 30 Days Until Close',
  'NCC Past End Date',
  'NCC Open',
  'No Draw 120 Days',
  'No Draw 90 Days',
  'No Draw 180+ Days',
  'Full Draw 120 Days',
  'No PO',
  'No PAO',
  'Carryover Available',
  'Closeout Ready',
  'Closeout Period',
  'Closeout Past Due',
  'UEI Exp 120 Days',
  'New Recipient',
  'UEI Registration Missing',
  'PmtReq Needs Routing',
  'PmtReq Overdue',
  'PmtReq Due Soon',
  'PmtReq Pending',
];

// AB#ST-030, criterion 1: default colors, the palette the alert charts use today, applied in alert order.
const DEFAULT_ALERT_COLORS: readonly string[] = ['#1f6feb', '#2da44e', '#d29922', '#cf222e', '#8250df', '#0969da', '#bf3989'];

function ensureSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS pam_config_item (
    category TEXT NOT NULL,
    list_name TEXT NOT NULL DEFAULT '',
    item_key TEXT NOT NULL,
    item_value TEXT NOT NULL DEFAULT '',
    sort_order INTEGER NOT NULL DEFAULT 0,
    active INTEGER NOT NULL DEFAULT 1,
    PRIMARY KEY (category, list_name, item_key)
  )`);
  // AB#ST-030, criterion 1: seed the default alert colors and order. Existing rows (including edited ones) are left as they are.
  const seed = db.prepare(
    'INSERT OR IGNORE INTO pam_config_item (category, list_name, item_key, item_value, sort_order, active) VALUES (?, ?, ?, ?, ?, 1)'
  );
  DEFAULT_ALERT_NAMES.forEach((name, i) => {
    seed.run(CONFIG_CATEGORY_ALERT_COLOR, '', name, DEFAULT_ALERT_COLORS[i % DEFAULT_ALERT_COLORS.length], i + 1);
  });
}

// AB#FIX-02, criterion 3 (TR-JOB-01): creates pam_config_item with its default rows when it is missing, so a load into the
// reference table never refers to a table that does not exist. Existing rows are left as they are.
export function ensureConfigItemSchema(dbPath: string): void {
  const db = new DatabaseSync(dbPath);
  try {
    ensureSchema(db);
  } finally {
    db.close();
  }
}

// Runs the read in one immediate transaction; the database file is opened and closed here.
function inTransaction<T>(dbPath: string, work: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(dbPath);
  try {
    ensureSchema(db);
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work(db);
      db.exec('COMMIT');
      return result;
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }
  } finally {
    db.close();
  }
}

export interface AlertColorRow {
  alert: string;
  color: string;
  order: number;
}

// AB#ST-030, criterion 1: the active alert colors, in the configured order.
export function readAlertColors(dbPath: string): AlertColorRow[] {
  return inTransaction(dbPath, (db) => {
    const rows = db
      .prepare(
        'SELECT item_key AS alert, item_value AS color, sort_order AS sortOrder FROM pam_config_item WHERE category = ? AND active = 1 ORDER BY sort_order, item_key'
      )
      .all(CONFIG_CATEGORY_ALERT_COLOR) as unknown as { alert: string; color: string; sortOrder: number }[];
    return rows.map((r) => ({ alert: r.alert, color: r.color, order: Number(r.sortOrder) }));
  });
}

function readValues(dbPath: string, category: string, listName: string): string[] {
  return inTransaction(dbPath, (db) => {
    const rows = db
      .prepare(
        'SELECT item_value AS value FROM pam_config_item WHERE category = ? AND list_name = ? AND active = 1 ORDER BY sort_order, item_key'
      )
      .all(category, listName) as unknown as { value: string }[];
    return rows.map((r) => r.value);
  });
}

// AB#ST-030, criterion 1: the active request reasons, in the configured order.
export function readRequestReasons(dbPath: string): string[] {
  return readValues(dbPath, CONFIG_CATEGORY_REQUEST_REASON, '');
}

// AB#ST-030, criterion 1: the active values of one reference list (for example "grant-program-status"), in the configured order.
export function readReferenceList(dbPath: string, listName: string): string[] {
  const name = listName.trim();
  if (name === '') return [];
  return readValues(dbPath, CONFIG_CATEGORY_REFERENCE_LIST, name);
}
