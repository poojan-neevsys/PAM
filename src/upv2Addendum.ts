// AB#ST-045, criterion 1 (TR-DAT-07): the schema addendum applied on top of the existing UPV2_* tables. It adds exactly:
// - UPV2_GRANT.FUNDING_OPPORTUNITY_NUMBER and UPV2_PMS_GRANT_SUMMARY.GRANT_DELIMITED_COUNT (when those tables exist; the
//   UPV2_* tables are synced from Upstream and are not created here);
// - six tables for what the application keeps internally: users (PAM_APP_USER), groups (PAM_APP_GROUP), user-group links
//   (PAM_APP_USER_GROUP), saved filters (PAM_USER_SAVED_FILTER), grid column choices (PAM_USER_GRID_PREFERENCE) and
//   settings (PAM_SETTING).
// The addendum is idempotent: existing tables and columns are kept.
//
// Assumption: pam_mysql_schema_addendum.sql is not in the repository and the store is SQLite, so the addendum is written
// here in SQLite form, with the same definitions the store already uses for these tables.
//
// The user admin and settings modules are loaded on first use (as seed.ts does), so this file has no load-time imports.
import type { DatabaseSync } from 'node:sqlite';

function userAdminModule(): typeof import('./userAdmin') {
  return require('./userAdmin');
}

function settingsModule(): typeof import('./settings') {
  return require('./settings');
}

// The two columns added to the UPV2_* tables when the table exists and the column is missing.
export const UPV2_ADDED_COLUMNS: readonly { table: string; column: string; type: string }[] = [
  { table: 'UPV2_GRANT', column: 'FUNDING_OPPORTUNITY_NUMBER', type: "TEXT NOT NULL DEFAULT ''" },
  { table: 'UPV2_PMS_GRANT_SUMMARY', column: 'GRANT_DELIMITED_COUNT', type: 'INTEGER NOT NULL DEFAULT 0' },
];

// The six tables of the addendum. The user, group, user-group link and setting tables are created by their own modules
// (ensureUserAdminSchema and ensureSettingsSchema); the saved filter and grid column choice tables are created here with
// the same base definition ContactStore uses (ContactStore adds its later columns to them).
export const ADDENDUM_TABLES: readonly string[] = [
  'PAM_APP_USER',
  'PAM_APP_GROUP',
  'PAM_APP_USER_GROUP',
  'PAM_USER_SAVED_FILTER',
  'PAM_USER_GRID_PREFERENCE',
  'PAM_SETTING',
];

const SAVED_FILTER_TABLE_SQL =
  "CREATE TABLE IF NOT EXISTS PAM_USER_SAVED_FILTER (ID INTEGER PRIMARY KEY AUTOINCREMENT, USER_EMAIL TEXT NOT NULL, NAME TEXT NOT NULL, FILTERS TEXT NOT NULL DEFAULT '{}', CREATED_AT TEXT NOT NULL DEFAULT '')";
const GRID_PREFERENCE_TABLE_SQL =
  "CREATE TABLE IF NOT EXISTS PAM_USER_GRID_PREFERENCE (USER_EMAIL TEXT NOT NULL, GRID_ID TEXT NOT NULL, COLUMN_KEYS TEXT NOT NULL DEFAULT '', UPDATED_AT TEXT NOT NULL DEFAULT '', PRIMARY KEY (USER_EMAIL, GRID_ID))";

function tableExists(db: DatabaseSync, table: string): boolean {
  return db.prepare("SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?").get(table) !== undefined;
}

// AB#ST-045, criterion 1: applies the addendum to the database. Safe to run on every start.
export function applyUpv2Addendum(db: DatabaseSync): void {
  for (const { table, column, type } of UPV2_ADDED_COLUMNS) {
    if (!tableExists(db, table)) continue;
    const existing = new Set(
      (db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]).map((c) => String(c.name))
    );
    if (!existing.has(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
  userAdminModule().ensureUserAdminSchema(db);
  settingsModule().ensureSettingsSchema(db);
  db.exec(SAVED_FILTER_TABLE_SQL);
  db.exec(GRID_PREFERENCE_TABLE_SQL);
}
