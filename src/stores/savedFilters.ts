import { EventStore } from './events';
import { GRANTS_SAVED_FILTER_GRID, GrantFilters, SAVED_FILTER_FIELDS, filterValues, parseSavedFilterValues } from './grantModel';
import { parseReportSavedValues } from '../reportGrid';

// Saved grid filters.
export class SavedFilterStore extends EventStore {
  // AB#ST-020, FR-FLT-02, criterion 1: the saved filters of one user (PAM_USER_SAVED_FILTER), oldest first. Only the
  // user's own filters are read; the query is parameterized.
  // AB#ST-019, criterion 2: the filters of one grid only (GRID_ID).
  listSavedFilters(userEmail: string, gridId: string = GRANTS_SAVED_FILTER_GRID): { id: number; name: string; filters: GrantFilters; isDefault: boolean }[] {
    const rows = this.db
      .prepare('SELECT ID AS id, NAME AS name, FILTERS AS filters, IS_DEFAULT AS isDefault FROM PAM_USER_SAVED_FILTER WHERE USER_EMAIL = ? AND GRID_ID = ? ORDER BY ID')
      .all(userEmail, gridId) as unknown as { id: number; name: string; filters: string; isDefault: number }[];
    return rows
      .filter((r) => String(r.name).trim() !== '')
      .map((r) => ({
        id: Number(r.id),
        name: String(r.name).trim(),
        filters: parseSavedFilterValues(String(r.filters)),
        isDefault: Number(r.isDefault) === 1,
      }));
  }

  // AB#ST-021, criterion 1 (FR-FLT-03): the user's default saved filter (the first one marked default), or undefined when none.
  defaultSavedFilter(userEmail: string): { id: number; name: string; filters: GrantFilters; isDefault: boolean } | undefined {
    return this.listSavedFilters(userEmail).find((f) => f.isDefault);
  }

  // AB#ST-022, FR-FLT-04, criteria 2-3: the star of a saved filter. A filter that is not the default becomes the only
  // default of the user's filters; the default filter is unset. Only the user's own filter is changed (parameterized).
  // Returns false when the user has no saved filter with this id.
  // AB#PAM-10, FR-FLT-04 (report grids): the only default is per grid, so a report's default does not unset the Grants default.
  toggleSavedFilterDefault(userEmail: string, id: number): boolean {
    const row = this.db
      .prepare('SELECT IS_DEFAULT AS isDefault, GRID_ID AS gridId FROM PAM_USER_SAVED_FILTER WHERE ID = ? AND USER_EMAIL = ?')
      .get(id, userEmail) as unknown as { isDefault: number; gridId: string } | undefined;
    if (row === undefined) return false;
    this.db.exec('BEGIN');
    try {
      this.db.prepare('UPDATE PAM_USER_SAVED_FILTER SET IS_DEFAULT = 0 WHERE USER_EMAIL = ? AND GRID_ID = ?').run(userEmail, row.gridId);
      if (Number(row.isDefault) !== 1) {
        this.db.prepare('UPDATE PAM_USER_SAVED_FILTER SET IS_DEFAULT = 1 WHERE ID = ? AND USER_EMAIL = ?').run(id, userEmail);
      }
      this.db.exec('COMMIT');
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
    return true;
  }

  // AB#ST-022, FR-FLT-04, criteria 5: removes one of the user's saved filters. Returns false when none matches.
  // AB#ST-027, criterion 2 (PERM-12): the id alone is not enough; a filter saved by another user is never matched (so 404).
  deleteSavedFilter(userEmail: string, id: number): boolean {
    const result = this.db
      .prepare('DELETE FROM PAM_USER_SAVED_FILTER WHERE ID = ? AND USER_EMAIL = ?')
      .run(id, userEmail);
    return Number(result.changes) > 0;
  }

  // AB#ST-019, criterion 2 (VAL-22): true when the user already has a saved filter with this name on this grid (the name is
  // compared as trimmed, case-sensitively). Parameterized.
  savedFilterNameTaken(userEmail: string, name: string, gridId: string = GRANTS_SAVED_FILTER_GRID): boolean {
    const row = this.db
      .prepare('SELECT ID AS id FROM PAM_USER_SAVED_FILTER WHERE USER_EMAIL = ? AND GRID_ID = ? AND NAME = ?')
      .get(userEmail, gridId, name.trim());
    return row !== undefined;
  }

  // AB#ST-023, FR-FLT-05 (criteria 1-2): "Save filter" on Grant Detail stores the current filters under a name, as the
  // signed-in user's own filter (PAM_USER_SAVED_FILTER). Only the Grants filter fields with values are kept, as JSON; the
  // name and the JSON are bound parameters. The new filter is not the default unless makeDefault is set (AB#ST-031,
  // criterion 3): then it becomes the only default of the user's filters, in the same transaction as the insert.
  // Returns the new filter's id.
  // AB#ST-019, criteria 1-2: the grid (gridId), the keyword text and the selected tab are stored with the filter.
  addSavedFilter(
    userEmail: string,
    name: string,
    filters: GrantFilters,
    makeDefault = false,
    view: { gridId?: string; keyword?: string; tab?: string } = {}
  ): number {
    const values: Partial<Record<keyof GrantFilters, string[]>> = {};
    for (const f of SAVED_FILTER_FIELDS) {
      const v = filterValues(filters[f]);
      if (v.length > 0) values[f] = v;
    }
    const gridId = view.gridId ?? GRANTS_SAVED_FILTER_GRID;
    const insert = () => this.db
      .prepare('INSERT INTO PAM_USER_SAVED_FILTER (USER_EMAIL, NAME, FILTERS, GRID_ID, KEYWORD, TAB, IS_DEFAULT, CREATED_AT) VALUES (?, ?, ?, ?, ?, ?, 0, ?)')
      .run(
        userEmail,
        name.trim(),
        JSON.stringify(values),
        gridId,
        (view.keyword ?? '').trim().slice(0, 100),
        (view.tab ?? '').trim().slice(0, 100),
        new Date().toISOString()
      );
    if (!makeDefault) return Number(insert().lastInsertRowid);
    this.db.exec('BEGIN');
    try {
      const id = Number(insert().lastInsertRowid);
      this.db.prepare('UPDATE PAM_USER_SAVED_FILTER SET IS_DEFAULT = 0 WHERE USER_EMAIL = ? AND GRID_ID = ?').run(userEmail, gridId);
      this.db.prepare('UPDATE PAM_USER_SAVED_FILTER SET IS_DEFAULT = 1 WHERE ID = ? AND USER_EMAIL = ?').run(id, userEmail);
      this.db.exec('COMMIT');
      return id;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }

  // AB#PAM-10, FR-FLT-02 / FR-FLT-03 (report grids): the saved filters of one report for one user, oldest first. The filter values
  // (JSON of parameter -> values) and the keyword are read as stored; the query is parameterized and limited to the user's rows.
  listReportSavedFilters(userEmail: string, gridId: string): { id: number; name: string; values: Record<string, string[]>; keyword: string; isDefault: boolean }[] {
    const rows = this.db
      .prepare('SELECT ID AS id, NAME AS name, FILTERS AS filters, KEYWORD AS keyword, IS_DEFAULT AS isDefault FROM PAM_USER_SAVED_FILTER WHERE USER_EMAIL = ? AND GRID_ID = ? ORDER BY ID')
      .all(userEmail, gridId) as unknown as { id: number; name: string; filters: string; keyword: string | null; isDefault: number }[];
    return rows
      .filter((r) => String(r.name).trim() !== '')
      .map((r) => ({
        id: Number(r.id),
        name: String(r.name).trim(),
        values: parseReportSavedValues(String(r.filters ?? '')),
        keyword: String(r.keyword ?? ''),
        isDefault: Number(r.isDefault) === 1,
      }));
  }

  // AB#PAM-10, FR-FLT-01 / FR-FLT-02 (report grids): saves the report's current filters under a name, as the user's own filter of
  // that report. The name, the JSON and the keyword are bound parameters. The new filter becomes the report's only default when
  // makeDefault is set (in the same transaction as the insert). Returns the new filter's id.
  addReportSavedFilter(userEmail: string, gridId: string, name: string, values: Record<string, string[]>, keyword: string, makeDefault = false): number {
    const insert = () => this.db
      .prepare('INSERT INTO PAM_USER_SAVED_FILTER (USER_EMAIL, NAME, FILTERS, GRID_ID, KEYWORD, TAB, IS_DEFAULT, CREATED_AT) VALUES (?, ?, ?, ?, ?, ?, 0, ?)')
      .run(userEmail, name.trim(), JSON.stringify(values), gridId, keyword.trim().slice(0, 100), '', new Date().toISOString());
    if (!makeDefault) return Number(insert().lastInsertRowid);
    this.db.exec('BEGIN');
    try {
      const id = Number(insert().lastInsertRowid);
      this.db.prepare('UPDATE PAM_USER_SAVED_FILTER SET IS_DEFAULT = 0 WHERE USER_EMAIL = ? AND GRID_ID = ?').run(userEmail, gridId);
      this.db.prepare('UPDATE PAM_USER_SAVED_FILTER SET IS_DEFAULT = 1 WHERE ID = ? AND USER_EMAIL = ?').run(id, userEmail);
      this.db.exec('COMMIT');
      return id;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
}
