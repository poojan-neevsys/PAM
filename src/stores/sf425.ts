import { ApplicationStore } from './applications';
import { FfrReportView, GridPage, normalizePage } from './grantModel';

// SF-425 (FFR) reports and document budgets.
export class Sf425Store extends ApplicationStore {
  // ST-026 AC1: budget start/end dates of a document number on the grant.
  listDocumentBudgets(grantId: number, documentNumber: string): { starts: string[]; ends: string[] } {
    const rows = this.db
      .prepare('SELECT budget_start AS s, budget_end AS e FROM grant_document_budget WHERE grant_id = ? AND document_number = ?')
      .all(grantId, documentNumber) as unknown as { s: string; e: string }[];
    return { starts: rows.map((r) => r.s), ends: rows.map((r) => r.e) };
  }

  // ST-026 AC2: overdue SF-425 reports of the grant (not submitted, due before today).
  listOverdueFfrReports(grantId: number, today: string): { awardNumber: string; reportingPeriod: string; reportingFrequency: string; dueDate: string }[] {
    return this.db
      .prepare(
        `SELECT document_number AS awardNumber, reporting_period AS reportingPeriod, reporting_frequency AS reportingFrequency, due_date AS dueDate
         FROM grant_ffr_report WHERE grant_id = ? AND submitted = 0 AND due_date <> '' AND due_date < ? ORDER BY due_date, id`
      )
      .all(grantId, today) as unknown as { awardNumber: string; reportingPeriod: string; reportingFrequency: string; dueDate: string }[];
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

  // AB#ST-018, criteria 1-2 (FR-GDP-07): the SF-425 reports of a grant for the Grant Information grid. Open reports are the ones
  // not yet submitted; includeAll (the "All" toggle) adds the past (submitted) reports. Each report carries the active alerts
  // recorded on its document number. Parameterized; the grant id is a bound value.
  listFfrReports(grantId: number, includeAll = false): FfrReportView[] {
    const rows = this.db
      .prepare(
        `SELECT document_number AS documentNumber, reporting_period AS reportingPeriod, reporting_frequency AS frequency,
                due_date AS dueDate, submitted, submit_date AS submitDate, agency_review_date AS agencyReviewDate, status,
                received_date AS receivedDate, review_status AS reviewStatus, reviewer, days_in_review AS daysInReview,
                compliance_status AS complianceStatus
         FROM grant_ffr_report WHERE grant_id = ? AND (? = 1 OR submitted = 0) ORDER BY due_date, id`
      )
      .all(grantId, includeAll ? 1 : 0) as unknown as {
        documentNumber: string; reportingPeriod: string; frequency: string; dueDate: string; submitted: number;
        submitDate: string; agencyReviewDate: string; status: string; receivedDate: string; reviewStatus: string;
        reviewer: string; daysInReview: number | null; complianceStatus: string;
      }[];
    // AB#FIX-02, criterion 1: the document alerts of the grant, read from GMPA_ALERT (see activeAlertRows).
    const alertRows = this.activeAlertRows([grantId]).filter((a) => a.documentNumber !== '');
    return rows.map((r) => ({
      documentNumber: String(r.documentNumber ?? ''),
      reportingPeriod: String(r.reportingPeriod ?? ''),
      frequency: String(r.frequency ?? ''),
      dueDate: String(r.dueDate ?? ''),
      submitted: Number(r.submitted) === 1,
      submitDate: String(r.submitDate ?? ''),
      agencyReviewDate: String(r.agencyReviewDate ?? ''),
      status: String(r.status ?? ''),
      receivedDate: String(r.receivedDate ?? ''),
      reviewStatus: String(r.reviewStatus ?? ''),
      reviewer: String(r.reviewer ?? ''),
      daysInReview: r.daysInReview === null || r.daysInReview === undefined ? null : Number(r.daysInReview),
      complianceStatus: String(r.complianceStatus ?? ''),
      alerts: [...new Set(alertRows.filter((a) => a.documentNumber === r.documentNumber).map((a) => a.alert))],
    }));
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
