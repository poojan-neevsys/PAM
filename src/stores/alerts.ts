import { SHOWN_ALERT } from '../alertCatalogue';
import { TILE_LEVEL, zonedDate } from '../alertMetricsSnapshot';
import { TREND_DAYS_DEFAULT, pickEarlierCount } from '../metricTrends';
import type { EarlierCount, SavedCount } from '../metricTrends';
import { StoreCore } from './core';
import { PMT_REQ_TAGS, paymentRequestAlertTags } from './paymentModel';

// Whether a document alert (row a, of type t) is on the grant g. The refresh stores the SF-425 alerts without a grant FAIN: they
// belong to the grant of their document number.
export const alertIsOnGrant = (g: string): string => `(${g}.fain = a.GRANT_FAIN OR (a.GRANT_FAIN IS NULL AND t.NAME LIKE 'SF-425 %'))`;

// Active alerts (GMPA_ALERT) read for grants, recipients and documents.
export class AlertStore extends StoreCore {
  // AB#PAM-10, criterion 5 (FR-GDP-04, BR-MPA-70) / round 3 (performance): the payment request alert cards of one grant, read in SQL.
  // Only the requests routed to one of the grant's document numbers are read. The links are the ones grantsForDocument uses: the
  // grant's budgets, SF-425 reports, upstream documents and PMS lines, and the SF-425 / document alerts of its FAIN. A card is an
  // undecided request whose due time is Overdue, Due Soon or Pending (needs-routing alone gives no card). Values are bound parameters.
  listGrantPaymentRequestAlertCards(grantId: number, now: Date = new Date()): { id: number; requestNumber: string; tag: string }[] {
    if (!this.hasTable('PAM_WF_PAYMENT_REQUEST') || !this.hasTable('grant_record')) return [];
    const t = 'PAM_WF_PAYMENT_REQUEST';
    const docSources: string[] = [];
    const params: number[] = [];
    for (const table of ['grant_document_budget', 'grant_ffr_report', 'grant_upstream_document', 'grant_pms_fco_line']) {
      if (!this.hasTable(table)) continue;
      docSources.push(`SELECT document_number AS d FROM ${table} WHERE grant_id = ?`);
      params.push(grantId);
    }
    if (this.alertTablesExist()) {
      docSources.push(
        "SELECT a.SUBJECT_KEY AS d FROM GMPA_ALERT a JOIN grant_record g ON g.fain = a.GRANT_FAIN WHERE g.id = ? AND a.SUBJECT_KIND IN ('SF425', 'DOCUMENT')"
      );
      params.push(grantId);
    }
    if (docSources.length === 0) return [];
    const rows = this.db
      .prepare(
        `SELECT ID AS id, REQUEST_REF AS requestNumber, COALESCE(STATUS, '') AS status, ${this.blankIfMissing(t, 'DUE_AT')} AS dueAt
           FROM ${t}
          WHERE REQUEST_REF IS NOT NULL AND REQUEST_REF <> ''
            AND TRIM(${this.blankIfMissing(t, 'ROUTED_DOCUMENT_NUMBER')}) <> ''
            AND TRIM(${this.blankIfMissing(t, 'ROUTED_DOCUMENT_NUMBER')}) IN (SELECT d FROM (${docSources.join(' UNION ')}))
          ORDER BY RECEIVED_AT DESC, ID DESC`
      )
      .all(...params) as unknown as { id: number; requestNumber: string; status: string; dueAt: string }[];
    const cards: { id: number; requestNumber: string; tag: string }[] = [];
    for (const r of rows) {
      const tags = paymentRequestAlertTags({ status: String(r.status ?? ''), decision: '', dueAt: String(r.dueAt ?? '') }, now);
      const tag = tags.find((x) => x === PMT_REQ_TAGS.overdue || x === PMT_REQ_TAGS.dueSoon || x === PMT_REQ_TAGS.pending);
      if (tag !== undefined) cards.push({ id: Number(r.id), requestNumber: String(r.requestNumber), tag });
    }
    return cards;
  }

  // AB#ST-008, criteria 1-2 (FR-GRT-01, FR-GEN-05): every active grant alert with the day it became active (yyyy-mm-dd, empty
  // when unknown). The Grants metric tiles count these per grant; parameterized, no input is read here.
  // AB#FIX-02, criterion 1: read from GMPA_ALERT joined to GMPA_ALERT_TYPE. One entry per grant and alert; the earliest day kept.
  // The scope limits the read to the given alert names or grants.
  listActiveGrantAlerts(scope: { names?: readonly string[]; grantIds?: number[] } = {}): { grantId: number; alert: string; since: string }[] {
    const byKey = new Map<string, { grantId: number; alert: string; since: string }>();
    for (const r of this.activeAlertRows(scope.grantIds, undefined, scope.names)) {
      const key = JSON.stringify([r.grantId, r.alert]);
      const prev = byKey.get(key);
      if (prev === undefined) byKey.set(key, { grantId: r.grantId, alert: r.alert, since: r.since });
      else if (r.since !== '' && (prev.since === '' || r.since < prev.since)) prev.since = r.since;
    }
    return [...byKey.values()];
  }

  // AB#R-49, criterion 2 (BR-MET-01): the counts the daily snapshot saved exactly 30 days ago (Eastern days): by alert name, and by tile
  // key for the Grants page tiles. Empty when nothing was saved for that day.
  savedTileCounts(now: Date = new Date()): Map<string, number> {
    if (!this.hasTable('GMPA_METRIC') || !this.hasTable('GMPA_METRIC_LEVEL') || !this.hasTable('GMPA_ALERT_TYPE')) return new Map();
    const today = zonedDate(now);
    const rows = this.db
      .prepare(
        `SELECT t.NAME AS key, m.METRIC_COUNT AS n FROM GMPA_METRIC m JOIN GMPA_ALERT_TYPE t ON t.CODE = m.ALERT_TYPE_CODE
          WHERE m.METRIC_DATE = date(?, ?)
         UNION ALL SELECT ALERT_TYPE_CODE, METRIC_COUNT FROM GMPA_METRIC_LEVEL WHERE METRIC_DATE = date(?, ?) AND GROUP_LEVEL = ?`
      )
      .all(today, `-${TREND_DAYS_DEFAULT} days`, today, `-${TREND_DAYS_DEFAULT} days`, TILE_LEVEL) as unknown as { key: string; n: number }[];
    return new Map(rows.map((r) => [r.key, Number(r.n)]));
  }

  // AB#R-77, criteria 1-2 (FR-GEN-05): the earlier count of each Grants tile key, from the counts the daily snapshot saved before today
  // (Eastern days). The earlier count is the newest one at least 30 days old, else the oldest one (pickEarlierCount). days is the real
  // age of the count used. Keys with no saved count before today are absent.
  savedTileTrends(now: Date = new Date()): Map<string, EarlierCount> {
    if (!this.hasTable('GMPA_METRIC') || !this.hasTable('GMPA_METRIC_LEVEL') || !this.hasTable('GMPA_ALERT_TYPE')) return new Map();
    const today = zonedDate(now);
    const rows = this.db
      .prepare(
        `SELECT t.NAME AS key, m.METRIC_DATE AS d, m.METRIC_COUNT AS n FROM GMPA_METRIC m JOIN GMPA_ALERT_TYPE t ON t.CODE = m.ALERT_TYPE_CODE
          WHERE m.METRIC_DATE < ?
         UNION ALL SELECT ALERT_TYPE_CODE, METRIC_DATE, METRIC_COUNT FROM GMPA_METRIC_LEVEL WHERE METRIC_DATE < ? AND GROUP_LEVEL = ?`
      )
      .all(today, today, TILE_LEVEL) as unknown as { key: string; d: string; n: number }[];
    const byKey = new Map<string, SavedCount[]>();
    for (const r of rows) {
      const list = byKey.get(r.key) ?? [];
      list.push({ date: String(r.d), count: Number(r.n) });
      byKey.set(r.key, list);
    }
    const result = new Map<string, EarlierCount>();
    for (const [key, history] of byKey) {
      const earlier = pickEarlierCount(history, today, TREND_DAYS_DEFAULT);
      if (earlier !== null) result.set(key, earlier);
    }
    return result;
  }

  // AB#FIX-02, criterion 1 (FR-ALR-01, TR-DAT-08): the active alerts, read from GMPA_ALERT joined to GMPA_ALERT_TYPE (the rows the
  // nightly alert refresh writes). The alert is the type name (as sf425ReportTiles reads it). A grant holds every active alert whose
  // GRANT_FAIN is its FAIN (AB#P-06, criterion 8): the grant-level rows (documentNumber ''), whatever their subject kind, and the
  // SF-425 and document alerts on its document numbers (grant budgets and SF-425 reports).
  // Active: the refresh deletes an alert it no longer calculates (see nightlyAlertRefresh.ts, the cleared alerts), so every stored row
  // is active. since is the day raised (yyyy-mm-dd, empty when unknown). grantIds limits the result when given. Empty until the
  // refresh has created the tables. Parameterized; the ids are bound values.
  // grantScope (AB#PAM-10, criterion 3) is a grant id subquery with its bound values, used instead of a list of ids.
  // names limits the result to those alert names.
  protected activeAlertRows(
    grantIds?: number[],
    grantScope?: { sql: string; params: unknown[] },
    names?: readonly string[]
  ): { grantId: number; alert: string; documentNumber: string; since: string }[] {
    if (!this.alertTablesExist()) return [];
    const ids = grantIds === undefined ? undefined : [...new Set(grantIds)].filter((id) => Number.isInteger(id));
    if (ids !== undefined && ids.length === 0) return [];
    const idParams: unknown[] = ids !== undefined ? [JSON.stringify(ids)] : (grantScope?.params ?? []);
    const nameParams: unknown[] = names === undefined ? [] : [JSON.stringify(names.map((n) => n.trim().toLowerCase()))];
    const params = [...idParams, ...nameParams];
    const idSql = ids !== undefined ? 'SELECT value FROM json_each(?)' : grantScope?.sql;
    const inScope = (column: string) => (idSql === undefined ? '' : ` AND ${column} IN (${idSql})`);
    const shown = ` AND ${SHOWN_ALERT}${names === undefined ? '' : ' AND LOWER(TRIM(t.NAME)) IN (SELECT value FROM json_each(?))'}`;
    // AB#P-06, criterion 8: a document alert of the refresh with a composite subject key ("<FAIN> <document number>", the drawdown
    // rules) is read by the document query below, not as a grant-level row, so each one is listed once with its document number.
    const byFain = this.db
      .prepare(
        `SELECT g.id AS grantId, t.NAME AS alert, '' AS documentNumber, a.RAISED_AT AS raisedAt
         FROM GMPA_ALERT a
         JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
         JOIN grant_record g ON g.fain = a.GRANT_FAIN
         WHERE NOT (a.SUBJECT_KIND = 'DOCUMENT' AND SUBSTR(a.SUBJECT_KEY, 1, LENGTH(a.GRANT_FAIN) + 1) = a.GRANT_FAIN || ' ')${inScope('g.id')}${shown}
         ORDER BY a.ID`
      )
      .all(...params) as unknown as { grantId: number; alert: string; documentNumber: string; raisedAt: string }[];
    // AB#P-06, criterion 8 (FR-ALR-01): a document alert stored with the subject key "<FAIN> <document number>" and its FAIN is
    // read against the grant of that FAIN and its document number (the grant's budget documents), so the alert shows on the grant,
    // its Grants Alerts column, Home and its document lines, and the document number is kept with it.
    const byFainDocument = this.db
      .prepare(
        `SELECT DISTINCT g.id AS grantId, t.NAME AS alert, TRIM(d.document_number) AS documentNumber, a.RAISED_AT AS raisedAt
         FROM GMPA_ALERT a
         JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
         JOIN grant_record g ON g.fain = a.GRANT_FAIN
         JOIN grant_document_budget d ON d.grant_id = g.id AND a.SUBJECT_KEY = g.fain || ' ' || TRIM(d.document_number)
         WHERE a.SUBJECT_KIND = 'DOCUMENT' AND a.GRANT_FAIN IS NOT NULL${inScope('g.id')}${shown}`
      )
      .all(...params) as unknown as { grantId: number; alert: string; documentNumber: string; raisedAt: string }[];
    // With a grant scope the documents of those grants are read first, then their alerts (CROSS JOIN keeps that order).
    const documents = `(SELECT grant_id, document_number FROM grant_document_budget WHERE 1 = 1${inScope('grant_id')}
               UNION SELECT grant_id, document_number FROM grant_ffr_report WHERE 1 = 1${inScope('grant_id')}) d`;
    const byDocument = this.db
      .prepare(
        `SELECT d.grant_id AS grantId, t.NAME AS alert, a.SUBJECT_KEY AS documentNumber, a.RAISED_AT AS raisedAt
         FROM ${idSql === undefined ? `GMPA_ALERT a JOIN ${documents}` : `${documents} CROSS JOIN GMPA_ALERT a`} ON d.document_number = a.SUBJECT_KEY
         JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE
         -- A document number can repeat across grants: the alert belongs only to the grant with the alert's FAIN.
         JOIN grant_record g ON g.id = d.grant_id AND ${alertIsOnGrant('g')}
         WHERE a.SUBJECT_KIND IN ('SF425', 'DOCUMENT')${shown}
         ORDER BY a.ID`
      )
      .all(...idParams, ...idParams, ...nameParams) as unknown as { grantId: number; alert: string; documentNumber: string; raisedAt: string }[];
    return [...byFain, ...byDocument, ...byFainDocument]
      .map((r) => ({
        grantId: Number(r.grantId),
        alert: String(r.alert),
        documentNumber: String(r.documentNumber ?? '').trim(),
        since: String(r.raisedAt ?? '').trim().slice(0, 10),
      }))
      .sort((x, y) => x.grantId - y.grantId || x.alert.localeCompare(y.alert) || x.documentNumber.localeCompare(y.documentNumber));
  }

  // AB#PAM-10, round 2 (NFR-PRF): the distinct active alert names of one grant, read with the grant id bound in SQL (the
  // Grant Detail right rail), so the page does not load every grant's alerts.
  listActiveAlertNamesOfGrant(grantId: number): string[] {
    return [...new Set(this.activeAlertRows([grantId]).map((a) => a.alert))];
  }

  // AB#FIX-02, criterion 1: the nightly refresh creates GMPA_ALERT and GMPA_ALERT_TYPE; reads return nothing until both exist.
  protected alertTablesExist(): boolean {
    return this.hasTable('GMPA_ALERT') && this.hasTable('GMPA_ALERT_TYPE');
  }

  // AB#FIX-02, criterion 1: the active alert names of each application number (PAA or NCC) of a grant, or of every grant, from
  // GMPA_ALERT (subject kind APPLICATION, on the grant's FAIN). Parameterized.
  protected applicationAlerts(grantId?: number): (grantId: number, applicationNumber: string) => string[] {
    const byApplication = new Map<string, Set<string>>();
    if (this.alertTablesExist()) {
      const rows = this.db
        .prepare(
          `SELECT g.id AS grantId, a.SUBJECT_KEY AS applicationNumber, t.NAME AS alert
             FROM GMPA_ALERT a JOIN GMPA_ALERT_TYPE t ON t.CODE = a.ALERT_TYPE_CODE JOIN grant_record g ON g.fain = a.GRANT_FAIN
            WHERE a.SUBJECT_KIND = 'APPLICATION'${grantId === undefined ? '' : ' AND g.id = ?'}
            ORDER BY a.ID`
        )
        .all(...(grantId === undefined ? [] : [grantId])) as unknown as { grantId: number; applicationNumber: string; alert: string }[];
      for (const r of rows) {
        const key = `${r.grantId} ${r.applicationNumber}`;
        const names = byApplication.get(key) ?? new Set<string>();
        byApplication.set(key, names.add(String(r.alert)));
      }
    }
    return (id, applicationNumber) => [...(byApplication.get(`${id} ${applicationNumber}`) ?? [])];
  }

  // ST-026 AC1: document number of the active alert that the template (by id) matches on the grant.
  getAlertDocumentNumber(grantId: number, templateId: number): string {
    // AB#FIX-02, criterion 1: the template's alert type matched against the grant's active alerts (GMPA_ALERT).
    const template = this.db
      .prepare('SELECT alert_type AS alertType FROM gmpa_email_template WHERE id = ?')
      .get(templateId) as unknown as { alertType: string } | undefined;
    if (template === undefined) return '';
    const wanted = String(template.alertType).trim().toLowerCase();
    return this.activeAlertRows([grantId]).find((a) => a.documentNumber !== '' && a.alert.trim().toLowerCase() === wanted)?.documentNumber ?? '';
  }

  // Records (or updates) the active alert of the grant with the document number it is on.
  // AB#ST-004, BR-MET-05: the day the alert became active is recorded (active_since). A new alert starts today; an alert
  // that is already active keeps its start day; an inactive alert that is set active again starts again today.
  setAlertDocument(grantId: number, alertType: string, documentNumber: string): void {
    const today = new Date().toISOString().slice(0, 10);
    const row = this.db.prepare('SELECT id FROM grant_alert WHERE grant_id = ? AND alert_type = ? ORDER BY id LIMIT 1').get(grantId, alertType) as unknown as { id: number } | undefined;
    if (row) {
      // SQLite reads the active and active_since values as they were before this update.
      this.db
        .prepare(
          "UPDATE grant_alert SET document_number = ?, active = 1, active_since = CASE WHEN active = 1 AND active_since <> '' THEN active_since ELSE ? END WHERE id = ?"
        )
        .run(documentNumber.trim(), today, row.id);
    } else {
      this.db
        .prepare('INSERT INTO grant_alert (grant_id, alert_type, document_number, active_since) VALUES (?, ?, ?, ?)')
        .run(grantId, alertType, documentNumber.trim(), today);
    }
  }
}
