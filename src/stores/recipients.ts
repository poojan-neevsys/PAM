import { RECIPIENT_GRID_ALERTS, SHOWN_ALERT } from '../alertCatalogue';
import { GRANT_ROLES, GrantRole } from './assignmentModel';
import { ContactDataStore } from './contacts';
import { EVENT_TYPE_SENT_EMAIL, EXCLUDED_GRANT_EVENTS, EXCLUDED_RECIPIENT_EVENTS, GrantActivityEntry, grantRecordId } from './eventModel';
import { GrantFilters, GrantRow, GridPage, PagedRows, RecipientFilters, RecipientGridGrant, RecipientGridGroup, RecipientRow, filterMatches, filterValues, grantStatusValue, normalizePage } from './grantModel';

// AB#PAM-15, G-REC-14 / G-REC-15 (AC1, AC2): the sort of the Recipients grid: a column key and a direction.
export interface RecipientGridSort {
  key: string;
  dir: 'asc' | 'desc';
}

// The display name of a grid row (a grant with no name shows the UEI text), as read in SQL from the grouped rows (alias grp).
const RECIPIENT_GRID_NAME_SQL = "(CASE WHEN grp.name <> '' THEN grp.name ELSE '[No Recipient Name] for UEI ' || grp.uei END)";

// AB#PAM-15, G-REC-14 / G-REC-15 (AC2): the ORDER BY expression of each sortable column of the Recipients grid (whitelist; no input is
// put into SQL). Alert is not listed, so it is not sortable.
const RECIPIENT_GRID_SORT_SQL: Record<string, string> = {
  recipient: `${RECIPIENT_GRID_NAME_SQL} COLLATE NOCASE`,
  recipientState: 'grp.recipientState COLLATE NOCASE',
  businessType: 'grp.businessType COLLATE NOCASE',
  activeGrants: 'grp.activeGrants',
  closedGrants: 'grp.closedGrants',
  uei: 'grp.uei COLLATE NOCASE',
  daysFromExpiration: 'grp.expiration',
};

// AB#PAM-15, G-REC-14 (AC1): the ORDER BY of the Recipients grid page. Unknown keys sort by Recipient; ties keep the name then UEI order.
function recipientGridOrderSql(sort?: RecipientGridSort): string {
  const key = sort !== undefined && Object.prototype.hasOwnProperty.call(RECIPIENT_GRID_SORT_SQL, sort.key) ? sort.key : 'recipient';
  const dir = sort?.dir === 'desc' ? 'DESC' : 'ASC';
  const column = RECIPIENT_GRID_SORT_SQL[key];
  // Blanks last both ways (a grant count is never blank).
  const blanksLast = key === 'activeGrants' || key === 'closedGrants' ? '' : `COALESCE(${column}, '') = '' ASC, `;
  return `ORDER BY ${blanksLast}${column} ${dir}, ${RECIPIENT_GRID_NAME_SQL} COLLATE NOCASE ASC, grp.uei COLLATE NOCASE ASC`;
}

// Recipients list, recipient grid and recipient metrics.
// AB#R-82: one PAM note of a recipient as the Notes tab reads it (a hidden note is not read).
// parentId is the note it follows up (null for a note of its own); the completion fields are empty for a plain note.
export interface RecipientNoteRecord {
  id: number;
  tag: string;
  text: string;
  createdBy: string;
  createdAt: string;
  taskDueDate: string;
  taskStatus: string;
  parentId: number | null;
  completedBy: string;
  completedAt: string;
}

export class RecipientStore extends ContactDataStore {
  // AB#R-82: the columns of the note actions (follow-up parent, hidden flag, who and when a task was completed), added for existing
  // databases only when they are missing.
  constructor(path: string) {
    super(path);
    const cols = new Set((this.db.prepare('PRAGMA table_info(recipient_note)').all() as unknown as { name: string }[]).map((c) => c.name));
    const added: [string, string][] = [
      ['parent_id', 'INTEGER NULL'],
      ['deleted', 'INTEGER NOT NULL DEFAULT 0'],
      ['completed_by', "TEXT NOT NULL DEFAULT ''"],
      ['completed_at', "TEXT NOT NULL DEFAULT ''"],
    ];
    for (const [col, def] of added) {
      if (!cols.has(col)) this.db.exec(`ALTER TABLE recipient_note ADD COLUMN ${col} ${def}`);
    }
  }

  // AB#R-82, criterion 2: the PAM notes of a recipient (by UEI), newest first, one page at a time. Hidden notes are left out.
  listRecipientNotes(uei: string, limit: number, offset = 0): RecipientNoteRecord[] {
    const rows = this.db
      .prepare(
        `SELECT id, tag, note AS text, created_by AS createdBy, created_at AS createdAt, task_due_date AS taskDueDate,
                task_status AS taskStatus, parent_id AS parentId, completed_by AS completedBy, completed_at AS completedAt
         FROM recipient_note WHERE uei = ? AND deleted = 0 ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`
      )
      .all(uei, Math.max(0, Math.trunc(limit)), Math.max(0, Math.trunc(offset))) as unknown as (Omit<RecipientNoteRecord, 'parentId'> & { parentId: number | null })[];
    return rows.map((r) => ({
      id: Number(r.id),
      tag: String(r.tag ?? ''),
      text: String(r.text ?? ''),
      createdBy: String(r.createdBy ?? ''),
      createdAt: String(r.createdAt ?? ''),
      taskDueDate: String(r.taskDueDate ?? ''),
      taskStatus: String(r.taskStatus ?? ''),
      parentId: r.parentId === null || r.parentId === undefined ? null : Number(r.parentId),
      completedBy: String(r.completedBy ?? ''),
      completedAt: String(r.completedAt ?? ''),
    }));
  }

  // AB#R-82, criterion 2: the number of shown (not hidden) PAM notes of a recipient.
  countRecipientNotes(uei: string): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM recipient_note WHERE uei = ? AND deleted = 0')
      .get(uei) as unknown as { n: number } | undefined;
    return Number(row?.n ?? 0);
  }

  // AB#R-82: one shown note of a recipient by id, for the server checks of Edit, Delete, Follow Up and Complete.
  recipientNoteForAction(id: number, uei: string): { id: number; createdBy: string; parentId: number | null; taskStatus: string } | undefined {
    const row = this.db
      .prepare('SELECT id, created_by AS createdBy, parent_id AS parentId, task_status AS taskStatus FROM recipient_note WHERE id = ? AND uei = ? AND deleted = 0')
      .get(id, uei) as unknown as { id: number; createdBy: string; parentId: number | null; taskStatus: string } | undefined;
    if (!row) return undefined;
    return {
      id: Number(row.id),
      createdBy: String(row.createdBy ?? ''),
      parentId: row.parentId === null || row.parentId === undefined ? null : Number(row.parentId),
      taskStatus: String(row.taskStatus ?? ''),
    };
  }

  // AB#R-82, criterion 1: saves the edited text and tag of a note (the author check is in the route).
  updateRecipientNote(id: number, note: string, tag: string): void {
    this.db.prepare('UPDATE recipient_note SET note = ?, tag = ? WHERE id = ?').run(note, tag, id);
  }

  // AB#R-82, criterion 2: hides a note (deleted = 1); the record stays in the table.
  hideRecipientNote(id: number): void {
    this.db.prepare('UPDATE recipient_note SET deleted = 1 WHERE id = ?').run(id);
  }

  // AB#R-82, criterion 3: a follow-up is a note whose parent_id is the note it answers; it is not a task.
  addRecipientReply(userEmail: string, uei: string, parentId: number, note: string, tag: string): void {
    const now = new Date().toISOString();
    this.db
      .prepare('INSERT INTO recipient_note (uei, note, tag, created_by, created_at, parent_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(uei, note, tag, userEmail.trim().toLowerCase(), now, parentId);
  }

  // AB#R-82, criterion 4: a task is marked Completed (saving who and when) or In Progress again (Open, completion cleared).
  setRecipientTaskCompletion(id: number, userEmail: string, completed: boolean): void {
    if (completed) {
      this.db
        .prepare("UPDATE recipient_note SET task_status = 'Completed', completed_by = ?, completed_at = ? WHERE id = ?")
        .run(userEmail.trim().toLowerCase(), new Date().toISOString(), id);
    } else {
      this.db.prepare("UPDATE recipient_note SET task_status = 'Open', completed_by = '', completed_at = '' WHERE id = ?").run(id);
    }
  }

  // AB#PAM-10, criteria 3 and 5 (FR-REC-03): the grants of one recipient, by its exact name and, when given, its exact UEI, as a
  // grant id subquery with its bound values. Recipients with the same name and different UEIs are kept apart.
  protected recipientGrantScope(name: string, uei?: string): { sql: string; params: unknown[] } {
    const where = this.grantWhere({ status: [], exactRecipient: name, exactUei: uei });
    return { sql: `SELECT g.id AS id FROM grant_record g WHERE ${where.where}`, params: where.params };
  }

  // AB#PAM-10, criterion 3 (FR-REC-03): how many grants a recipient has (every status), and the first of them by FAIN then id (the grant
  // the summary card reads). Counted and selected in SQL; no grant list is read. A blank name has no grants.
  recipientGrantSummary(name: string, uei?: string): { count: number; firstGrantId: number | undefined } {
    if (name.trim() === '') return { count: 0, firstGrantId: undefined };
    return this.readTransaction(() => {
      const scope = this.recipientGrantScope(name, uei);
      const count = this.db
        .prepare(`SELECT COUNT(*) AS n FROM (${scope.sql})`)
        .get(...scope.params) as unknown as { n: number } | undefined;
      const first = this.db
        .prepare(`SELECT g.id AS id FROM grant_record g WHERE g.id IN (${scope.sql}) ORDER BY g.fain, g.id LIMIT 1`)
        .get(...scope.params) as unknown as { id: number } | undefined;
      return { count: Number(count?.n ?? 0), firstGrantId: first === undefined ? undefined : Number(first.id) };
    });
  }

  // AB#PAM-15, G-RDP-06 (AC1, FR-REC-03): the Active Grants and Closed Grants counts of one recipient (BR-GEN-11: closed is CLOSED
  // status), and the latest "Last Updated" stamp of its grant records. Counted in SQL; blank name has no grants.
  recipientGrantCounts(name: string, uei?: string): { activeGrants: number; closedGrants: number; lastModified: string } {
    if (name.trim() === '') return { activeGrants: 0, closedGrants: 0, lastModified: '' };
    return this.readTransaction(() => {
      const scope = this.recipientGrantScope(name, uei);
      const row = this.db
        .prepare(
          `SELECT SUM(CASE WHEN LOWER(TRIM(g.status)) IN ('c', 'closed') THEN 0 ELSE 1 END) AS activeGrants,
                  SUM(CASE WHEN LOWER(TRIM(g.status)) IN ('c', 'closed') THEN 1 ELSE 0 END) AS closedGrants,
                  MAX(g.updated_at) AS lastModified
             FROM grant_record g WHERE g.id IN (${scope.sql})`
        )
        .get(...scope.params) as unknown as { activeGrants: number | null; closedGrants: number | null; lastModified: string | null } | undefined;
      return {
        activeGrants: Number(row?.activeGrants ?? 0),
        closedGrants: Number(row?.closedGrants ?? 0),
        lastModified: String(row?.lastModified ?? ''),
      };
    });
  }

  // AB#PAM-10, criterion 3 (FR-REC-03): the distinct alert names of every grant of one recipient (the Alert filter choices), read in SQL.
  listRecipientAlertNames(name: string, uei?: string): string[] {
    if (name.trim() === '') return [];
    return this.readTransaction(() =>
      [...new Set(this.activeAlertRows(undefined, this.recipientGrantScope(name, uei)).map((a) => a.alert))].sort((x, y) => x.localeCompare(y))
    );
  }

  // ST-017 AC2: History tab of a recipient (keyed by recipient name), minus excluded event types.
  listRecipientHistory(recipient: string): { event: string; createdAt: string }[] {
    return this.listEvents('recipient', recipient).map((e) => ({ event: e.eventType, createdAt: e.createdAt }));
  }

  // AB#ST-027, criteria 1-2 (FR-REC-05): the Recipient History event log, newest first. It holds the recipient's Sent Email
  // events and its UEI events (UEI data pulled into PAM, UEI expiration changes, UEI expired), recorded on the recipient and
  // on its grants. Grant Sent Email events are left out, since each one has a recipient event already. Excluded event types
  // are left out as in the recipient and grant histories. Parameterized; the recipient name and grant keys are bound values.
  // AB#PAM-10, criterion 5 (FR-REC-05): with a UEI, only the grants of that recipient name and UEI are read, and no recipient-record
  // event is kept (those are kept per name only).
  listRecipientActivity(recipient: string, uei?: string): GrantActivityEntry[] {
    const isUei = (eventType: string) => /\bUEI\b/i.test(eventType.trim());
    const scope = this.recipientGrantScope(recipient, uei);
    const grantIds = (this.db
      .prepare(scope.sql)
      .all(...scope.params) as unknown as { id: number }[]).map((g) => Number(g.id));
    const grantKeys = grantIds.flatMap((id) => [grantRecordId(id), String(id)]);
    const columns = `SELECT id, record_type AS recordType, record_id AS recordId, event_type_id AS eventTypeId, event_type AS eventType,
                user_name AS user, field, old_value AS oldValue, new_value AS newValue, comment, created_at AS createdAt,
                email_id AS emailId FROM event_log WHERE`;
    type Row = GrantActivityEntry & { id: number };
    const recipientRows: Row[] = uei !== undefined ? [] : (this.db
      .prepare(`${columns} record_type = 'recipient' AND record_id = ?`)
      .all(recipient) as unknown as Row[]);
    const grantRows = grantKeys.length === 0
      ? []
      : (this.db
          .prepare(`${columns} record_type = 'grant' AND record_id IN (${grantKeys.map(() => '?').join(', ')})`)
          .all(...grantKeys) as unknown as Row[]);
    const fromRecipient = recipientRows.filter((e) =>
      !EXCLUDED_RECIPIENT_EVENTS.includes(Number(e.eventTypeId)) &&
      (Number(e.eventTypeId) === EVENT_TYPE_SENT_EMAIL || isUei(e.eventType)));
    const fromGrants = grantRows.filter((e) => !EXCLUDED_GRANT_EVENTS.includes(Number(e.eventTypeId)) && isUei(e.eventType));
    return [...fromRecipient, ...fromGrants]
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : Number(b.id) - Number(a.id)))
      .map((e) => ({ ...e, emailId: Number(e.emailId ?? 0) }));
  }

  // ST-003 AC2: only recipients with at least one grant that is not CLOSED.
  listRecipients(filters: RecipientFilters = {}): RecipientRow[] {
    const grants = this.listGrants({
      portfolio: filters.portfolio,
      region: filters.region,
      grantProgram: filters.grantProgram,
      programOffice: filters.programOffice,
      // AB#ST-012, FR-GRID-02: the Recipients State/Territory and Business Type filters.
      recipientState: filters.recipientState,
      businessType: filters.businessType,
    });
    const byName = new Map<string, GrantRow[]>();
    for (const g of grants) {
      if (!filterMatches(g.recipient, filters.recipient)) continue;
      const list = byName.get(g.recipient) ?? [];
      list.push(g);
      byName.set(g.recipient, list);
    }
    return [...byName.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([name, gs]) => {
        const people = { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] } as Record<GrantRole, string[]>;
        for (const r of GRANT_ROLES) {
          // ST-003 AC3: unique names, alphabetical.
          people[r] = [...new Set(gs.flatMap((g) => g.people[r]))].sort((x, y) => x.localeCompare(y));
        }
        return { name, activeGrants: gs.length, people, grants: gs };
      });
  }

  // AB#ST-024, FR-REC-02 / BR-GEN-11: every grant (CLOSED ones included) with the fields of the Recipients grid. Read-only;
  // the queries have no parameters.
  // AB#ST-039, criterion 1: read in a read-only transaction.
  listRecipientGridGrants(): RecipientGridGrant[] {
    return this.readTransaction(() => this.recipientGridRows());
  }

  // AB#ST-039, criterion 1 (TR-ARC-03): one page of the Recipients grid rows (SQL LIMIT and OFFSET, same order as
  // listRecipientGridGrants), with the total number of grants. Read in a read-only transaction.
  listRecipientGridGrantsPage(page: GridPage): PagedRows<RecipientGridGrant> {
    return this.readTransaction(() => {
      const count = this.db.prepare('SELECT COUNT(*) AS n FROM grant_record').get() as unknown as { n: number } | undefined;
      return { rows: this.recipientGridRows(page), total: Number(count?.n ?? 0) };
    });
  }

  // Recipients grid rows; with a page, only the requested rows are read (and only their active alerts).
  protected recipientGridRows(page?: GridPage): RecipientGridGrant[] {
    const p = page === undefined ? undefined : normalizePage(page);
    const limitSql = p === undefined ? '' : ' LIMIT ? OFFSET ?';
    const rows = this.db
      .prepare(
        `SELECT id, recipient, recipient_state AS recipientState, business_type AS businessType, uei,
                uei_expiration_date AS ueiExpirationDate, status, portfolio, region,
                grant_program AS grantProgram, program_office AS programOffice
         FROM grant_record ORDER BY recipient, fain, id${limitSql}`
      )
      .all(...(p === undefined ? [] : [p.limit, p.offset])) as unknown as {
      id: number; recipient: string; recipientState: string; businessType: string; uei: string;
      ueiExpirationDate: string; status: string; portfolio: string; region: string; grantProgram: string; programOffice: string;
    }[];
    const alertsByGrant = new Map<number, string[]>();
    const addAlert = (grantId: number, alert: string): void => {
      const list = alertsByGrant.get(grantId) ?? [];
      if (!list.includes(alert)) alertsByGrant.set(grantId, [...list, alert]);
    };
    // AB#FIX-02, criterion 1: the badges read the active alerts of GMPA_ALERT (every grant, or only the grants of this page).
    const alertGrantIds = p === undefined ? undefined : rows.map((r) => Number(r.id));
    for (const a of this.activeAlertRows(alertGrantIds)) addAlert(a.grantId, a.alert);
    return rows.map((r) => ({
      id: Number(r.id),
      recipient: String(r.recipient ?? ''),
      recipientState: String(r.recipientState ?? ''),
      businessType: String(r.businessType ?? ''),
      uei: String(r.uei ?? ''),
      ueiExpirationDate: String(r.ueiExpirationDate ?? ''),
      status: grantStatusValue(r.status),
      portfolio: String(r.portfolio ?? ''),
      region: String(r.region ?? ''),
      grantProgram: String(r.grantProgram ?? ''),
      programOffice: String(r.programOffice ?? ''),
      alerts: alertsByGrant.get(Number(r.id)) ?? [],
    }));
  }

  // AB#PAM-10, round 4 (FR-REC-02, NFR-PRF): the Recipients grid query. Grants are grouped by recipient name and UEI (a grant with no
  // name is grouped by its UEI alone). The filters, the search, the Active tab, the sort and the paging all run in the database, so a
  // request reads only the rows of its page. A grant is closed when its readable status is Closed (BR-GEN-11). Values are bound parameters.
  protected recipientGridQuery(
    filters: GrantFilters,
    tab: 'active' | 'all',
    keyword: string
  ): { from: string; params: unknown[]; scope: { where: string; params: unknown[] } } {
    // The Alert filter: the two spellings of a UEI window name the same alert (as in recipientGrid.ts, alertMatchKey).
    // AB#R-26, criterion 3: only the recipient alerts narrow the grid; a grant alert in the request is ignored.
    const recipientAlertKeys = RECIPIENT_GRID_ALERTS.map((a) => a.toLowerCase());
    const alert = filterValues(filters.alert).filter((v) => {
      const t = v.toLowerCase();
      return recipientAlertKeys.includes(t) || /^uei exp(?:iring in)? \d+ days$/.test(t);
    }).flatMap((v) => {
      const t = v.toLowerCase();
      const m = /^uei exp(?:iring in)? (\d+) days$/.exec(t);
      return m ? [`uei exp ${m[1]} days`, `uei expiring in ${m[1]} days`] : [t];
    });
    // Every grant (no status restriction: closed grants count as closed); the rows that name neither a recipient nor a UEI are left out.
    const base = this.grantWhere({ ...filters, status: [], alert });
    const scope = { where: `(${base.where}) AND (TRIM(g.recipient) <> '' OR TRIM(g.uei) <> '')`, params: base.params };
    const groups = `SELECT TRIM(g.recipient) AS name, TRIM(g.uei) AS uei,
        MIN(CASE WHEN TRIM(g.recipient_state) <> '' THEN TRIM(g.recipient_state) END) AS recipientState,
        MIN(CASE WHEN TRIM(g.business_type) <> '' THEN TRIM(g.business_type) END) AS businessType,
        MIN(CASE WHEN TRIM(g.uei_expiration_date) <> '' THEN TRIM(g.uei_expiration_date) END) AS expiration,
        SUM(CASE WHEN LOWER(TRIM(g.status)) IN ('c', 'closed') THEN 0 ELSE 1 END) AS activeGrants,
        SUM(CASE WHEN LOWER(TRIM(g.status)) IN ('c', 'closed') THEN 1 ELSE 0 END) AS closedGrants
       FROM grant_record g
      WHERE ${scope.where}
      GROUP BY TRIM(g.recipient), TRIM(g.uei)`;
    const clauses: string[] = [];
    const params: unknown[] = [...scope.params];
    // AB#ST-024, criterion 4: the Active tab keeps the recipients with at least one grant that is not CLOSED.
    if (tab === 'active') clauses.push('grp.activeGrants > 0');
    // The search matches the recipient name and the UEI (case-insensitive).
    const kw = keyword.trim().toLowerCase();
    if (kw !== '') {
      const like = `%${kw.replace(/[!%_]/g, (m) => `!${m}`)}%`;
      clauses.push("(LOWER(grp.name) LIKE ? ESCAPE '!' OR LOWER(grp.uei) LIKE ? ESCAPE '!')");
      params.push(like, like);
    }
    return { from: `(${groups}) grp WHERE ${clauses.length === 0 ? '1 = 1' : clauses.join(' AND ')}`, params, scope };
  }

  // AB#PAM-10, round 4 (NFR-PRF): the number of Recipients grid rows for the filters, tab and search (counted in SQL).
  countRecipientGridGroups(filters: GrantFilters, tab: 'active' | 'all', keyword: string): number {
    return this.readTransaction(() => {
      const q = this.recipientGridQuery(filters, tab, keyword);
      const row = this.db.prepare(`SELECT COUNT(*) AS n FROM ${q.from}`).get(...q.params) as unknown as { n: number } | undefined;
      return Number(row?.n ?? 0);
    });
  }

  // AB#PAM-15, G-REC-14 / G-REC-15 (AC1, AC2): the Recipients grid sort. The key is a column of the grid (the Recipient name by default);
  // an unknown key falls back to Recipient. dir is asc (up) or desc (down). The sort runs in SQL.
  // Days from Expiration sorts by the UEI expiration date (a later date means more days left, so the order is the same).
  // The Alert column is not sortable (an alert list per recipient).
  // AB#PAM-10, round 4 (FR-REC-02, NFR-PRF): one page of the Recipients grid rows, sorted by display name then UEI, read in SQL
  // (LIMIT and OFFSET). The active alerts are read for the page's rows only, with the grant id list bound in SQL.
  listRecipientGridPage(filters: GrantFilters, tab: 'active' | 'all', keyword: string, page: GridPage, sort?: RecipientGridSort): RecipientGridGroup[] {
    if (!(page.limit > 0)) return [];
    return this.readTransaction(() => {
      const q = this.recipientGridQuery(filters, tab, keyword);
      const rows = this.db
        .prepare(
          `SELECT grp.name AS name, grp.uei AS uei, grp.recipientState AS recipientState, grp.businessType AS businessType,
                  grp.expiration AS expiration, grp.activeGrants AS activeGrants, grp.closedGrants AS closedGrants
             FROM ${q.from}
            ${recipientGridOrderSql(sort)}
            LIMIT ? OFFSET ?`
        )
        .all(...q.params, Math.trunc(page.limit), Math.max(0, Math.trunc(page.offset))) as unknown as {
        name: string; uei: string; recipientState: string; businessType: string; expiration: string; activeGrants: number; closedGrants: number;
      }[];
      if (rows.length === 0) return [];
      // The grants of the page's recipients, then their alerts: one query each, not one per row.
      const keyOf = (name: string, uei: string) => JSON.stringify([name, uei]);
      const grantRows = this.db
        .prepare(
          `SELECT g.id AS id, TRIM(g.recipient) AS name, TRIM(g.uei) AS uei FROM grant_record g
            WHERE ${q.scope.where} AND (TRIM(g.recipient), TRIM(g.uei)) IN (SELECT value ->> 0, value ->> 1 FROM json_each(?))`
        )
        .all(...q.scope.params, JSON.stringify(rows.map((r) => [r.name, r.uei]))) as unknown as { id: number; name: string; uei: string }[];
      const rowOfGrant = new Map(grantRows.map((g) => [Number(g.id), keyOf(g.name, g.uei)]));
      const alertsOf = new Map<string, Set<string>>();
      for (const a of this.activeAlertRows([...rowOfGrant.keys()])) {
        const key = rowOfGrant.get(a.grantId) ?? '';
        alertsOf.set(key, (alertsOf.get(key) ?? new Set<string>()).add(a.alert));
      }
      return rows.map((r): RecipientGridGroup => {
        const name = String(r.name ?? '');
        const uei = String(r.uei ?? '');
        return {
          name,
          uei,
          recipientState: String(r.recipientState ?? ''),
          businessType: String(r.businessType ?? ''),
          expiration: String(r.expiration ?? ''),
          activeGrants: Number(r.activeGrants),
          closedGrants: Number(r.closedGrants),
          // AB#R-26, criterion 2: only the recipient alerts of the grants are shown (a recipient with grant alerts only has none).
          alerts: [...(alertsOf.get(keyOf(name, uei)) ?? [])].filter((a) => RECIPIENT_GRID_ALERTS.includes(a)),
        };
      });
    });
  }

  // AB#PAM-10, round 4 (FR-REC-01, NFR-PRF): the counts behind the Recipients metric tiles and donuts, read in SQL. Recipients are the
  // recipients with a grant that is not CLOSED (the default grant statuses, as listRecipients), grouped by recipient name and UEI, so
  // same-name recipients with different UEIs stay separate (AB#PAM-10, criterion 5). The business type of each recipient is the first
  // non-blank one in grant order (fain, id), else blank. The most urgent UEI alert of each recipient is read on the grant's FAIN.
  recipientMetricAggregates(): {
    recipients: number;
    grants: number;
    businessTypes: { label: string; count: number }[];
    ueiUrgency: { urgency: number; count: number }[];
  } {
    return this.readTransaction(() => {
      const scope = this.grantWhere({});
      const where = scope.where;
      const params = scope.params;
      const totals = this.db
        .prepare(
          `SELECT COUNT(*) AS recipients, COALESCE(SUM(n), 0) AS grants
             FROM (SELECT COUNT(*) AS n FROM grant_record g WHERE ${where} GROUP BY TRIM(g.recipient), TRIM(g.uei))`
        )
        .get(...params) as unknown as { recipients: number; grants: number };
      // AB#PAM-10, criterion 6 / round 4: the first grant of each recipient (name and UEI) whose business type is not blank, in
      // grant order (fain, id). A recipient with no business type recorded gets an empty label (the caller names it).
      const types = this.db
        .prepare(
          `SELECT COALESCE(bt, '') AS label, COUNT(*) AS count
             FROM (SELECT bt, rn FROM (
                     SELECT TRIM(g.business_type) AS bt,
                            ROW_NUMBER() OVER (PARTITION BY TRIM(g.recipient), TRIM(g.uei)
                                               ORDER BY CASE WHEN TRIM(g.business_type) <> '' THEN 0 ELSE 1 END, g.fain, g.id) AS rn
                       FROM grant_record g WHERE ${where}))
            WHERE rn = 1
            GROUP BY label`
        )
        .all(...params) as unknown as { label: string; count: number }[];
      // UEI status: 1 = Expiring 120 Days, 2 = Expiring 60 Days, 3 = Expiring 30 Days, 4 = Expired (the most urgent per recipient).
      const ueiUrgency = this.alertTablesExist()
        ? (this.db
            .prepare(
              `SELECT urg AS urgency, COUNT(*) AS count FROM (
                 SELECT MAX(u.urg) AS urg
                   FROM (SELECT a.GRANT_FAIN AS fain,
                                MAX(CASE t.NAME WHEN 'UEI Exp 120 Days' THEN 1 WHEN 'UEI Exp 60 Days' THEN 2 WHEN 'UEI Exp 30 Days' THEN 3
                                                WHEN 'UEI Expired' THEN 4 ELSE 0 END) AS urg
                           FROM GMPA_ALERT_TYPE t
                           CROSS JOIN GMPA_ALERT a ON t.CODE = a.ALERT_TYPE_CODE
                          WHERE t.NAME IN ('UEI Exp 120 Days', 'UEI Exp 60 Days', 'UEI Exp 30 Days', 'UEI Expired')
                          GROUP BY a.GRANT_FAIN) u
                   -- CROSS JOIN and "+": the few UEI alerts are read first, not every grant in recipient order.
                   CROSS JOIN grant_record g ON g.fain = u.fain
                  WHERE ${where}
                  GROUP BY +TRIM(g.recipient), +TRIM(g.uei))
                WHERE urg > 0
                GROUP BY urg`
            )
            .all(...params) as unknown as { urgency: number; count: number }[])
        : [];
      return {
        recipients: Number(totals.recipients),
        grants: Number(totals.grants),
        businessTypes: types.map((t) => ({ label: String(t.label ?? ''), count: Number(t.count) })),
        ueiUrgency: ueiUrgency.map((u) => ({ urgency: Number(u.urgency), count: Number(u.count) })),
      };
    });
  }

  // AB#PAM-10, round 4 (FR-REC-02, NFR-PRF): the distinct values of each Recipients grid filter, read in SQL (every grant, closed
  // grants included, as the grid's choices always were). Alert choices are the alert names of the grants' FAINs.
  listRecipientGridChoices(): Record<'portfolio' | 'region' | 'grantProgram' | 'programOffice' | 'recipientState' | 'businessType' | 'alert', string[]> {
    const distinct = (column: string): string[] =>
      (this.db.prepare(`SELECT DISTINCT TRIM(${column}) AS v FROM grant_record`).all() as unknown as { v: string }[]).map((r) => String(r.v ?? ''));
    // AB#R-26, criterion 3: the ALERT choices are the recipient alerts only.
    const alert = this.alertTablesExist()
      ? (this.db
          .prepare(
            `SELECT DISTINCT t.NAME AS v FROM GMPA_ALERT a
               JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
               JOIN grant_record g ON g.fain = a.GRANT_FAIN
              WHERE ${SHOWN_ALERT} AND t.NAME IN (${RECIPIENT_GRID_ALERTS.map(() => '?').join(', ')})`
          )
          .all(...RECIPIENT_GRID_ALERTS) as unknown as { v: string }[]).map((r) => String(r.v ?? ''))
      : [];
    return {
      portfolio: distinct('portfolio'),
      region: distinct('region'),
      grantProgram: distinct('grant_program'),
      programOffice: distinct('program_office'),
      recipientState: distinct('recipient_state'),
      businessType: distinct('business_type'),
      alert,
    };
  }
}
