import { GrantRelationshipRows } from './grantModel';
import { paymentRequestAlertTags } from './paymentModel';
import { PaymentStore } from './payments';

// The related records of a grant (budgets, SF-425, documents, payment requests, alerts).
export class GrantRelationshipStore extends PaymentStore {
  // AB#ST-041, TR-DAT-03 (criterion 1): the records one grant joins to, each read by the key the requirement names. All values
  // are bound parameters. Undefined when the grant does not exist. grantRelationships.ts assembles these rows.
  //   Grant -> PMS summary: GRANT_PK (grant_id); PMS summary -> PMS line items: GRANT_DOCNUMBER (document_number);
  //   Grant -> SF-425 reports, applications, assignments and alerts: GRANT_PK; Grant -> recipient registrations: UEI;
  //   Assignment -> contact: CONTACT_PK (contact id, matched on the assignment email); Grant -> program/office/portfolio: name
  //   fields, and the Payment Review Inbox by grant program; Payment request -> grant: GRANT_PK, GRANT_DOCNUMBER; payment
  //   request -> emails and history: the Request ID (request_number).
  readGrantRelationshipRows(grantId: number): GrantRelationshipRows | undefined {
    const grant = this.db
      .prepare(
        'SELECT id, fain, recipient, uei, grant_program AS grantProgram, program_office AS programOffice, portfolio FROM grant_record WHERE id = ?'
      )
      .get(grantId) as unknown as GrantRelationshipRows['grant'] | undefined;
    if (!grant) return undefined;
    const rows = <T>(sql: string, ...params: (string | number)[]): T[] =>
      this.db.prepare(sql).all(...params) as unknown as T[];
    const inbox = this.hasTable('payment_review_inbox')
      ? rows<{ email: string }>(
          'SELECT email FROM payment_review_inbox WHERE grant_program = ? AND active = 1 ORDER BY email',
          grant.grantProgram
        )
      : [];
    const requests = this.paymentRequestRowsForGrant(grantId);
    const refs = requests.map((r) => r.requestNumber);
    return {
      grant: { ...grant, id: Number(grant.id) },
      pmsSummary: rows(
        'SELECT document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd FROM grant_document_budget WHERE grant_id = ? ORDER BY id',
        grantId
      ),
      pmsLines: rows(
        `SELECT l.document_number AS documentNumber, l.document_status AS documentStatus, l.pms_status AS pmsStatus, l.fy, l.can,
                l.authorized, l.charged, l.disbursed
           FROM grant_pms_fco_line l
          WHERE l.document_number IN (SELECT d.document_number FROM grant_document_budget d WHERE d.grant_id = ?)
          ORDER BY l.id`,
        grantId
      ),
      sf425Reports: rows(
        'SELECT id, document_number AS documentNumber, reporting_period AS reportingPeriod, due_date AS dueDate, submitted, status FROM grant_ffr_report WHERE grant_id = ? ORDER BY id',
        grantId
      ),
      applications: rows(
        `SELECT 'PAA' AS type, application_number AS applicationNumber FROM grant_paa WHERE grant_id = ?
         UNION ALL
         SELECT 'NCC' AS type, application_number AS applicationNumber FROM grant_ncc WHERE grant_id = ?`,
        grantId,
        grantId
      ),
      // Recipient registrations: the grants that share this grant's UEI (UPV2_GRANT_UEI.UEI).
      recipientRegistrations: rows(
        `SELECT g2.id AS grantId, g2.fain, g2.uei_expiration_date AS ueiExpirationDate, g2.uei_registration_status AS ueiRegistrationStatus
           FROM grant_record g1
           JOIN grant_record g2 ON g2.uei = g1.uei
          WHERE g1.id = ? AND g1.uei <> ''
          ORDER BY g2.id`,
        grantId
      ),
      assignments: rows(
        `SELECT a.id, a.role, a.name, a.email, a.start_date AS startDate, a.end_date AS endDate,
                (SELECT MIN(c.id) FROM contact c WHERE a.email <> '' AND c.email = a.email) AS contactId
           FROM grant_assignment a
          WHERE a.grant_id = ?
          ORDER BY a.id`,
        grantId
      ),
      // AB#FIX-02, criterion 1: the grant's active alerts, read from GMPA_ALERT (see activeAlertRows).
      alerts: this.activeAlertRows([grantId]).map((a) => ({ alertType: a.alert, documentNumber: a.documentNumber })),
      // AB#ST-041 / FR-MPA-04: payment requests come from PAM_WF_PAYMENT_REQUEST (not the legacy payment_request table).
      paymentRequests: requests.map((r) => ({
        id: r.id,
        requestNumber: r.requestNumber,
        alert: paymentRequestAlertTags({ status: r.status, decision: r.decision, dueAt: r.dueAt }, new Date()).join(', '),
        decision: r.decision,
      })),
      paymentRequestEmails: refs.length === 0
        ? []
        : rows<GrantRelationshipRows['paymentRequestEmails'][number]>(
            `SELECT e.id, e.payment_request_ref AS paymentRequestRef, e.subject, e.sent_at AS sentAt
               FROM pam_email_sent e
              WHERE e.payment_request_ref IN (${refs.map(() => '?').join(', ')})
              ORDER BY e.id`,
            ...refs
          ),
      paymentRequestHistory: refs.length === 0
        ? []
        : rows<GrantRelationshipRows['paymentRequestHistory'][number]>(
            `SELECT h.record_id AS recordId, h.event_type AS eventType, h.created_at AS createdAt
               FROM event_log h
              WHERE h.record_type = 'paymentRequest'
                AND h.record_id IN (${refs.map(() => '?').join(', ')})
              ORDER BY h.id`,
            ...refs
          ),
      paymentReviewInboxEmails: inbox.map((r) => String(r.email)),
    };
  }
}
