import { DatabaseSync } from 'node:sqlite';

// Letters, digits and underscores only, so a name is always safe to place in SQL. Both the PAM upper-case table names and
// lower-case test tables are accepted.
export const IDENTIFIER = /^[A-Za-z][A-Za-z0-9_]*$/;

// AB#ST-048, criterion 3: the column that marks a row edited in PAM. Such a row survives the nightly full refresh.
const MANUAL_FLAG_COLUMN = 'IS_MANUALLY_DEFINED';

// AB#ST-015, criterion 3: loads rows into a staging copy of the table, validates them, and only then replaces the table
// content in one transaction. A failed load or validation leaves the prior data in the table and drops the staging copy.
// Table and column names are fixed in code, never taken from input; they are checked anyway before use in SQL.
export function replaceTableFromStaging(
  db: DatabaseSync,
  table: string,
  columns: readonly string[],
  rows: ReadonlyArray<ReadonlyArray<string | number | null>>,
  validateRows: (rows: ReadonlyArray<ReadonlyArray<string | number | null>>) => void
): number {
  if (!IDENTIFIER.test(table) || columns.length === 0 || !columns.every((c) => IDENTIFIER.test(c))) {
    throw new Error('Invalid table or column name.');
  }
  const staging = `${table}_STAGING`;
  const columnList = columns.join(', ');
  const placeholders = columns.map(() => '?').join(', ');
  db.exec(`DROP TABLE IF EXISTS ${staging}`);
  db.exec(`CREATE TABLE ${staging} AS SELECT ${columnList} FROM ${table} WHERE 0`);
  try {
    // Validation runs before any row is written, so an invalid load never reaches the live table.
    validateRows(rows);
    const insertStaging = db.prepare(`INSERT INTO ${staging} (${columnList}) VALUES (${placeholders})`);
    db.exec('BEGIN');
    try {
      for (const row of rows) insertStaging.run(...row);
      const staged = db.prepare(`SELECT COUNT(*) AS n FROM ${staging}`).get() as unknown as { n: number };
      if (staged.n !== rows.length) throw new Error('Staged row count does not match the load.');
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    // AB#ST-048, criterion 3 (TR-JOB-01): rows edited in PAM (IS_MANUALLY_DEFINED = 1) are not replaced by the nightly refresh.
    // Assumption: the flag, when the live table has it, marks rows that Upstream does not own; they are kept as they are.
    const hasManualFlag = (
      db.prepare(`PRAGMA table_info(${table})`).all() as unknown as { name: string }[]
    ).some((c) => String(c.name) === MANUAL_FLAG_COLUMN);
    const keepManualRows = hasManualFlag ? ` WHERE ${MANUAL_FLAG_COLUMN} IS NOT 1` : '';
    db.exec('BEGIN');
    try {
      db.exec(`DELETE FROM ${table}${keepManualRows}`);
      db.exec(`INSERT INTO ${table} (${columnList}) SELECT ${columnList} FROM ${staging}`);
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    return rows.length;
  } finally {
    db.exec(`DROP TABLE IF EXISTS ${staging}`);
  }
}
