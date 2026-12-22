import { ApplicationStore } from './applications';
import { FfrReportView, GridPage, groupByGrant, normalizePage } from './grantModel';
import { isSf425Delinquent, isSf425Delinquent14Days, isSf425Review, isSf425Review14Days } from '../nightlyAlertRefresh/sf425';

// AB#PAM-14, U-15.4 G-GDP-20 (AC6): the SF-425 alert names of one report row.
const SF425_ROW_ALERTS = {
  delinquent: 'SF-425 Delinquent',
  delinquent14: 'SF-425 Delinquent 14+ Days',
  review: 'SF-425 Review',
  review14: 'SF-425 Review 14+ Days',
} as const;

// AB#PAM-14, U-15.4 G-GDP-20 (AC6): the SF-425 alerts of one report, from the report's own dates (the same BR-ALR-30 to BR-ALR-33
// rules the nightly refresh applies, but per report row rather than per document number). Today is the Eastern day.
function sf425RowAlerts(submitDate: string, dueDate: string, agencyReviewDate: string, status: string, today: string): string[] {
  const alerts: string[] = [];
  if (isSf425Delinquent(submitDate, dueDate, today)) alerts.push(SF425_ROW_ALERTS.delinquent);
  if (isSf425Delinquent14Days(submitDate, dueDate, today)) alerts.push(SF425_ROW_ALERTS.delinquent14);
  if (isSf425Review(submitDate, dueDate, agencyReviewDate, status, today)) alerts.push(SF425_ROW_ALERTS.review);
  if (isSf425Review14Days(submitDate, dueDate, agencyReviewDate, status, today)) alerts.push(SF425_ROW_ALERTS.review14);
  return alerts;
}

// AB#PAM-14, U-19.4 G-EML-20 (AC4): a stored yyyy-mm-dd date shown as M/D/YYYY; other text is kept as it is.
function mdyDate(s: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : s;
}

// Sort key of a date: the yyyy-mm-dd form of a stored date or M/D/YYYY text; other text is compared as it is.
function dateSortKey(s: string): string {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim());
  return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : s;
}

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

// The Eastern calendar day (yyyy-mm-dd), as the nightly refresh reads it.
const EASTERN_DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
export function easternToday(now: Date = new Date()): string {
  return EASTERN_DAY.format(now);
}

// SF-425 (FFR) reports and document budgets.
export class Sf425Store extends ApplicationStore {
  // ST-026 AC1: budget start/end dates of a document number on the grant.
  listDocumentBudgets(grantId: number, documentNumber: string): { starts: string[]; ends: string[] } {
    const rows = this.db
      .prepare('SELECT budget_start AS s, budget_end AS e FROM grant_document_budget WHERE grant_id = ? AND document_number = ?')
      .all(grantId, documentNumber) as unknown as { s: string; e: string }[];
    return { starts: rows.map((r) => r.s), ends: rows.map((r) => r.e) };
  }

  // ST-026 AC2, AB#PAM-14, U-19.4 G-EML-19 (AC3) and G-EML-20 (AC4): the SF-425 items of the grant's SF-425 email. Every report
  // with an SF-425 alert is listed (submitted ones too), sorted by document number, reporting period and due date. The
  // reporting period and due date are shown as M/D/YYYY.
  listOverdueFfrReports(grantId: number, today: string): { awardNumber: string; reportingPeriod: string; reportingFrequency: string; dueDate: string }[] {
    const rows = this.db
      .prepare(
        `SELECT document_number AS documentNumber, reporting_period AS reportingPeriod, reporting_frequency AS reportingFrequency,
                due_date AS dueDate, submitted, submit_date AS submitDate, agency_review_date AS agencyReviewDate, status
         FROM grant_ffr_report WHERE grant_id = ?`
      )
      .all(grantId) as unknown as {
        documentNumber: string; reportingPeriod: string; reportingFrequency: string; dueDate: string; submitted: number;
        submitDate: string; agencyReviewDate: string; status: string;
      }[];
    return rows
      .filter((r) => sf425RowAlerts(String(r.submitDate ?? ''), String(r.dueDate ?? ''), String(r.agencyReviewDate ?? ''), String(r.status ?? ''), today).length > 0)
      .sort((a, b) =>
        compareText(String(a.documentNumber ?? ''), String(b.documentNumber ?? '')) ||
        compareText(dateSortKey(String(a.reportingPeriod ?? '')), dateSortKey(String(b.reportingPeriod ?? ''))) ||
        compareText(dateSortKey(String(a.dueDate ?? '')), dateSortKey(String(b.dueDate ?? ''))))
      .map((r) => ({
        awardNumber: String(r.documentNumber ?? ''),
        reportingPeriod: mdyDate(String(r.reportingPeriod ?? '')),
        reportingFrequency: String(r.reportingFrequency ?? ''),
        dueDate: mdyDate(String(r.dueDate ?? '')),
      }));
  }

  addDocumentBudget(grantId: number, documentNumber: string, budgetStart: string, budgetEnd: string): void {
    this.db
      .prepare('INSERT INTO grant_document_budget (grant_id, document_number, budget_start, budget_end) VALUES (?, ?, ?, ?)')
      .run(grantId, documentNumber.trim(), budgetStart.trim(), budgetEnd.trim());
  }

  addFfrReport(grantId: number, r: {
    documentNumber: string; reportingPeriod: string; reportingFrequency: string; dueDate: string; submitted?: boolean;
    submitDate?: string; agencyReviewDate?: string; status?: string;
    // AB#PAM-11, criterion 4: the received date, review status, reviewer, days in review and compliance status (optional).
    receivedDate?: string; reviewStatus?: string; reviewer?: string; daysInReview?: number | null; complianceStatus?: string;
  }): void {
    this.db
      .prepare(
        `INSERT INTO grant_ffr_report (grant_id, document_number, reporting_period, reporting_frequency, due_date, submitted, submit_date,
           agency_review_date, status, received_date, review_status, reviewer, days_in_review, compliance_status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(grantId, r.documentNumber.trim(), r.reportingPeriod.trim(), r.reportingFrequency.trim(), r.dueDate.trim(), r.submitted ? 1 : 0,
        (r.submitDate ?? '').trim(), (r.agencyReviewDate ?? '').trim(), (r.status ?? '').trim(),
        (r.receivedDate ?? '').trim(), (r.reviewStatus ?? '').trim(), (r.reviewer ?? '').trim(),
        r.daysInReview ?? null, (r.complianceStatus ?? '').trim());
  }

  // AB#ST-018, criteria 1-2 (FR-GDP-07): the SF-425 reports of a grant for the Grant Information grid. The ACTIVE view (default)
  // lists the reports not yet submitted and the submitted reports that carry an SF-425 alert (AB#PAM-14, U-15.4 G-GDP-18, AC5);
  // includeAll (the "ALL" tab) lists every report. Each report carries the SF-425 alerts of its own row (AB#PAM-14, U-15.4
  // G-GDP-20, AC6). The rows are sorted by document number, descending (AB#PAM-14, U-15.4 G-GDP-19, AC3).
  // Parameterized; the grant id is a bound value.
  listFfrReports(grantId: number, includeAll = false): FfrReportView[] {
    return [...this.ffrReportsByGrant(grantId).values()].flat().filter((r) => includeAll || !r.submitted || r.alerts.length > 0);
  }

  // The SF-425 reports of one grant, or without a grant id every report that carries an SF-425 alert, by grant id, read in one query
  // (the SF-425 Alerts report). Every SF-425 alert needs a report with no submit date or no agency review date.
  ffrReportsByGrant(grantId?: number): Map<number, FfrReportView[]> {
    const today = easternToday();
    const where = grantId === undefined ? "TRIM(submit_date) = '' OR TRIM(agency_review_date) = ''" : 'grant_id = ?';
    const rows = this.db
      .prepare(
        `SELECT grant_id AS grantId, document_number AS documentNumber, reporting_period AS reportingPeriod, reporting_frequency AS frequency,
                due_date AS dueDate, submitted, submit_date AS submitDate, agency_review_date AS agencyReviewDate, status,
                received_date AS receivedDate, review_status AS reviewStatus, reviewer, days_in_review AS daysInReview,
                compliance_status AS complianceStatus
         FROM grant_ffr_report WHERE ${where} ORDER BY document_number DESC, id`
      )
      .all(...(grantId === undefined ? [] : [grantId])) as unknown as {
        grantId: number; documentNumber: string; reportingPeriod: string; frequency: string; dueDate: string; submitted: number;
        submitDate: string; agencyReviewDate: string; status: string; receivedDate: string; reviewStatus: string;
        reviewer: string; daysInReview: number | null; complianceStatus: string;
      }[];
    // Many reports share the same dates and status, so each combination is worked out once.
    const alertsOf = new Map<string, string[]>();
    return groupByGrant(rows, (r) => {
        const submitDate = String(r.submitDate ?? '');
        const dueDate = String(r.dueDate ?? '');
        const agencyReviewDate = String(r.agencyReviewDate ?? '');
        const status = String(r.status ?? '');
        const key = JSON.stringify([submitDate, dueDate, agencyReviewDate, status]);
        const alerts = alertsOf.get(key) ?? sf425RowAlerts(submitDate, dueDate, agencyReviewDate, status, today);
        alertsOf.set(key, alerts);
        return {
          documentNumber: String(r.documentNumber ?? ''),
          reportingPeriod: String(r.reportingPeriod ?? ''),
          frequency: String(r.frequency ?? ''),
          dueDate,
          submitted: Number(r.submitted) === 1,
          submitDate,
          agencyReviewDate,
          status,
          receivedDate: String(r.receivedDate ?? ''),
          reviewStatus: String(r.reviewStatus ?? ''),
          reviewer: String(r.reviewer ?? ''),
          daysInReview: r.daysInReview === null || r.daysInReview === undefined ? null : Number(r.daysInReview),
          complianceStatus: String(r.complianceStatus ?? ''),
          alerts,
        };
      });
  }

  // AB#P-01, criterion 1 and 3 (FR-GRID-03): the number of SF-425 reports the Reports page lists (every grant, no restriction).
  countAllFfrReports(): number {
    const row = this.db
      .prepare('SELECT COUNT(*) AS n FROM grant_ffr_report r JOIN grant_record g ON g.id = r.grant_id')
      .get() as unknown as { n: number } | undefined;
    return Number(row?.n ?? 0);
  }

  // AB#ST-028, criterion 1 (PERM-25): every SF-425 report of every grant, with no row-level restriction by portfolio or
  // assignment. Read-only; the query has no parameters. AB#P-01, criteria 1 and 3: with a page, only that page's rows are
  // read (SQL LIMIT and OFFSET, same order as the full list).
  // AB#PAM-11, criterion 4 (FR-RPT-04): the SF-425 metadata (received date, review status, reviewer, days in review, compliance
  // status) is read as stored, with the report's other values.
  listAllFfrReports(page?: GridPage): {
    fain: string;
    recipient: string;
    documentNumber: string;
    reportingPeriod: string;
    reportingFrequency: string;
    dueDate: string;
    submitted: boolean;
    receivedDate: string;
    reviewStatus: string;
    reviewer: string;
    daysInReview: number | null;
    complianceStatus: string;
  }[] {
    const p = page === undefined ? undefined : normalizePage(page);
    const limitSql = p === undefined ? '' : ' LIMIT ? OFFSET ?';
    const rows = this.db
      .prepare(
        `SELECT g.fain AS fain, g.recipient AS recipient, r.document_number AS documentNumber,
                r.reporting_period AS reportingPeriod, r.reporting_frequency AS reportingFrequency,
                r.due_date AS dueDate, r.submitted AS submitted, r.received_date AS receivedDate,
                r.review_status AS reviewStatus, r.reviewer AS reviewer, r.days_in_review AS daysInReview,
                r.compliance_status AS complianceStatus
         FROM grant_ffr_report r JOIN grant_record g ON g.id = r.grant_id
         ORDER BY r.due_date, g.fain, r.id${limitSql}`
      )
      .all(...(p === undefined ? [] : [p.limit, p.offset])) as unknown as {
      fain: string;
      recipient: string;
      documentNumber: string;
      reportingPeriod: string;
      reportingFrequency: string;
      dueDate: string;
      submitted: number;
      receivedDate: string;
      reviewStatus: string;
      reviewer: string;
      daysInReview: number | null;
      complianceStatus: string;
    }[];
    return rows.map((r) => ({
      fain: String(r.fain ?? ''),
      recipient: String(r.recipient ?? ''),
      documentNumber: String(r.documentNumber ?? ''),
      reportingPeriod: String(r.reportingPeriod ?? ''),
      reportingFrequency: String(r.reportingFrequency ?? ''),
      dueDate: String(r.dueDate ?? ''),
      submitted: Number(r.submitted) === 1,
      receivedDate: String(r.receivedDate ?? ''),
      reviewStatus: String(r.reviewStatus ?? ''),
      reviewer: String(r.reviewer ?? ''),
      daysInReview: r.daysInReview === null || r.daysInReview === undefined ? null : Number(r.daysInReview),
      complianceStatus: String(r.complianceStatus ?? ''),
    }));
  }
}
