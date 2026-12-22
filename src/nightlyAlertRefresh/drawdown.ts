import { DatabaseSync } from 'node:sqlite';
import { wholeDaysBetween } from './applications';
import { grantDocumentKey, isoDay } from './grantRules';
import { AlertCandidate, selectAll, zonedDate } from './shared';

// AB#P-06, criterion 6 (BR-ALR-21 to 23, 40 to 43): the drawdown and closeout alert names (the same names as drawdownAlerts.ts
// and closeoutAlerts.ts, except the Past Due name, which is the catalogue name).
export const NO_DRAWDOWN_90_ALERT = 'No Drawdown 90 Days';

export const NO_DRAWDOWN_120_ALERT = 'No Drawdown 120 Days';

export const NO_DRAWDOWN_180_ALERT = 'No Drawdown 180+ Days';

export const FULL_DRAWDOWN_120_ALERT = 'Full Drawdown 120 Days';

export const CLOSEOUT_READY_RULE_ALERT = 'Closeout Ready';

export const CLOSEOUT_PERIOD_RULE_ALERT = 'Closeout Period';

export const CLOSEOUT_PAST_DUE_RULE_ALERT = 'Closeout Past Due';

// Days are whole days from the first budget start of the document number (drawdown) or from the grant end date (closeout), counted to
// the Eastern day of the run. Drawdown (BR-ALR-40 to 43): the grant's current document number (BR-GEN-04) with Authorized > 0.
// No Drawdown: nothing charged and nothing disbursed, 90 to 119 days, 120 to 179 days, or 180 or more days. Full Drawdown 120 Days:
// charged and disbursed both equal authorized, 120 days or less. Closeout Ready: 1 to 90 days after the grant end date; Closeout Period: 91 to 365 days after it;
// Closeout Past Due: more than 365 days after it. Closeout needs an eligible grant: not CLOSED, no CLOSED document number and
// every SF-425 report submitted (a submit date).
const CLOSEOUT_READY_MAX_DAYS = 90;

const CLOSEOUT_PERIOD_MAX_DAYS = 365;

const NO_DRAWDOWN_90_MIN_DAYS = 90;

const NO_DRAWDOWN_120_MIN_DAYS = 120;

const NO_DRAWDOWN_180_MIN_DAYS = 180;

const FULL_DRAWDOWN_MAX_DAYS = 120;

// One grant and document number (summed over its active PMS lines) with its days since the first budget start.
interface DocumentDrawdownRow {
  grantId: number;
  fain: string;
  documentNumber: string;
  authorized: number | null;
  charged: number | null;
  disbursed: number | null;
  days: number | null;
}

// AB#P-06, criterion 6 and criterion 8 (performance): the SQL window of each drawdown alert. It is a superset of the exact rule
// (documentDrawdownAlert, which still decides the alert in code), so only the document rows of that alert are read.
const DRAWDOWN_SQL_WINDOW: Readonly<Record<string, string>> = {
  [NO_DRAWDOWN_90_ALERT]: 'days >= 90 AND days < 120',
  [NO_DRAWDOWN_120_ALERT]: 'days >= 120 AND days < 180',
  [NO_DRAWDOWN_180_ALERT]: 'days >= 180',
  [FULL_DRAWDOWN_120_ALERT]: 'days <= 120',
};

// The drawdown alert of one document number (BR-ALR-40 to 43) from its days since the first budget start and its amounts. The line
// amounts are summed, so they are compared to the cent.
function documentDrawdownAlert(days: number, authorized: number, charged: number, disbursed: number): string | null {
  const zero = (amount: number): boolean => Math.round(amount * 100) === 0;
  if (authorized <= 0 || zero(authorized)) return null;
  if (zero(charged) && zero(disbursed)) {
    if (days >= NO_DRAWDOWN_180_MIN_DAYS) return NO_DRAWDOWN_180_ALERT;
    if (days >= NO_DRAWDOWN_120_MIN_DAYS) return NO_DRAWDOWN_120_ALERT;
    if (days >= NO_DRAWDOWN_90_MIN_DAYS) return NO_DRAWDOWN_90_ALERT;
    return null;
  }
  if (days <= FULL_DRAWDOWN_MAX_DAYS && zero(authorized - charged) && zero(authorized - disbursed)) return FULL_DRAWDOWN_120_ALERT;
  return null;
}

// AB#P-06, criteria 6 and 8 (BR-ALR-21 to 23, 40 to 43): the candidates of one drawdown alert, one per grant and document number.
// The document rows are summed per grant and document number in SQL, and only the rows that can carry
// this alert (DRAWDOWN_SQL_WINDOW) are read. Only the grant's current document number is read (BR-GEN-04): the data has no current flag, so
// it is the one with the latest budget start, then the latest budget end, then the lowest number (the same document as the Appian flag on
// 98% of the open documents). The days are whole days from the document's first budget start (a budget start
// that is not a real day gives no days, so no alert) to the Eastern day of the run. Only active grants (not CLOSED) and active
// document lines (not CLOSED) are read.
// Assumption: the stored subject key is "<FAIN> <document number>", so one grant and document pair has its own alert and the
// same document number on another grant does not collide (criterion 8: the grant FAIN is kept with the document number).
export function drawdownCandidates(db: DatabaseSync, now: Date, alert: string): AlertCandidate[] {
  const todayDay = isoDay(zonedDate(now));
  const sqlWindow = DRAWDOWN_SQL_WINDOW[alert];
  if (todayDay === '' || sqlWindow === undefined) return [];
  // The days are computed in the inner query (today is the only bound value); the window only names the inner columns.
  const rows = db
    .prepare(
      `SELECT grantId, fain, documentNumber, authorized, charged, disbursed, days FROM (
         SELECT f.grant_id AS grantId, g.fain AS fain, TRIM(f.document_number) AS documentNumber,
                SUM(f.authorized) AS authorized, SUM(f.charged) AS charged, SUM(f.disbursed) AS disbursed,
                ROUND(julianday(?) - julianday(s.firstStart)) AS days
         FROM grant_pms_fco_line f
         JOIN grant_record g ON g.id = f.grant_id
         JOIN (
           SELECT b.grant_id AS grant_id, TRIM(b.document_number) AS doc, MIN(SUBSTR(TRIM(b.budget_start), 1, 10)) AS firstStart,
                  ROW_NUMBER() OVER (
                    PARTITION BY b.grant_id
                    ORDER BY MIN(SUBSTR(TRIM(b.budget_start), 1, 10)) DESC, MAX(SUBSTR(TRIM(b.budget_end), 1, 10)) DESC, TRIM(b.document_number)
                  ) AS place
           FROM grant_document_budget b JOIN grant_record gb ON gb.id = b.grant_id
           WHERE TRIM(b.document_number) <> '' AND UPPER(TRIM(COALESCE(gb.status, ''))) NOT IN ('CLOSED', 'C')
           GROUP BY b.grant_id, TRIM(b.document_number)
         ) s ON s.place = 1 AND s.grant_id = f.grant_id AND s.doc = TRIM(f.document_number)
         WHERE TRIM(f.document_number) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
           AND UPPER(TRIM(COALESCE(f.document_status, ''))) <> 'CLOSED'
         GROUP BY f.grant_id, g.fain, TRIM(f.document_number), s.firstStart
       )
       WHERE ${sqlWindow}
       ORDER BY fain, documentNumber`
    )
    .all(todayDay) as unknown as DocumentDrawdownRow[];
  const out = new Map<string, AlertCandidate>();
  for (const l of rows) {
    const doc = String(l.documentNumber ?? '').trim();
    const fain = String(l.fain ?? '').trim();
    if (doc === '' || fain === '' || l.days === null || l.days === undefined) continue;
    // AB#P-06, criterion 8: a document number can sit on several grants, so each grant and document pair is its own candidate
    // (the subject is the grant FAIN with the document number), and each keeps its own FAIN.
    const pairKey = grantDocumentKey(Number(l.grantId), doc);
    if (out.has(pairKey)) continue;
    const days = Math.round(Number(l.days));
    if (documentDrawdownAlert(days, Number(l.authorized ?? 0), Number(l.charged ?? 0), Number(l.disbursed ?? 0)) !== alert) continue;
    out.set(pairKey, { subjectKey: `${fain} ${doc}`, grantFain: fain });
  }
  return [...out.values()];
}

interface CloseoutGrantRow {
  fain: string;
  projectEnd: string | null;
}

// AB#P-06, criterion 6 (BR-ALR-21 to 23, 40 to 43): the candidates of one closeout alert, one per eligible grant (see the
// assumptions above). Eligibility is filtered in SQL.
export function closeoutCandidates(db: DatabaseSync, now: Date, alert: string): AlertCandidate[] {
  const todayDay = isoDay(zonedDate(now));
  if (todayDay === '') return [];
  const out: AlertCandidate[] = [];
  for (const g of selectAll<CloseoutGrantRow>(
    db,
    `SELECT g.fain AS fain, g.project_period_end AS projectEnd FROM grant_record g
     WHERE UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
       AND NOT EXISTS (
         SELECT 1 FROM grant_pms_fco_line f
         WHERE f.grant_id = g.id AND UPPER(TRIM(COALESCE(f.document_status, ''))) = 'CLOSED'
       )
       AND NOT EXISTS (
         SELECT 1 FROM grant_sf425_report r
         WHERE r.grant_id = g.id AND TRIM(COALESCE(r.submit_date, '')) = ''
       )
     ORDER BY g.fain`
  )) {
    const fain = String(g.fain ?? '').trim();
    const end = isoDay(g.projectEnd);
    if (fain === '' || end === '') continue;
    const daysSinceEnd = wholeDaysBetween(end, todayDay);
    let rule: string | null = null;
    if (daysSinceEnd > 0 && daysSinceEnd <= CLOSEOUT_READY_MAX_DAYS) rule = CLOSEOUT_READY_RULE_ALERT;
    else if (daysSinceEnd > CLOSEOUT_READY_MAX_DAYS && daysSinceEnd <= CLOSEOUT_PERIOD_MAX_DAYS) rule = CLOSEOUT_PERIOD_RULE_ALERT;
    else if (daysSinceEnd > CLOSEOUT_PERIOD_MAX_DAYS) rule = CLOSEOUT_PAST_DUE_RULE_ALERT;
    if (rule !== alert) continue;
    out.push({ subjectKey: fain, grantFain: fain });
  }
  return out;
}
