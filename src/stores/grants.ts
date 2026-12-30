import type { PmsFinancialLine } from '../financialSummary';
import { CURRENT_ASSIGNMENT_SQL, GRANT_ROLES, GrantRole, expandRoles, grantRoleCode, parseRoles, roleSpellings } from './assignmentModel';
import { SHOWN_ALERT } from '../alertCatalogue';
import { alertIsOnGrant } from './alerts';
import { PROGRAM_OFFICE_OPTIONS } from '../gridControls';
import { ALERT_DISPLAY_ORDER } from '../PaymentRequestsQueue';
import { EmailStore } from './emails';
import { grantRecordId } from './eventModel';
import { AssignedGrantRow, FilterValue, GRANT_PROGRESS_DAYS, GRANT_STATUS_DEFAULTS, GRANT_STATUS_STORE_DEFAULTS, GRANT_STATUS_STORED_VALUES, GROUP_RECORD_COLUMNS, GrantFilters, GrantProgressCounts, GrantRow, GrantStoredFinancials, GridPage, GroupRecordKind, KNOWN_STORED_STATUS_VALUES, PagedRows, filterValues, grantStatusValue, groupByGrant, normalizePage, peopleFilterName } from './grantModel';

// AB#R-92, criteria 1-3: the values of one grant that the list filters read (see listGrantFilterRows). people holds the
// "Name (email)" labels of each people role code; status is the readable status (grantStatusValue).
export interface GrantFilterRow {
  id: number;
  region: string;
  programOffice: string;
  grantProgram: string;
  portfolio: string;
  recipient: string;
  gsModule: string;
  status: string;
  noteTags: string[];
  people: Record<GrantRole, string[]>;
}

// AB#PAM-10, FR-RPT-01: the Type shown for a grant note on the Notes report (the keyword search matches it too).
export const GRANT_NOTE_TYPE = 'Grant note';
export const RECIPIENT_NOTE_TYPE = 'Recipient note';

// The Notes report reads grant and recipient notes as one list. A recipient note has no grant (id 0, no FAIN, no staff); its recipient
// is the name of a grant with the same UEI, else the UEI itself.
const REPORT_NOTES_SQL = `(
  SELECT n.id, n.grant_id, g.fain, g.recipient, n.tag, n.note, n.created_by, n.created_at, n.task_due_date, n.task_status, '${GRANT_NOTE_TYPE}' AS type
    FROM grant_note n JOIN grant_record g ON g.id = n.grant_id
  UNION ALL
  SELECT r.id, 0, '', COALESCE(u.recipient, r.uei), r.tag, r.note, r.created_by, r.created_at, r.task_due_date, r.task_status, '${RECIPIENT_NOTE_TYPE}'
    FROM recipient_note r LEFT JOIN (
      SELECT TRIM(uei) AS uei, MIN(recipient) AS recipient FROM grant_record
       WHERE TRIM(uei) IN (SELECT TRIM(uei) FROM recipient_note) AND TRIM(recipient) <> '' GROUP BY TRIM(uei)
    ) u ON u.uei = TRIM(r.uei)
) n`;

// A fixed text of this file as an SQL string.
const sqlText = (s: string): string => `'${s.replace(/'/g, "''")}'`;

// The text a column sorts by: upper and lower case and outer spaces make no difference.
const sortText = (column: string): string => `LOWER(TRIM(COALESCE(${column}, '')))`;

// Program Office sorts by the text the grid shows, "OHS - HEAD START". A grant with several offices (split by ";") sorts by its first.
const FIRST_OFFICE = "TRIM(SUBSTR(g.program_office, 1, INSTR(g.program_office || ';', ';') - 1))";
const OFFICE_LABEL = `CASE ${FIRST_OFFICE} ${PROGRAM_OFFICE_OPTIONS.map((o) => `WHEN ${sqlText(o.value)} THEN ${sqlText(o.label)}`).join(' ')} ELSE ${FIRST_OFFICE} END`;

// Status sorts by the readable status the grid shows (see grantStatusValue).
const STATUS_LABEL = `CASE ${Object.entries(GRANT_STATUS_STORED_VALUES)
  .map(([label, stored]) => `WHEN LOWER(TRIM(g.status)) IN (${stored.map(sqlText).join(', ')}) THEN ${sqlText(label)}`).join(' ')} ELSE 'unknown' END`;

// Alerts sorts by the first alert the cell shows (the display order of AlertBadges); the same alerts of a grant as activeAlertRows.
const FIRST_ALERT = `COALESCE((SELECT x.name FROM (
    SELECT t.NAME AS name, 1 AS part, a.ID AS id FROM GMPA_ALERT a JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
     WHERE a.GRANT_FAIN = g.fain AND ${SHOWN_ALERT}
       AND NOT (a.SUBJECT_KIND = 'DOCUMENT' AND SUBSTR(a.SUBJECT_KEY, 1, LENGTH(a.GRANT_FAIN) + 1) = a.GRANT_FAIN || ' ')
    UNION ALL
    SELECT t.NAME, 2, a.ID
      FROM (SELECT document_number FROM grant_document_budget WHERE grant_id = g.id
            UNION SELECT document_number FROM grant_ffr_report WHERE grant_id = g.id) d
      CROSS JOIN GMPA_ALERT a ON a.SUBJECT_KEY = d.document_number JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
     WHERE a.SUBJECT_KIND IN ('SF425', 'DOCUMENT') AND ${alertIsOnGrant('g')} AND ${SHOWN_ALERT}
    UNION ALL
    SELECT t.NAME, 3, a.ID
      FROM grant_document_budget d CROSS JOIN GMPA_ALERT a ON a.SUBJECT_KEY = g.fain || ' ' || TRIM(d.document_number)
      JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
     WHERE d.grant_id = g.id AND a.SUBJECT_KIND = 'DOCUMENT' AND a.GRANT_FAIN = g.fain AND ${SHOWN_ALERT}
  ) x ORDER BY CASE x.name ${ALERT_DISPLAY_ORDER.map((name, i) => `WHEN ${sqlText(name)} THEN ${i}`).join(' ')} ELSE ${ALERT_DISPLAY_ORDER.length} END, x.part, x.id LIMIT 1), '')`;

// AB#PAM-14, U-08.3 (G-GRT-15, G-GRT-16, AC2-AC3, FR-GRID-04): the sortable grid columns and their SQL columns. The names come from
// this fixed map, never from input. Project Period sorts by its end date, then its start date.
const GRANT_SORT_COLUMNS: ReadonlyMap<string, string[]> = new Map([
  ['fain', ['g.fain']],
  ['alerts', [FIRST_ALERT]],
  ['recipient', [sortText('g.recipient')]],
  ['grantProgram', [sortText('g.grant_program')]],
  ['programOffice', [sortText(OFFICE_LABEL), sortText('g.program_office')]],
  ['projectPeriod', [sortText('g.project_period_end'), sortText('g.project_period_start')]],
  ['status', [STATUS_LABEL]],
]);

// The sort key of a link: a column above or a role column; anything else is no sort (the default, FAIN A to Z).
export function isGrantSortKey(key: string): boolean {
  return GRANT_SORT_COLUMNS.has(key) || (GRANT_ROLES as readonly string[]).includes(key);
}


// Grant grid, grant record, grid columns and grant financials.
export class GrantStore extends EmailStore {
  // AB#ST-017, FR-GDP-06 (criteria 1, 3): the PMS document number lines of a grant, in stored order. Each line lists the grants
  // its document number links to, in grant number order, with each grant's PMS status (BR-GEN-12, BR-MPA-31); alerts are the
  // active alerts recorded on the document number. The filters (Active / All) are applied by financialSummary.ts.
  listFinancialLines(grantId: number): PmsFinancialLine[] {
    return this.financialLinesByGrant([grantId]).get(grantId) ?? [];
  }

  // The same lines for several grants, by grant id, read in one query each for the lines, their grants and their alerts (the
  // Drawdown Alerts and Carryover Alerts reports).
  financialLinesByGrant(grantIds: number[]): Map<number, PmsFinancialLine[]> {
    const ids = JSON.stringify(grantIds);
    const rows = this.db
      .prepare(
        `SELECT grant_id AS grantId, document_number AS documentNumber, document_status AS documentStatus, fy, can, obligation_start AS obligationStart,
                obligation_end AS obligationEnd, authorized, charged, disbursed, expired
           FROM grant_pms_fco_line WHERE grant_id IN (SELECT value FROM json_each(?)) ORDER BY document_number DESC, id`
      )
      .all(ids) as unknown as (Omit<PmsFinancialLine, 'alerts' | 'grants'> & { grantId: number })[];
    const grantsByDocument = new Map<string, PmsFinancialLine['grants']>();
    for (const g of this.db
      .prepare(
        `SELECT l.document_number AS documentNumber, g.fain AS grantNumber, l.pms_status AS pmsStatus
           FROM grant_pms_fco_line l JOIN grant_record g ON g.id = l.grant_id
          WHERE l.document_number IN (SELECT document_number FROM grant_pms_fco_line WHERE grant_id IN (SELECT value FROM json_each(?)))
          ORDER BY g.fain, l.id`
      )
      .all(ids) as unknown as { documentNumber: string; grantNumber: string; pmsStatus: string }[]) {
      const list = grantsByDocument.get(String(g.documentNumber)) ?? [];
      list.push({ grantNumber: String(g.grantNumber), pmsStatus: String(g.pmsStatus) });
      grantsByDocument.set(String(g.documentNumber), list);
    }
    // AB#FIX-02, criterion 1: the document alerts of the grants, read from GMPA_ALERT (see activeAlertRows).
    const documentAlerts = new Map<string, Set<string>>();
    for (const a of this.activeAlertRows(grantIds)) {
      const key = `${a.grantId} ${a.documentNumber}`;
      documentAlerts.set(key, (documentAlerts.get(key) ?? new Set<string>()).add(a.alert));
    }
    return groupByGrant(rows, (r) => {
      const documentNumber = String(r.documentNumber);
      const linked = documentNumber.trim() === '';
      const alerts = linked ? [] : [...(documentAlerts.get(`${r.grantId} ${documentNumber}`) ?? [])];
      const grants = linked ? [] : (grantsByDocument.get(documentNumber) ?? []);
      return {
        documentNumber,
        documentStatus: String(r.documentStatus),
        alerts,
        fy: String(r.fy),
        can: String(r.can),
        obligationStart: String(r.obligationStart),
        obligationEnd: String(r.obligationEnd),
        authorized: Number(r.authorized),
        charged: Number(r.charged),
        disbursed: Number(r.disbursed),
        expired: r.expired === null ? null : Number(r.expired),
        grants,
      };
    });
  }

  // AB#ST-016, criterion 2 (FR-GDP-05): the recipient state, EIN and UEI details of a grant, as recorded (empty when not recorded).
  grantRecipientDetails(grantId: number): { recipientState: string; businessType: string; ein: string; uei: string; ueiRegistrationStatus: string; ueiExpirationDate: string } {
    const row = this.db
      .prepare(
        `SELECT recipient_state AS recipientState, business_type AS businessType, recipient_ein AS ein, uei, uei_registration_status AS ueiRegistrationStatus,
                uei_expiration_date AS ueiExpirationDate FROM grant_record WHERE id = ?`
      )
      .get(grantId) as unknown as { recipientState: string; businessType: string; ein: string; uei: string; ueiRegistrationStatus: string; ueiExpirationDate: string } | undefined;
    return {
      recipientState: String(row?.recipientState ?? ''),
      businessType: String(row?.businessType ?? ''),
      ein: String(row?.ein ?? ''),
      uei: String(row?.uei ?? ''),
      ueiRegistrationStatus: String(row?.ueiRegistrationStatus ?? ''),
      ueiExpirationDate: String(row?.ueiExpirationDate ?? ''),
    };
  }

  // AB#R-58 (Assignments report layout): the recipient state code of every grant, keyed by grant id, read in one query (as recorded;
  // '' when not recorded). The report shows the full state name.
  grantRecipientStates(): Map<number, string> {
    const rows = this.db
      .prepare('SELECT id, recipient_state AS recipientState FROM grant_record')
      .all() as unknown as { id: number; recipientState: string | null }[];
    return new Map(rows.map((r) => [Number(r.id), String(r.recipientState ?? '').trim()]));
  }

  // AB#ST-061, criterion 1 (UPV2_GRANT.USASPENDING_URL): the grant's stored USASpending address, '' when none is recorded.
  // Read only when the grant record carries the column (the column is synced from UPV2_GRANT); otherwise nothing is shown.
  getGrantUsaspendingUrl(grantId: number): string {
    const columns = this.db.prepare('PRAGMA table_info(grant_record)').all() as unknown as { name: string }[];
    if (!columns.some((c) => String(c.name) === 'usaspending_url')) return '';
    const row = this.db.prepare('SELECT usaspending_url AS url FROM grant_record WHERE id = ?').get(grantId) as unknown as { url: string } | undefined;
    return String(row?.url ?? '').trim();
  }

  // AB#ST-016, criterion 2 (FR-GDP-05): records the recipient's EIN and UEI registration status of a grant (parameterized).
  // Stamps the grant record's Last Updated time, as the other grant record writes do.
  setGrantRecipientRegistration(grantId: number, ein: string, registrationStatus: string): boolean {
    return Number(this.db
      .prepare('UPDATE grant_record SET recipient_ein = ?, uei_registration_status = ?, updated_at = ? WHERE id = ?')
      .run(ein.trim(), registrationStatus.trim(), new Date().toISOString(), grantId).changes) > 0;
  }

  // AB#PAM-15, G-HOME-20 (AC2): the distinct Budget and Project Period End Date values of every grant (not only the user's),
  // so the Home date lists show their full values even when the user has no grants. Empty values are left out.
  listGrantEndDates(): { budgetEnd: string[]; projectEnd: string[] } {
    const rows = this.db
      .prepare('SELECT budget_period_end AS budgetEnd, project_period_end AS projectEnd FROM grant_record')
      .all() as unknown as { budgetEnd: string | null; projectEnd: string | null }[];
    const budgetEnd = new Set<string>();
    const projectEnd = new Set<string>();
    for (const r of rows) {
      const b = String(r.budgetEnd ?? '').trim();
      const p = String(r.projectEnd ?? '').trim();
      if (b !== '') budgetEnd.add(b);
      if (p !== '') projectEnd.add(p);
    }
    return { budgetEnd: [...budgetEnd], projectEnd: [...projectEnd] };
  }

  // AB#PAM-15, G-HOME-27 (AC3): every distinct note tag stored on any grant, so the Home NOTE TAG list has all of them.
  listNoteTags(): string[] {
    const rows = this.db
      .prepare("SELECT DISTINCT tag AS t FROM grant_note WHERE tag IS NOT NULL AND TRIM(tag) <> ''")
      .all() as unknown as { t: string }[];
    return rows.map((r) => String(r.t).trim());
  }

  // Home dashboard, AB#ST-001, FR-HOME-01: the grants the user holds an active GMS, GMO, PO or PAO assignment on (matched
  // by email). Active: started (no start date, or not after today) and not ended (no end date, or not before today), the
  // same rule as the By Contact active scope.
  listAssignedGrants(userEmail: string): AssignedGrantRow[] {
    const email = userEmail.trim().toLowerCase();
    if (email === '') return [];
    const today = new Date().toISOString().slice(0, 10);
    const homeRoles = ['GMS', 'GMO', 'PO', 'PAO', 'GMS Assignment', 'GMO Assignment', 'PO Assignment', 'PAO Assignment'];
    const activeGrantIds = new Set(
      (this.db
        .prepare('SELECT grant_id AS grantId, role, start_date AS startDate, end_date AS endDate FROM grant_assignment WHERE LOWER(TRIM(email)) = ?')
        .all(email) as unknown as { grantId: number; role: string; startDate: string; endDate: string }[])
        .filter((a) =>
          parseRoles(a.role).some((r) => homeRoles.includes(r)) &&
          (a.startDate.slice(0, 10) === '' || a.startDate.slice(0, 10) <= today) &&
          (a.endDate.slice(0, 10) === '' || a.endDate.slice(0, 10) >= today)
        )
        .map((a) => a.grantId)
    );
    if (activeGrantIds.size === 0) return [];
    const rows = (this.db
      .prepare(
        `SELECT g.id AS id, g.fain AS fain, g.recipient AS recipient, g.portfolio AS portfolio, g.region AS region,
                g.grant_program AS grantProgram, g.program_office AS programOffice,
                g.budget_period_end AS budgetPeriodEnd, g.project_period_end AS projectPeriodEnd,
                COALESCE(g.gs_module, '') AS gsModule
         FROM grant_record g
         WHERE EXISTS (SELECT 1 FROM grant_assignment a WHERE a.grant_id = g.id AND LOWER(TRIM(a.email)) = ?)
         ORDER BY g.fain, g.id`
      )
      .all(email) as unknown as Omit<AssignedGrantRow, 'gmo' | 'alerts' | 'noteTags'>[]).filter((r) => activeGrantIds.has(r.id));
    const gmoStmt = this.db.prepare(`SELECT DISTINCT name FROM grant_assignment WHERE grant_id = ? AND (',' || REPLACE(role, ' ', '') || ',') LIKE '%,GMO,%' AND ${CURRENT_ASSIGNMENT_SQL} ORDER BY name`);
    const tagStmt = this.db.prepare("SELECT DISTINCT tag AS t FROM grant_note WHERE grant_id = ? AND tag <> '' ORDER BY tag");
    // AB#FIX-02, criterion 1: the active alerts of the grants listed, read from GMPA_ALERT (see activeAlertRows).
    const alertsByGrant = new Map<number, { alert: string; since: string }[]>();
    for (const a of this.activeAlertRows(rows.map((r) => r.id))) {
      alertsByGrant.set(a.grantId, [...(alertsByGrant.get(a.grantId) ?? []), a]);
    }
    return rows.map((r) => {
      const alertRows = alertsByGrant.get(r.id) ?? [];
      // AB#ST-004, BR-MET-05: the earliest known start day of each alert (alerts without one are left out).
      const alertSince: Record<string, string> = {};
      for (const a of alertRows) {
        if (a.since !== '' && (alertSince[a.alert] === undefined || a.since < alertSince[a.alert])) alertSince[a.alert] = a.since;
      }
      return {
        ...r,
        gmo: (gmoStmt.all(r.id) as unknown as { name: string }[]).map((x) => x.name).join(', '),
        alerts: [...new Set(alertRows.map((x) => x.alert))],
        alertSince,
        noteTags: (tagStmt.all(r.id) as unknown as { t: string }[]).map((x) => x.t),
      };
    });
  }

  // AB#ST-003, criteria 1-2 (FR-HOME-03, BR-MET-04): Grant Progress tiles for the given grants, from the grant event log in
  // the last 30 days up to now. Assumptions: a PAA or NCC event whose status becomes COMPLETE, an SF-425 event whose status
  // becomes APPROVED, and a UEI event whose expiration date moves later are the completed work. Event types are matched by
  // name (word match), since the event log stores the type text. Parameterized; the grant ids are bound values.
  grantProgressCounts(grantIds: number[], now: Date = new Date()): GrantProgressCounts {
    const counts: GrantProgressCounts = { paasCompleted: 0, nccsCompleted: 0, sf425Completed: 0, ueisRenewed: 0 };
    const ids = [...new Set(grantIds)].filter((id) => Number.isInteger(id));
    if (ids.length === 0) return counts;
    const to = now.toISOString();
    const from = new Date(now.getTime() - GRANT_PROGRESS_DAYS * 24 * 60 * 60 * 1000).toISOString();
    // AB#ST-003, criterion 2: grant history may be keyed "g-<id>" or by the bare number, so both forms of each grant id are matched.
    const recordIds = ids.flatMap((id) => [grantRecordId(id), String(id)]);
    const rows = this.db
      .prepare(
        `SELECT event_type AS eventType, old_value AS oldValue, new_value AS newValue FROM event_log
         WHERE record_type = 'grant' AND record_id IN (${recordIds.map(() => '?').join(', ')}) AND created_at >= ? AND created_at <= ?`
      )
      .all(...recordIds, from, to) as unknown as { eventType: string; oldValue: string; newValue: string }[];
    const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
    for (const r of rows) {
      const type = r.eventType.trim();
      const oldText = r.oldValue.trim();
      const newText = r.newValue.trim();
      const oldStatus = oldText.toUpperCase();
      const newStatus = newText.toUpperCase();
      if (/\bPAA\b/i.test(type) && newStatus === 'COMPLETE' && oldStatus !== 'COMPLETE') counts.paasCompleted += 1;
      else if (/\bNCC\b/i.test(type) && newStatus === 'COMPLETE' && oldStatus !== 'COMPLETE') counts.nccsCompleted += 1;
      else if (/\bSF-?425\b/i.test(type) && newStatus === 'APPROVED' && oldStatus !== 'APPROVED') counts.sf425Completed += 1;
      else if (/\bUEI\b/i.test(type) && isDate(oldText) && isDate(newText) && newText > oldText) counts.ueisRenewed += 1;
    }
    return counts;
  }

  // AB#ST-010, criterion 1-2 (FR-GEN-09): the grant ids and portfolio of each not-closed grant that carries the record's
  // value. Closed grants are left out, as in the Grants grid (listGrants), so the Summary card and the grid agree.
  groupRecordGrants(kind: GroupRecordKind, value: string): { id: number; portfolio: string }[] {
    return this.db
      .prepare(
        `SELECT id, portfolio FROM grant_record WHERE ${GROUP_RECORD_COLUMNS[kind]} = ? AND UPPER(TRIM(status)) NOT IN ('CLOSED', 'C') ORDER BY id`
      )
      .all(value) as unknown as { id: number; portfolio: string }[];
  }

  // AB#R-49, criterion 3 (AC4): the ids of every grant that is not CLOSED (any status but CLOSED or C), as the Assignment Alerts report counts them.
  listNotClosedGrantIds(): number[] {
    const rows = this.db
      .prepare("SELECT id FROM grant_record WHERE UPPER(TRIM(COALESCE(status, ''))) NOT IN ('CLOSED', 'C') ORDER BY id")
      .all() as unknown as { id: number }[];
    return rows.map((r) => Number(r.id));
  }

  // AB#ST-007, criterion 2 (FR-GEN-07): the grant record's last change time (ISO); empty when not recorded.
  getGrantUpdatedAt(grantId: number): string {
    const row = this.db.prepare('SELECT updated_at AS d FROM grant_record WHERE id = ?').get(grantId) as unknown as { d: string } | undefined;
    return row?.d ?? '';
  }

  // AB#PAM-11, criterion 4 (FR-GDP-03, FR-GDP-06): the grant's stored amounts and periods, read as recorded (nothing is calculated).
  // Amounts are null when not recorded; dates are yyyy-mm-dd, empty when not recorded. Undefined when the grant does not exist.
  getGrantStoredFinancials(grantId: number): GrantStoredFinancials | undefined {
    const row = this.db
      .prepare(
        `SELECT total_award_amount AS totalAwardAmount, total_obligated AS totalObligated, total_drawn_down AS totalDrawnDown,
                available_balance AS availableBalance, current_budget_start AS currentBudgetStart, current_budget_end AS currentBudgetEnd,
                project_period_start AS projectPeriodStart, project_period_end AS projectPeriodEnd
           FROM grant_record WHERE id = ?`
      )
      .get(grantId) as unknown as {
        totalAwardAmount: number | null; totalObligated: number | null; totalDrawnDown: number | null; availableBalance: number | null;
        currentBudgetStart: string; currentBudgetEnd: string; projectPeriodStart: string; projectPeriodEnd: string;
      } | undefined;
    if (row === undefined) return undefined;
    const amount = (v: number | null) => (v === null || v === undefined ? null : Number(v));
    return {
      totalAwardAmount: amount(row.totalAwardAmount),
      totalObligated: amount(row.totalObligated),
      totalDrawnDown: amount(row.totalDrawnDown),
      availableBalance: amount(row.availableBalance),
      currentBudgetStart: String(row.currentBudgetStart ?? ''),
      currentBudgetEnd: String(row.currentBudgetEnd ?? ''),
      projectPeriodStart: String(row.projectPeriodStart ?? ''),
      projectPeriodEnd: String(row.projectPeriodEnd ?? ''),
    };
  }

  // AB#ST-014, criterion 1 (FR-GDP-03): the current document of each grant, with its PMS budget period (grant_document_budget).
  // The current document is the one whose budget period holds today; otherwise the most recently added one. Grants with no
  // budget row have none. Parameterized; no input is read here.
  // AB#ST-015, criterion 1 (NFR-PRF-02): with a scope (the grant id subquery and its bound values) only the budgets of those grants are read.
  protected currentBudgetByGrant(
    today: string = new Date().toISOString().slice(0, 10),
    scope?: { sql: string; params: unknown[] }
  ): Map<number, { documentNumber: string; budgetStart: string; budgetEnd: string }> {
    const select = 'SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd FROM grant_document_budget';
    const rows = (scope
      ? this.db.prepare(`${select} WHERE grant_id IN (${scope.sql}) ORDER BY id`).all(...scope.params)
      : this.db.prepare(`${select} ORDER BY id`).all()) as unknown as { grantId: number; documentNumber: string; budgetStart: string; budgetEnd: string }[];
    const picked = new Map<number, { row: { documentNumber: string; budgetStart: string; budgetEnd: string }; holds: boolean }>();
    for (const r of rows) {
      const start = String(r.budgetStart ?? '').trim().slice(0, 10);
      const end = String(r.budgetEnd ?? '').trim().slice(0, 10);
      const holds = (start === '' || start <= today) && (end === '' || end >= today);
      const prev = picked.get(Number(r.grantId));
      if (!prev || holds || !prev.holds) {
        picked.set(Number(r.grantId), {
          row: { documentNumber: String(r.documentNumber ?? '').trim(), budgetStart: start, budgetEnd: end },
          holds,
        });
      }
    }
    return new Map([...picked].map(([id, v]): [number, { documentNumber: string; budgetStart: string; budgetEnd: string }] => [id, v.row]));
  }

  // ST-002 AC1/AC2: By Grant rows, excluding CLOSED grants, with filters.
  // AB#ST-039, criterion 1: read in a read-only transaction.
  // from: grants the page has already read. When it holds every match, only the matching ids are read and the rows come from it.
  listGrants(filters: GrantFilters = {}, from?: readonly GrantRow[]): GrantRow[] {
    return this.readTransaction(() => {
      if (from !== undefined) {
        const { where, params } = this.grantWhere(filters);
        const order = this.grantOrder(filters);
        const ids = this.db
          .prepare(`SELECT g.id AS id FROM grant_record g WHERE ${where} ORDER BY ${order.sql}`)
          .all(...params, ...order.params) as unknown as { id: number }[];
        const byId = new Map(from.map((g) => [g.id, g]));
        const rows = ids.map((r) => byId.get(r.id)).filter((g): g is GrantRow => g !== undefined);
        if (rows.length === ids.length) return rows;
      }
      return this.grantRows(filters);
    });
  }

  // AB#R-46, criterion 1 (AC1): the ids of the grants the Total Active Grants tile counts: Open, Pending and Reopened only (the
  // grid's default statuses), so grants with no PMS status (Unknown) and Closed grants are left out.
  listActiveGrantIds(): number[] {
    return this.listGrants({ status: [...GRANT_STATUS_DEFAULTS] }).map((g) => g.id);
  }

  // AB#ST-039, criterion 1 (TR-ARC-03): one page of the By Grant rows (SQL LIMIT and OFFSET, same order as listGrants), with the
  // total number of matching grants. Read in a read-only transaction.
  // AB#PAM-10, criterion 4 (FR-GDP-10) / round 2: exceptId leaves one grant out in SQL (the grant's own row is not one of its
  // associations), so the total and the page both count only the other grants.
  listGrantsPage(filters: GrantFilters, page: GridPage, exceptId?: number): PagedRows<GrantRow> {
    return this.readTransaction(() => ({
      rows: this.grantRows(filters, undefined, page, exceptId),
      total: this.grantCount(filters, exceptId),
    }));
  }

  // Number of grants matching the filters (the same filters as grantRows, without paging).
  protected grantCount(filters: GrantFilters, exceptId?: number): number {
    const { where, params } = this.grantWhere(filters, undefined, exceptId);
    const row = this.db
      .prepare(`SELECT COUNT(*) AS n FROM grant_record g WHERE ${where}`)
      .get(...params) as unknown as { n: number } | undefined;
    return Number(row?.n ?? 0);
  }

  // AB#ST-015, criterion 1 (NFR-PRF-02): the grant filters are applied by the database (bound parameters, indexed where a
  // lookup applies), so a request reads only the grants that match, and only their own assignments, budgets and alerts.
  // Matching rules are the same as the in-memory ones they replace (filterMatches, the alert any-match, grantStatusValue).
  protected grantWhere(filters: GrantFilters, grantId?: number, exceptId?: number): { where: string; params: unknown[] } {
    const clauses: string[] = [];
    const params: unknown[] = [];
    if (grantId !== undefined) {
      clauses.push('g.id = ?');
      params.push(grantId);
    }
    if (exceptId !== undefined) {
      clauses.push('g.id <> ?');
      params.push(exceptId);
    }
    // AB#ST-012, criterion 1: when no status filter is given, the page defaults apply (closed grants are left out). A
    // given status filter shows the grants of the selected statuses; an empty selection applies no status restriction.
    // Readable statuses map to the stored PMS codes or names (grantStatusValue); Unknown is every other stored value.
    const statusValues: string[] = filters.status === undefined ? [...GRANT_STATUS_STORE_DEFAULTS] : filterValues(filters.status);
    const statuses = statusValues.map((s) => s.toLowerCase());
    if (statuses.length > 0) {
      const raw: string[] = [];
      let unknown = false;
      for (const s of statuses) {
        if (s === 'unknown') unknown = true;
        else raw.push(...(GRANT_STATUS_STORED_VALUES[s] ?? []));
      }
      const parts: string[] = [];
      if (raw.length > 0) {
        parts.push(`LOWER(TRIM(g.status)) IN (${raw.map(() => '?').join(', ')})`);
        params.push(...raw);
      }
      if (unknown) {
        parts.push(`LOWER(TRIM(g.status)) NOT IN (${KNOWN_STORED_STATUS_VALUES.map(() => '?').join(', ')})`);
        params.push(...KNOWN_STORED_STATUS_VALUES);
      }
      clauses.push(parts.length === 0 ? '0 = 1' : `(${parts.join(' OR ')})`);
    }
    // AB#ST-010, AC5 / AB#ST-012, FR-GRID-02: multi-select (exact, any of the selected values) or text (contains) filters.
    const textFilter = (column: string, v: FilterValue | undefined): void => {
      if (Array.isArray(v)) {
        const wanted = filterValues(v).map((x) => x.toLowerCase());
        if (wanted.length === 0) return;
        clauses.push(`LOWER(TRIM(${column})) IN (${wanted.map(() => '?').join(', ')})`);
        params.push(...wanted);
      } else if (v) {
        // '!' is the LIKE escape character.
        const term = v.trim().toLowerCase().replace(/[!%_]/g, (m) => `!${m}`);
        clauses.push(`LOWER(${column}) LIKE ? ESCAPE '!'`);
        params.push(`%${term}%`);
      }
    };
    textFilter('g.portfolio', filters.portfolio);
    textFilter('g.region', filters.region);
    textFilter('g.grant_program', filters.grantProgram);
    textFilter('g.program_office', filters.programOffice);
    textFilter('g.recipient', filters.recipient);
    textFilter('g.gs_module', filters.gsModule);
    textFilter('g.project_period_end', filters.projectEnd);
    // AB#PAM-11, criterion 7 (AC7): Project End Date range, inclusive at both ends (bound yyyy-mm-dd values; a blank end is open).
    const isoDay = (v: string | undefined): string => (v !== undefined && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : '');
    const endFrom = isoDay(filters.projectEndFrom);
    const endTo = isoDay(filters.projectEndTo);
    if (endFrom !== '') {
      clauses.push('SUBSTR(TRIM(g.project_period_end), 1, 10) >= ?');
      params.push(endFrom);
    }
    if (endTo !== '') {
      clauses.push('SUBSTR(TRIM(g.project_period_end), 1, 10) <= ?');
      params.push(endTo);
    }
    textFilter('g.recipient_state', filters.recipientState);
    textFilter('g.business_type', filters.businessType);
    // AB#PAM-10, criterion 2-3: the exact recipient name and UEI of Recipient Detail (bound parameters; trimmed like the grid).
    if (filters.exactRecipient !== undefined) {
      clauses.push('TRIM(g.recipient) = ?');
      params.push(filters.exactRecipient.trim());
    }
    if (filters.exactUei !== undefined) {
      clauses.push('TRIM(g.uei) = ?');
      params.push(filters.exactUei.trim());
    }
    // AB#PAM-24, R-80 criterion 4: the Related Grants Search text matches the FAIN or the grant program (bound, '!' escaped).
    const keywordTerm = (filters.keyword ?? '').trim().toLowerCase();
    if (keywordTerm !== '') {
      const term = `%${keywordTerm.replace(/[!%_]/g, (m) => `!${m}`)}%`;
      clauses.push("(LOWER(g.fain) LIKE ? ESCAPE '!' OR LOWER(COALESCE(g.grant_program, '')) LIKE ? ESCAPE '!')");
      params.push(term, term);
    }
    // AB#ST-010, AC5 (Alert filter): a grant matches when one of its active alert types is selected.
    const alertWanted = filterValues(filters.alert).map((x) => x.toLowerCase());
    if (alertWanted.length > 0) {
      // AB#FIX-02, criterion 1: a grant matches when one of its active alerts (GMPA_ALERT, by type name) is selected: an alert on its
      // FAIN, or an SF-425 or document alert on one of its document numbers.
      if (this.alertTablesExist()) {
        const named = alertWanted.map(() => '?').join(', ');
        clauses.push(
          `g.id IN (SELECT g2.id FROM grant_record g2 JOIN GMPA_ALERT a ON a.GRANT_FAIN = g2.fain
                    JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE WHERE LOWER(TRIM(t.NAME)) IN (${named}) AND ${SHOWN_ALERT}
                    UNION
                    SELECT d.grant_id FROM (SELECT grant_id, document_number FROM grant_document_budget
                                            UNION SELECT grant_id, document_number FROM grant_ffr_report) d
                    JOIN GMPA_ALERT a ON a.SUBJECT_KEY = d.document_number AND a.SUBJECT_KIND IN ('SF425', 'DOCUMENT')
                    JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
                    JOIN grant_record g3 ON g3.id = d.grant_id AND ${alertIsOnGrant('g3')} WHERE LOWER(TRIM(t.NAME)) IN (${named}) AND ${SHOWN_ALERT})`
        );
        params.push(...alertWanted, ...alertWanted);
      } else {
        clauses.push('0 = 1');
      }
    }
    const noteTags = filterValues(filters.noteTag).map((x) => x.toLowerCase());
    if (noteTags.length > 0) {
      clauses.push(`EXISTS (SELECT 1 FROM grant_note n WHERE n.grant_id = g.id AND LOWER(TRIM(n.tag)) IN (${noteTags.map(() => '?').join(', ')}))`);
      params.push(...noteTags);
    }
    // ponytail: grant tasks are not stored yet, so a picked task status matches no grant; filter on them once they are.
    if (filterValues(filters.taskStatus).length > 0) clauses.push('0 = 1');
    // AB#ST-039, criterion 1 (NFR-PRF-02): the role filters (GMS, GMO, PO, PAO, AO, PI/PD) are matched in SQL against the grant's
    // assignments, so a page of grants is limited by the database. A grant matches when one of its assignments holds the role
    // and a name that passes the filter (the same rules as filterMatches).
    const roleFilters: [GrantRole, FilterValue | undefined][] = [
      ['GMS', filters.gms],
      ['GMO', filters.gmo],
      ['PO', filters.po],
      ['PAO', filters.pao],
      ['AO', filters.ao],
      ['PI/PD', filters.pipd],
    ];
    for (const [role, f] of roleFilters) {
      if (filterValues(f).length === 0) continue;
      // Stored roles are comma-separated; the role must be one whole value of the list (case-sensitive, as in expandRoles).
      // AB#R-40, criterion 2 (AC2): the AO filter also matches "Grant ADO" (roleSpellings), the same people as the AO column.
      const spellings = roleSpellings(role);
      params.push(...spellings.map((s) => `,${s},`));
      let nameTest: string;
      if (Array.isArray(f)) {
        // AB#PAM-11, criterion 6 (AC6): a "Name (email)" value matches by its name.
        const wanted = filterValues(f).map((x) => peopleFilterName(x).toLowerCase());
        nameTest = `LOWER(TRIM(a.name)) IN (${wanted.map(() => '?').join(', ')})`;
        params.push(...wanted);
      } else {
        const term = peopleFilterName(f ?? '').toLowerCase().replace(/[!%_]/g, (m) => `!${m}`);
        nameTest = "LOWER(a.name) LIKE ? ESCAPE '!'";
        params.push(`%${term}%`);
      }
      clauses.push(
        `EXISTS (SELECT 1 FROM grant_assignment a WHERE a.grant_id = g.id AND (${spellings.map(() => "INSTR(',' || REPLACE(a.role, ' ', '') || ',', ?) > 0").join(' OR ')}) AND ${nameTest} AND ${CURRENT_ASSIGNMENT_SQL})`
      );
    }
    return { where: clauses.length === 0 ? '1 = 1' : clauses.join(' AND '), params };
  }

  // AB#PAM-14, U-08.3 (AC1-AC3): the ORDER BY of the grid: the chosen column in the chosen direction, then FAIN and the grant id.
  // FAIN ascending when no sort is given (or the sort key is unknown). A role column sorts by the first name shown in its cell
  // (the alphabetically first name of the role, as the cell lists them); a grant with nobody in the role has no name, and
  // those grants go last in both directions (AC3). Role codes are bound as a JSON list of the stored roles that carry the code.
  protected grantOrder(filters: GrantFilters): { sql: string; params: unknown[] } {
    // Without the alert tables no grant has an alert, so there is nothing to sort by.
    const key = filters.sort !== undefined && isGrantSortKey(filters.sort) && (filters.sort !== 'alerts' || this.alertTablesExist())
      ? filters.sort
      : 'fain';
    const dir = key === filters.sort && filters.sortDir === 'desc' ? 'DESC' : 'ASC';
    const items: { sql: string; params: unknown[] }[] = [];
    if ((GRANT_ROLES as readonly string[]).includes(key)) {
      const roles = this.assignmentRoles().filter((r) => parseRoles(r).some((x) => grantRoleCode(x) === key));
      const firstName = `(SELECT MIN(LOWER(TRIM(a.name))) FROM grant_assignment a WHERE a.grant_id = g.id AND +a.role IN (SELECT value FROM json_each(?)) AND TRIM(a.name) <> '' AND ${CURRENT_ASSIGNMENT_SQL})`;
      items.push({ sql: `${firstName} IS NULL ASC`, params: [JSON.stringify(roles)] });
      items.push({ sql: `${firstName} ${dir}`, params: [JSON.stringify(roles)] });
    } else {
      const columns = GRANT_SORT_COLUMNS.get(key) ?? ['g.fain'];
      // Blank values go last in both directions (a FAIN is never blank).
      if (key !== 'fain') items.push({ sql: `${columns[0]} = '' ASC`, params: [] });
      for (const c of columns) items.push({ sql: `${c} ${dir}`, params: [] });
    }
    for (const c of ['g.fain', 'g.id']) items.push({ sql: `${c} ${dir}`, params: [] });
    const seen = new Set<string>();
    const unique = items.filter((i) => (seen.has(i.sql) ? false : (seen.add(i.sql), true)));
    return { sql: unique.map((i) => i.sql).join(', '), params: unique.flatMap((i) => i.params) };
  }

  // Grant rows of the filters (or of one grant id), CLOSED grants left out by the status defaults.
  protected grantRows(filters: GrantFilters, grantId?: number, page?: GridPage, exceptId?: number): GrantRow[] {
    const { where, params } = this.grantWhere(filters, grantId, exceptId);
    // AB#PAM-14, U-08.3 (AC3): the order is set in SQL, so a page is cut from the sorted list.
    const order = this.grantOrder(filters);
    // AB#ST-039, criterion 1 (TR-ARC-03): a page is limited in SQL (LIMIT and OFFSET) in the same order as the full list.
    const p = page === undefined ? undefined : normalizePage(page);
    const limitSql = p === undefined ? '' : ' LIMIT ? OFFSET ?';
    const gridParams: unknown[] = p === undefined ? params : [...params, ...order.params, p.limit, p.offset];
    const scope = { sql: `SELECT g.id FROM grant_record g WHERE ${where}${p === undefined ? '' : ` ORDER BY ${order.sql}${limitSql}`}`, params: gridParams };
    const grants = this.db
      .prepare(
        `SELECT g.id AS id, g.fain AS fain, g.recipient AS recipient, g.region AS region, g.grant_program AS grantProgram,
                g.program_office AS programOffice, g.gs_module AS gsModule, g.status AS status, g.portfolio AS portfolio,
                g.recipient_state AS recipientState, g.business_type AS businessType,
                g.project_period_end AS projectPeriodEnd, g.budget_period_end AS budgetPeriodEnd,
                g.project_period_start AS projectPeriodStart, g.funding_opportunity_number AS fundingOpportunityNumber
         FROM grant_record g WHERE ${where} ORDER BY ${order.sql}${limitSql}`
      )
      .all(...(p === undefined ? [...params, ...order.params] : gridParams)) as unknown as (Omit<GrantRow, 'people' | 'status'> & { status: string; portfolio: string; recipientState: string; businessType: string })[];
    const currentBudget = this.currentBudgetByGrant(undefined, scope);
    // The stored roles that count toward a grid role, each with its role codes. A stored role can be a comma-separated list.
    // AB#FIX-10, criterion 5: a long role name (e.g. "GMS Assignment") lists the name under its role code.
    const codesOf = new Map<string, GrantRole[]>();
    for (const role of this.assignmentRoles()) {
      const codes = parseRoles(role).map(grantRoleCode).filter((c): c is GrantRole => (GRANT_ROLES as readonly string[]).includes(c));
      if (codes.length > 0) codesOf.set(role, codes);
    }
    // AB#ST-015, criterion 1 (NFR-PRF-02): only the assignments of those roles are read, grouped by grant in one pass. The unary plus
    // keeps SQLite on the (grant_id, name, role) index, which already holds them in name order.
    const assignments = this.db
      .prepare(`SELECT grant_id AS grantId, role, name FROM grant_assignment WHERE +role IN (SELECT value FROM json_each(?)) AND grant_id IN (${scope.sql}) AND ${CURRENT_ASSIGNMENT_SQL} ORDER BY grant_id, name`)
      .all(JSON.stringify([...codesOf.keys()]), ...gridParams) as unknown as { grantId: number; role: string; name: string }[];
    const noPeople = (): Record<GrantRole, string[]> => ({ GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] });
    const peopleByGrant = new Map<number, Record<GrantRole, string[]>>();
    for (const a of assignments) {
      let people = peopleByGrant.get(a.grantId);
      if (people === undefined) peopleByGrant.set(a.grantId, (people = noPeople()));
      // AB#R-40, criterion 1: a person stored under both "AO" and "Grant ADO" (or several roles of one code) is listed once.
      for (const code of codesOf.get(a.role) ?? []) if (!people[code].includes(a.name)) people[code].push(a.name);
    }
    const rows: GrantRow[] = grants.map((g) => {
      const people = peopleByGrant.get(g.id) ?? noPeople();
      for (const r of GRANT_ROLES) if (people[r].length > 1) people[r].sort((x, y) => x.localeCompare(y));
      return {
        id: g.id, fain: g.fain, recipient: g.recipient, region: g.region, grantProgram: g.grantProgram,
        programOffice: g.programOffice, gsModule: g.gsModule, people,
        // AB#ST-010, AC4 (BR-GEN-01): the readable status; AC1 / FR-GRT-03: the period end dates.
        status: grantStatusValue(g.status),
        projectPeriodEnd: g.projectPeriodEnd ?? '',
        budgetPeriodEnd: g.budgetPeriodEnd ?? '',
        // AB#ST-014, criterion 1 (FR-GDP-03): the Grant Summary card's fields. Without a budget row the grant's own
        // budget period end is the current one (no start is recorded).
        fundingOpportunityNumber: g.fundingOpportunityNumber ?? '',
        projectPeriodStart: g.projectPeriodStart ?? '',
        currentDocumentNumber: currentBudget.get(g.id)?.documentNumber ?? '',
        currentBudgetStart: currentBudget.get(g.id)?.budgetStart ?? '',
        currentBudgetEnd: currentBudget.has(g.id) ? (currentBudget.get(g.id)?.budgetEnd ?? '') : (g.budgetPeriodEnd ?? ''),
      };
    });
    // The role filters are applied in SQL (grantWhere), so every row returned here already matches them.
    return rows;
  }

  // AB#ST-012, criterion 1: distinct Portfolio values of the not-closed grants (the choices of the Portfolio filter).
  listGrantPortfolios(): string[] {
    return (this.db
      .prepare("SELECT DISTINCT portfolio AS p FROM grant_record WHERE UPPER(TRIM(status)) NOT IN ('CLOSED', 'C')")
      .all() as unknown as { p: string }[]).map((r) => r.p);
  }

  // AB#PAM-11, criterion 3 (N-02, FR-FLT-04): the distinct region, program office and grant program combinations of the grants.
  // They are the links that narrow the related filters (a picked region or program office). Read in SQL; no grant rows are loaded.
  listGrantFilterLinks(): { region: string; programOffice: string; grantProgram: string }[] {
    return (this.db
      .prepare('SELECT DISTINCT region AS region, program_office AS programOffice, grant_program AS grantProgram FROM grant_record')
      .all() as unknown as { region: string; programOffice: string; grantProgram: string }[]).map((r) => ({
      region: String(r.region ?? '').trim(),
      programOffice: String(r.programOffice ?? '').trim(),
      grantProgram: String(r.grantProgram ?? '').trim(),
    }));
  }

  // AB#R-92, criteria 1-3 (AC3): the values the list filters read, for every grant, in one read per table (no grant rows are built).
  // A scope (grantIds, e.g. the user's assigned grants on Home) limits the read to those grants; without one, every grant is read.
  listGrantFilterRows(grantIds?: number[]): GrantFilterRow[] {
    return this.readTransaction(() => {
      const scoped = grantIds !== undefined;
      const scopeParams: unknown[] = scoped ? [JSON.stringify(grantIds)] : [];
      const grants = this.db
        .prepare(
          `SELECT g.id AS id, TRIM(COALESCE(g.region, '')) AS region, TRIM(COALESCE(g.program_office, '')) AS programOffice,
                  TRIM(COALESCE(g.grant_program, '')) AS grantProgram, TRIM(COALESCE(g.portfolio, '')) AS portfolio,
                  TRIM(COALESCE(g.recipient, '')) AS recipient, TRIM(COALESCE(g.gs_module, '')) AS gsModule, COALESCE(g.status, '') AS status
             FROM grant_record g ${scoped ? 'WHERE g.id IN (SELECT value FROM json_each(?))' : ''} ORDER BY g.id`
        )
        .all(...scopeParams) as unknown as {
          id: number; region: string; programOffice: string; grantProgram: string; portfolio: string; recipient: string; gsModule: string; status: string;
        }[];
      const assignments = this.db
        .prepare(
          `SELECT grant_id AS grantId, role, TRIM(COALESCE(name, '')) AS name, TRIM(COALESCE(email, '')) AS email
             FROM grant_assignment WHERE TRIM(COALESCE(name, '')) <> '' AND ${CURRENT_ASSIGNMENT_SQL}
             ${scoped ? 'AND grant_id IN (SELECT value FROM json_each(?))' : ''}`
        )
        .all(...scopeParams) as unknown as { grantId: number; role: string; name: string; email: string }[];
      const tags = this.db
        .prepare(
          `SELECT DISTINCT grant_id AS grantId, TRIM(tag) AS tag FROM grant_note
            WHERE tag IS NOT NULL AND TRIM(tag) <> '' ${scoped ? 'AND grant_id IN (SELECT value FROM json_each(?))' : ''}`
        )
        .all(...scopeParams) as unknown as { grantId: number; tag: string }[];
      const noPeople = (): Record<GrantRole, string[]> => ({ GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] });
      const peopleByGrant = new Map<number, Record<GrantRole, string[]>>();
      for (const a of assignments) {
        const codes = parseRoles(a.role).map(grantRoleCode).filter((c): c is GrantRole => (GRANT_ROLES as readonly string[]).includes(c));
        if (codes.length === 0) continue;
        // The same "Name (email)" label as the people filters (peopleChoices).
        const label = a.email !== '' ? `${a.name} (${a.email})` : a.name;
        const grantId = Number(a.grantId);
        let byRole = peopleByGrant.get(grantId);
        if (byRole === undefined) peopleByGrant.set(grantId, (byRole = noPeople()));
        for (const code of codes) if (!byRole[code].includes(label)) byRole[code].push(label);
      }
      const tagsByGrant = new Map<number, string[]>();
      for (const t of tags) {
        const grantId = Number(t.grantId);
        tagsByGrant.set(grantId, [...(tagsByGrant.get(grantId) ?? []), t.tag]);
      }
      return grants.map((g) => ({
        id: Number(g.id),
        region: String(g.region),
        programOffice: String(g.programOffice),
        grantProgram: String(g.grantProgram),
        portfolio: String(g.portfolio),
        recipient: String(g.recipient),
        gsModule: String(g.gsModule),
        status: grantStatusValue(String(g.status)),
        noteTags: tagsByGrant.get(Number(g.id)) ?? [],
        people: peopleByGrant.get(Number(g.id)) ?? noPeople(),
      }));
    });
  }

  // AB#ST-012, FR-GRID-02: distinct State/Territory or Business Type values of the not-closed grants (the choices of the
  // Recipients filters). The column is picked from a fixed map, never from input.
  listGrantFilterValues(field: 'recipientState' | 'businessType'): string[] {
    const column = field === 'recipientState' ? 'recipient_state' : 'business_type';
    return (this.db
      .prepare(`SELECT DISTINCT ${column} AS v FROM grant_record WHERE UPPER(TRIM(status)) NOT IN ('CLOSED', 'C')`)
      .all() as unknown as { v: string }[]).map((r) => r.v);
  }

  // AB#PAM-11, criterion 2: the distinct recipient names of the grants (the Recipient filter's choices), read in SQL.
  listGrantRecipients(): string[] {
    return (this.db
      .prepare("SELECT DISTINCT TRIM(recipient) AS r FROM grant_record WHERE TRIM(recipient) <> '' ORDER BY TRIM(recipient)")
      .all() as unknown as { r: string }[]).map((r) => String(r.r));
  }

  // The distinct stored roles of the assignments, found one index step per role (a DISTINCT would read every assignment).
  protected assignmentRoles(): string[] {
    return (this.db
      .prepare(
        `WITH RECURSIVE r(role) AS (
           SELECT MIN(role) FROM grant_assignment
           UNION ALL SELECT (SELECT MIN(a.role) FROM grant_assignment a WHERE a.role > r.role) FROM r WHERE r.role IS NOT NULL)
         SELECT role FROM r WHERE role IS NOT NULL`
      )
      .all() as unknown as { role: string }[]).map((r) => r.role);
  }

  // The distinct recipient names of the not-closed grants (the Contacts By Recipient filter's choices).
  listOpenRecipientNames(): string[] {
    const { where, params } = this.grantWhere({});
    return (this.db
      .prepare(`SELECT DISTINCT g.recipient AS r FROM grant_record g WHERE ${where}`)
      .all(...params) as unknown as { r: string }[]).map((r) => String(r.r));
  }

  // AB#PAM-11, criterion 6 (AC6, FR-FLT-04): the grantor staff who hold a role (GMS, GMO, PO, PAO, AO, PI/PD), one entry per name and
  // email, read in SQL (distinct) so the people filters do not depend on the grid rows. The role match is the one grantWhere uses.
  listGrantPeople(role: string): { name: string; email: string }[] {
    // AB#R-40, criterion 2: the AO choices also list the "Grant ADO" people (roleSpellings), as the AO column and filter do.
    const spellings = new Set(roleSpellings(role));
    const roles = this.assignmentRoles().filter((r) => parseRoles(r).some((x) => spellings.has(x.replace(/ /g, ''))));
    // The plain columns are read distinct (straight from the role index); the few names left are trimmed and joined in SQL.
    return (this.db
      .prepare(
        `SELECT DISTINCT TRIM(name) AS name, LOWER(TRIM(email)) AS email
           FROM (SELECT DISTINCT role, name, email FROM grant_assignment WHERE role IN (SELECT value FROM json_each(?)) AND ${CURRENT_ASSIGNMENT_SQL})
          WHERE TRIM(name) <> ''
          ORDER BY TRIM(name), LOWER(TRIM(email))`
      )
      .all(JSON.stringify(roles)) as unknown as { name: string; email: string }[]).map((r) => ({
      name: String(r.name),
      email: String(r.email ?? ''),
    }));
  }

  // AB#ST-023, FR-REC-01: the Business Type of each grant's recipient, by grant id (blank when not recorded). No input is read here.
  grantBusinessTypes(): Map<number, string> {
    const rows = this.db
      .prepare('SELECT id, business_type AS businessType FROM grant_record ORDER BY id')
      .all() as unknown as { id: number; businessType: string }[];
    return new Map(rows.map((r) => [Number(r.id), String(r.businessType ?? '').trim()] as [number, string]));
  }

  // AB#ST-015, criteria 2-3 (FR-GRID-05, PAM_USER_GRID_PREFERENCE): the optional grid columns a user chose for a grid
  // (stored keys, comma-separated); null when the user has chosen none. Parameterized queries only.
  getGridColumns(userEmail: string, gridId: string): string[] | null {
    const row = this.db
      .prepare('SELECT COLUMN_KEYS AS keys FROM PAM_USER_GRID_PREFERENCE WHERE USER_EMAIL = ? AND GRID_ID = ?')
      .get(userEmail.trim().toLowerCase(), gridId) as unknown as { keys: string } | undefined;
    return row === undefined ? null : row.keys.split(',').filter((k) => k !== '');
  }

  // AB#ST-015, AC2/AC3: saves the user's column choice for a grid (one row per user and grid).
  setGridColumns(userEmail: string, gridId: string, keys: string[]): void {
    this.db
      .prepare(
        `INSERT INTO PAM_USER_GRID_PREFERENCE (USER_EMAIL, GRID_ID, COLUMN_KEYS, UPDATED_AT) VALUES (?, ?, ?, ?)
         ON CONFLICT(USER_EMAIL, GRID_ID) DO UPDATE SET COLUMN_KEYS = excluded.COLUMN_KEYS, UPDATED_AT = excluded.UPDATED_AT`
      )
      .run(userEmail.trim().toLowerCase(), gridId, keys.join(','), new Date().toISOString());
  }

  // AB#ST-015, criterion 1: the Portfolio of every grant (the Portfolio column of the Grants grid), keyed by grant id.
  grantPortfolios(): Record<number, string> {
    const rows = this.db.prepare('SELECT id, portfolio FROM grant_record').all() as unknown as { id: number; portfolio: string }[];
    return Object.fromEntries(rows.map((r) => [r.id, r.portfolio]));
  }

  // AB#ST-015, criterion 1 (NFR-PRF-02): one grant, read by its id. AB#P-01, criterion 6 (FR-GEN-03): no status default is applied,
  // so Grant Detail opens for closed grants too (an empty status selection applies no status restriction).
  // AB#ST-039, criterion 1: read in a read-only transaction.
  getGrant(id: number): GrantRow | undefined {
    return this.readTransaction(() => this.grantRows({ status: [] }, id)[0]);
  }

  // AB#PAM-10, FR-RPT-01 (Notes report): every grant and recipient note, newest first, then by type and id (AB#R-60, criterion 2). The
  // report filters and pages this list in code (AB#R-61). Each note carries its grant's people by role code (roles expanded as in grantRows).
  listGrantNoteRows(): GrantNoteRow[] {
    const notes = this.db
      .prepare(
        `SELECT n.grant_id AS grantId, n.fain, n.recipient, n.type, n.tag, n.note AS text,
                n.created_by AS createdBy, n.created_at AS createdAt, n.task_due_date AS taskDue, n.task_status AS taskStatus
           FROM ${REPORT_NOTES_SQL} ORDER BY n.created_at DESC, n.type, n.id`
      )
      .all() as unknown as Omit<GrantNoteRow, 'people'>[];
    const grantIds = [...new Set(notes.map((n) => Number(n.grantId)))];
    const assignments: { grantId: number; role: string; name: string }[] = [];
    // Chunks keep the number of bound values under the SQLite limit.
    for (let i = 0; i < grantIds.length; i += 500) {
      const chunk = grantIds.slice(i, i + 500);
      assignments.push(...(this.db
        .prepare(
          `SELECT grant_id AS grantId, role, name FROM grant_assignment WHERE grant_id IN (${chunk.map(() => '?').join(', ')}) AND ${CURRENT_ASSIGNMENT_SQL} ORDER BY name`
        )
        .all(...chunk) as unknown as { grantId: number; role: string; name: string }[]));
    }
    const emptyPeople = (): Record<GrantRole, string[]> => ({ GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] } as Record<GrantRole, string[]>);
    const peopleByGrant = new Map<number, Record<GrantRole, string[]>>();
    for (const a of expandRoles(assignments)) {
      const people = peopleByGrant.get(a.grantId) ?? emptyPeople();
      const code = grantRoleCode(a.role);
      if (code in people) people[code as GrantRole].push(a.name);
      peopleByGrant.set(a.grantId, people);
    }
    return notes.map((n) => {
      const grantId = Number(n.grantId);
      const people = peopleByGrant.get(grantId) ?? emptyPeople();
      for (const r of GRANT_ROLES) people[r].sort((x, y) => x.localeCompare(y));
      return { ...n, grantId, people };
    });
  }
}

// AB#PAM-10, FR-RPT-01 (Notes report): one note with its FAIN, recipient and people (the Notes grid's columns). A recipient note
// has grant id 0, no FAIN and no people.
export interface GrantNoteRow {
  grantId: number;
  fain: string;
  recipient: string;
  // 'Grant note' or 'Recipient note'.
  type: string;
  tag: string;
  text: string;
  createdBy: string;
  // The note's creation time (ISO text, as stored).
  createdAt: string;
  // The note's task: its due date (yyyy-mm-dd) and status; empty when the note has no task.
  taskDue: string;
  taskStatus: string;
  people: Record<GrantRole, string[]>;
}
