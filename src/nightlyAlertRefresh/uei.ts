import { DatabaseSync } from 'node:sqlite';
import { wholeDaysBetween } from './applications';
import { isoDay } from './grantRules';
import { AlertCandidate, zonedDate } from './shared';

// AB#ST-032, criterion 1 (BR-ALR-50): UEI Exp 120 Days. A recipient whose UEI expiration is more than 60 and at most 120 days
// after today (Eastern day of the run) raises the alert on every grant of that recipient.
// Assumptions: the UEI is the grant's stored uei with a real uei_expiration_date; a recipient is alerted when any of its grants
// has its UEI in the window; the alert is on every grant of the recipient, CLOSED grants included.
const UEI_EXP_120_MIN_DAYS_EXCLUSIVE = 60;

const UEI_EXP_120_MAX_DAYS = 120;

export interface UeiGrantRow {
  fain: string;
  recipient: string | null;
  uei: string | null;
  expiration: string | null;
}

// The recipients with a UEI whose expiration is more than minDaysExclusive and at most maxDays after today, with every grant of
// those recipients as a candidate (one per grant FAIN).
function ueiExpWindowCandidates(
  rows: readonly UeiGrantRow[],
  today: string,
  minDaysExclusive: number,
  maxDays: number
): AlertCandidate[] {
  const todayDay = isoDay(today);
  if (todayDay === '') return [];
  const alertedRecipients = new Set<string>();
  for (const r of rows) {
    const recipient = String(r.recipient ?? '').trim();
    if (recipient === '' || String(r.uei ?? '').trim() === '') continue;
    const expiration = isoDay(r.expiration);
    if (expiration === '') continue;
    const days = wholeDaysBetween(todayDay, expiration);
    if (days > minDaysExclusive && days <= maxDays) alertedRecipients.add(recipient);
  }
  const out = new Map<string, AlertCandidate>();
  for (const r of rows) {
    const recipient = String(r.recipient ?? '').trim();
    const fain = String(r.fain ?? '').trim();
    if (fain === '' || out.has(fain) || !alertedRecipients.has(recipient)) continue;
    out.set(fain, { subjectKey: fain, grantFain: fain });
  }
  return [...out.values()];
}

export function ueiExp120Candidates(rows: readonly UeiGrantRow[], today: string): AlertCandidate[] {
  return ueiExpWindowCandidates(rows, today, UEI_EXP_120_MIN_DAYS_EXCLUSIVE, UEI_EXP_120_MAX_DAYS);
}

// AB#ST-033, criterion 1 (BR-ALR-51): UEI Exp 60 Days. A recipient whose UEI expiration is more than 30 and at most 60 days after
// today (Eastern day of the run) raises the alert on every grant of that recipient. Same assumptions as UEI Exp 120 Days.
const UEI_EXP_60_MIN_DAYS_EXCLUSIVE = 30;

const UEI_EXP_60_MAX_DAYS = 60;

export function ueiExp60Candidates(rows: readonly UeiGrantRow[], today: string): AlertCandidate[] {
  return ueiExpWindowCandidates(rows, today, UEI_EXP_60_MIN_DAYS_EXCLUSIVE, UEI_EXP_60_MAX_DAYS);
}

// AB#ST-034, criterion 1 (BR-ALR-52): UEI Exp 30 Days. A recipient whose UEI expiration is more than 0 and at most 30 days after
// today (Eastern day of the run) raises the alert on every grant of that recipient. Same assumptions as UEI Exp 120 Days.
const UEI_EXP_30_MIN_DAYS_EXCLUSIVE = 0;

const UEI_EXP_30_MAX_DAYS = 30;

export function ueiExp30Candidates(rows: readonly UeiGrantRow[], today: string): AlertCandidate[] {
  return ueiExpWindowCandidates(rows, today, UEI_EXP_30_MIN_DAYS_EXCLUSIVE, UEI_EXP_30_MAX_DAYS);
}

// AB#ST-035, criterion 1 (BR-ALR-53): UEI Expired. A recipient whose UEI expiration is 0 or fewer days after today (Eastern day of
// the run), i.e. the expiration is today or earlier, raises the alert on every grant of that recipient. Same assumptions as UEI Exp 120 Days.
const UEI_EXPIRED_MAX_DAYS = 0;

export function ueiExpiredCandidates(rows: readonly UeiGrantRow[], today: string): AlertCandidate[] {
  // No lower bound: any expiration on or before today counts as expired.
  return ueiExpWindowCandidates(rows, today, -Infinity, UEI_EXPIRED_MAX_DAYS);
}

// AB#P-06, FR-ALR-01, BR-ALR-50 to 53 (criteria 1-4): the UEI alert names. The UEI report (recipientAlerts.ts) uses the same
// boundaries: Expired is 0 or fewer days from today (expiry today included), and UEI Exp 30 Days is 1 to 30 days from today.
export const UEI_EXPIRED_ALERT = 'UEI Expired';

export const UEI_EXPIRING_30_ALERT = 'UEI Exp 30 Days';

export const UEI_REGISTRATION_MISSING_ALERT = 'UEI Registration Missing';

// AB#P-06, criteria 1, 2 and 4: the UEI alert from the UEI's expiry date (a valid yyyy-mm-dd day), on today's day (yyyy-mm-dd).
// undefined expiry = no registration record, so UEI Registration Missing. The expiry day itself is expired (0 days). Returns null when the UEI is not alerted (more than 30 days away).
export function ueiAlertForExpiry(expiry: string | undefined, todayDay: string): string | null {
  if (expiry === undefined) return UEI_REGISTRATION_MISSING_ALERT;
  const days = wholeDaysBetween(todayDay, expiry);
  // AB#R-53, criterion 4 (AC4): an expiry today (0 days) is Expired; 30 Days is 1 to 30 days.
  if (days <= 0) return UEI_EXPIRED_ALERT;
  if (days <= 30) return UEI_EXPIRING_30_ALERT;
  return null;
}

// AB#P-06, criteria 1-4: the candidates of one UEI alert, one per active grant (not CLOSED) that holds a UEI. The registration
// record of a UEI is the latest valid expiry date on any grant holding that UEI, so every active grant with the UEI gets the
// same alert. Filters run in SQL, and the UEI expiry dates are read once per distinct UEI.
// Assumptions: the UEI is compared trimmed; a grant with no UEI gets no UEI alert.
// AB#P-06, criteria 5 and 8 (performance): the grouping of the UEI registration (latest valid expiry per UEI, over every grant that
// holds it) and the active-grant selection run in SQL. Only the grants that can carry one of the three UEI alerts are read: the
// grants with no registration record, and the grants whose expiry is at most 30 days after today (expired ones included).
// The classification is ueiAlertForExpiry, the rule the UEI report (recipientAlerts.ts) uses too.
export function ueiGrantCandidates(db: DatabaseSync, now: Date, alert: string): AlertCandidate[] {
  const todayDay = isoDay(zonedDate(now));
  if (todayDay === '') return [];
  const rows = db
    .prepare(
      `SELECT g.fain AS fain, u.expiration AS expiration
       FROM grant_record g
       LEFT JOIN (
         SELECT TRIM(uei) AS uei, MAX(TRIM(uei_expiration_date)) AS expiration FROM grant_record
         WHERE TRIM(COALESCE(uei, '')) <> '' AND date(TRIM(uei_expiration_date)) = TRIM(uei_expiration_date)
         GROUP BY TRIM(uei)
       ) u ON u.uei = TRIM(g.uei)
       WHERE TRIM(COALESCE(g.uei, '')) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
         AND (u.expiration IS NULL OR julianday(u.expiration) <= julianday(?) + 30)
       ORDER BY g.fain`
    )
    .all(todayDay) as unknown as { fain: string; expiration: string | null }[];
  const out = new Map<string, AlertCandidate>();
  for (const r of rows) {
    const fain = String(r.fain ?? '').trim();
    if (fain === '' || out.has(fain)) continue;
    const expiration = r.expiration === null || r.expiration === undefined ? undefined : String(r.expiration);
    if (ueiAlertForExpiry(expiration, todayDay) !== alert) continue;
    out.set(fain, { subjectKey: fain, grantFain: fain });
  }
  return [...out.values()];
}
