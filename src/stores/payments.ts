import { CURRENT_ASSIGNMENT_SQL, OWNER_ASSIGNMENT_SQL } from './assignmentModel';
import { EventLogEntry } from './eventModel';
import { GridPage, PagedRows, normalizePage, uniqueText } from './grantModel';
import { DECIDED_STATUSES, PaymentGrantRef, PaymentQueueRow, PaymentRequestEmail, PaymentRequestEmailLog, PaymentRequestGrantLine, PaymentRequestRow, PaymentRequestWorkflow, PaymentWorkflowRow, ReceivedEmailRow, isDecidedRequest, paymentRequestAlertTags, toReceivedEmail } from './paymentModel';
import { RecipientStore } from './recipients';

// Payment requests: queue, workflow, grant lines, emails and history.
export class PaymentStore extends RecipientStore {
  // AB#ST-029, criterion 1 / AB#ST-041 (TR-DAT-03): the payment requests of one grant, read from PAM_WF_PAYMENT_REQUEST. A request
  // belongs to the grant when its routed document number is one of the grant's document numbers (grantsForDocument).
  protected paymentRequestRowsForGrant(grantId: number): PaymentWorkflowRow[] {
    return this.paymentRequestWorkflowRows().filter((r) => this.grantsForDocument(r.documentNumber).some((g) => g.grantId === grantId));
  }

  // Home dashboard: undecided payment requests whose owner email is the signed-in user's, most recently received first
  // (the Home panel sorts them oldest first).
  // AB#ST-029, criterion 1 (PERM-26): scoped by the request's owner email, not by the grant's assignments.
  // AB#ST-002, criterion 1 (BR-MPA-20): My Assigned Payment Requests = undecided requests whose owner list contains the email.
  listAssignedPaymentRequests(userEmail: string, now: Date = new Date()): PaymentRequestRow[] {
    const email = userEmail.trim().toLowerCase();
    if (email === '') return [];
    // AB#ST-029, criterion 1: read from PAM_WF_PAYMENT_REQUEST; the owners are its ASSIGNED_EMAILS.
    return this.paymentRequestWorkflowRows()
      .filter((r) => r.ownerEmails.some((o) => o.toLowerCase() === email))
      // AB#ST-002, criterion 1 (BR-MPA-05): decided requests (recorded decision or decided status) are left out.
      .filter((r) => !isDecidedRequest({ status: r.status, decision: r.decision }))
      .map((r) => {
        const q = this.paymentQueueRowFor(r, now);
        // AB#ST-025 criteria 1-5: alert tags of undecided requests, shown on Home.
        return {
          id: q.id,
          requestNumber: q.requestNumber,
          alert: q.alert,
          fain: q.fain,
          // AB#R-68, criterion 1: each FAIN of the request is listed on its own line, linked to its grant.
          fainValues: q.fainValues,
          recipient: q.recipient,
          receivedDate: q.receivedDate,
          dueDate: q.dueDate,
          alertTags: q.alertTags ?? [],
        };
      });
  }

  // AB#ST-025 / BR-MPA-70: alert tags of one payment request. The status and due time come from the MPA workflow
  // record (PAM_WF_PAYMENT_REQUEST) when it holds the request; otherwise the grant-level row values are used.
  // AB#ST-013, criterion 1 (FR-ALR-02): calculated at `now` on every read from the due time and status; the nightly
  // alert refresh (GMPA_ALERT) is not used for payment request alerts.
  protected paymentRequestAlertTagsFor(requestRef: string, decision: string, dueDate: string, now: Date): string[] {
    let status = '';
    let dueAt = dueDate;
    if (this.hasTable('PAM_WF_PAYMENT_REQUEST')) {
      // The DUE_AT column is read only when the deployed table has it (older tables fall back to the grant-level due date).
      const wf = this.db
        .prepare(`SELECT COALESCE(STATUS, '') AS status, ${this.blankIfMissing('PAM_WF_PAYMENT_REQUEST', 'DUE_AT')} AS dueAt FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1`)
        .get(requestRef) as unknown as { status: string; dueAt: string } | undefined;
      if (wf) {
        status = wf.status;
        dueAt = wf.dueAt !== '' ? wf.dueAt : dueDate;
      }
    }
    return paymentRequestAlertTags({ status, decision: decision ?? '', dueAt }, now);
  }

  // ST-010: payment requests of the user's grants for the Payment Requests Queue, most recently received first.
  // AB#ST-039, criterion 1: read in a read-only transaction.
  listPaymentRequestQueue(userEmail: string, now: Date = new Date()): PaymentQueueRow[] {
    const email = userEmail.trim().toLowerCase();
    if (email === '') return [];
    return this.readTransaction(() => this.paymentRequestQueueRows(email, now));
  }

  // AB#ST-039, criterion 1 (TR-ARC-03): one page of the Payment Requests Queue (Request IDs, most recently received first),
  // with the total number of Request IDs. Read in a read-only transaction.
  listPaymentRequestQueuePage(userEmail: string, page: GridPage, now: Date = new Date()): PagedRows<PaymentQueueRow> {
    const email = userEmail.trim().toLowerCase();
    if (email === '') return { rows: [], total: 0 };
    return this.readTransaction(() => ({
      rows: this.paymentRequestQueueRows(email, now, page),
      total: this.paymentRequestQueueTotal(email),
    }));
  }

  // AB#ST-029, criterion 2: every payment request for the Payment Requests Queue and the request pages (no row-level
  // restriction by assignment, as on the other pages). Read-only; the query has no parameters.
  // AB#ST-039, criterion 1: read in a read-only transaction.
  listAllPaymentRequestQueue(now: Date = new Date()): PaymentQueueRow[] {
    return this.readTransaction(() => this.paymentRequestQueueRows(undefined, now));
  }

  // AB#ST-039, criterion 1 (TR-ARC-03): the paged form of listAllPaymentRequestQueue. Read in a read-only transaction.
  listAllPaymentRequestQueuePage(page: GridPage, now: Date = new Date()): PagedRows<PaymentQueueRow> {
    return this.readTransaction(() => ({
      rows: this.paymentRequestQueueRows(undefined, now, page),
      total: this.paymentRequestQueueTotal(undefined),
    }));
  }

  // AB#ST-029, criterion 1: the grant assignment of an email on one grant (the queue and Detail scope).
  protected grantAssignedTo(grantId: number, email: string): boolean {
    return !!this.db
      .prepare('SELECT 1 AS x FROM grant_assignment a WHERE a.grant_id = ? AND LOWER(TRIM(a.email)) = ? LIMIT 1')
      .get(grantId, email);
  }

  // AB#ST-029, criterion 2 (PERM): a request is in a user's queue when the user is one of its owners or is assigned to one of
  // its grants. Each request is checked on its own, so a row outside the user's scope is never returned.
  protected inQueueScope(r: PaymentWorkflowRow, email: string): boolean {
    if (r.ownerEmails.some((o) => o.toLowerCase() === email)) return true;
    return this.grantsForDocument(r.documentNumber).some((g) => this.grantAssignedTo(g.grantId, email));
  }

  // The requests of the queue: every request when no email is given, otherwise the requests in that user's scope.
  protected paymentRequestsInScope(email: string | undefined): PaymentWorkflowRow[] {
    const rows = this.paymentRequestWorkflowRows();
    return email === undefined ? rows : rows.filter((r) => this.inQueueScope(r, email));
  }

  // Number of distinct Request IDs in the queue scope.
  protected paymentRequestQueueTotal(email: string | undefined): number {
    return this.paymentRequestsInScope(email).length;
  }

  // Queue rows; limited to grants assigned to the email when one is given (undefined: every grant). With a page, the rows of
  // only that page's Request IDs are read, in page order.
  protected paymentRequestQueueRows(email: string | undefined, now: Date, page?: GridPage): PaymentQueueRow[] {
    // AB#ST-039, criterion 1: a page is cut from the scoped requests, most recently received first.
    let rows = this.paymentRequestsInScope(email);
    if (page !== undefined) {
      const p = normalizePage(page);
      rows = rows.slice(p.offset, p.offset + p.limit);
    }
    return rows.map((r) => this.paymentQueueRowFor(r, now));
  }

  // AB#ST-029, criteria 1-2 (FR-MPA-03, FR-MPA-04): one Payment Requests Queue row of a request. Its FAIN, recipient and grant
  // values come from the grants of its routed document number; its owners are the routed owners (ASSIGNED_EMAILS), or the GMS
  // and GMO names of its grants when no owner is stored. Decision values and alert tags come from the same table.
  protected paymentQueueRowFor(r: PaymentWorkflowRow, now: Date): PaymentQueueRow & { pmsStatus: string; returnOfFundsStatus: string } {
    const grants = this.grantsForDocument(r.documentNumber);
    // AB#R-66, criterion 2 (AC2): Status on the Return of Funds tab is the PMS status of the routed document (the first non-empty
    // pms_status of its FCO lines, as the nightly Return of Funds tracking reads it). Decision on that tab is the tracking status.
    const pmsRow =
      this.hasTable('grant_pms_fco_line') && r.documentNumber.trim() !== ''
        ? (this.db
            .prepare(
              "SELECT TRIM(pms_status) AS pmsStatus FROM grant_pms_fco_line WHERE document_number = ? AND TRIM(COALESCE(pms_status, '')) <> '' ORDER BY id LIMIT 1"
            )
            .get(r.documentNumber.trim()) as unknown as { pmsStatus: string } | undefined)
        : undefined;
    const trackingRow = this.db
      .prepare(
        `SELECT ${this.blankIfMissing('PAM_WF_PAYMENT_REQUEST', 'RETURN_OF_FUNDS_TRACKING_STATUS')} AS trackingStatus FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?`
      )
      .get(r.id) as unknown as { trackingStatus: string | null } | undefined;
    const namesStmt = this.db.prepare(
      `SELECT DISTINCT name FROM grant_assignment WHERE grant_id = ? AND (',' || REPLACE(role, ' ', '') || ',') LIKE ? AND ${CURRENT_ASSIGNMENT_SQL} ORDER BY name`
    );
    const roleNames = (role: string): string[] =>
      grants.flatMap((g) => (namesStmt.all(g.grantId, `%,${role},%`) as unknown as { name: string }[]).map((x) => x.name));
    const gms = uniqueText(roleNames('GMS')).join(', ');
    const gmo = uniqueText(roleNames('GMO')).join(', ');
    // ST-010 AC2/AC5: a Request ID can carry more than one FAIN; FAINs and recipients are joined, each kept on its own too.
    const fainValues = uniqueText(grants.map((g) => g.fain));
    const recipientValues = uniqueText(grants.map((g) => g.recipient));
    const first = grants[0];
    return {
      id: r.id,
      requestNumber: r.requestNumber,
      alert: '',
      decision: r.decision,
      decisionBy: r.decisionBy,
      decisionOn: r.decisionOn,
      fain: fainValues.join(', '),
      recipient: recipientValues.join(', '),
      // AB#ST-003, criterion 1: each value links to its own record.
      fainValues,
      recipientValues,
      portfolio: first?.portfolio ?? '',
      region: first?.region ?? '',
      grantProgram: first?.grantProgram ?? '',
      programOffice: first?.programOffice ?? '',
      gsModule: first?.gsModule ?? '',
      gms,
      gmo,
      // AB#PAM-14, U-07 G-PRQ-21 (AC14): owners are the routed owner emails only; no owner shows "-" in the queue.
      owners: r.ownerEmails.join(', '),
      // AB#PAM-14, U-07 G-PRQ-17 (AC12, AC15, AC16): the full received time is kept (the queue shows date and time).
      receivedDate: r.receivedAt,
      dueDate: r.dueAt,
      // AB#ST-025 criteria 1-5: alert tags of undecided requests, shown on the queue.
      alertTags: this.paymentRequestAlertTagsFor(r.requestNumber, r.decision, r.dueAt, now),
      // AB#R-66, criterion 2 (AC2): the PMS status (Status column) and the Return of Funds tracking status (Decision column).
      pmsStatus: pmsRow?.pmsStatus ?? '',
      returnOfFundsStatus: (trackingRow?.trackingStatus ?? '').trim(),
    };
  }

  // AB#ST-029, criterion 1 (FR-MPA-03, FR-HOME-02): every payment request, read from PAM_WF_PAYMENT_REQUEST (the table the intake,
  // routing, decision, queue, Home and Detail share). Most recently received first.
  protected paymentRequestWorkflowRows(): PaymentWorkflowRow[] {
    if (!this.hasTable('PAM_WF_PAYMENT_REQUEST')) return [];
    const t = 'PAM_WF_PAYMENT_REQUEST';
    const rows = this.db
      .prepare(
        `SELECT ID AS id, REQUEST_REF AS requestNumber, COALESCE(STATUS, '') AS status,
                ${this.blankIfMissing(t, 'ROUTED_DOCUMENT_NUMBER')} AS documentNumber,
                ${this.blankIfMissing(t, 'ASSIGNED_EMAILS')} AS assigned,
                ${this.blankIfMissing(t, 'DUE_AT')} AS dueAt,
                COALESCE(RECEIVED_AT, '') AS receivedAt,
                ${this.blankIfMissing(t, 'DECISION_USER')} AS decisionBy,
                ${this.blankIfMissing(t, 'DECISION_AT')} AS decisionOn
         FROM PAM_WF_PAYMENT_REQUEST
         WHERE REQUEST_REF IS NOT NULL AND REQUEST_REF <> ''
         ORDER BY RECEIVED_AT DESC, ID DESC`
      )
      .all() as unknown as {
        id: number;
        requestNumber: string;
        status: string;
        documentNumber: string;
        assigned: string;
        dueAt: string;
        receivedAt: string;
        decisionBy: string;
        decisionOn: string;
      }[];
    return rows.map((r) => {
      const status = String(r.status ?? '').trim();
      return {
        id: Number(r.id),
        requestNumber: String(r.requestNumber),
        status,
        // A decided request records its status (Approved, Rejected, Cancelled, Return of Funds) as its decision.
        decision: DECIDED_STATUSES.includes(status) ? status : '',
        decisionBy: r.decisionBy ?? '',
        decisionOn: r.decisionOn ?? '',
        documentNumber: (r.documentNumber ?? '').trim(),
        receivedAt: r.receivedAt ?? '',
        dueAt: r.dueAt ?? '',
        ownerEmails: uniqueText((r.assigned ?? '').split(';')),
      };
    });
  }

  // AB#ST-007, criterion 1 (BR-MPA-10) / AB#ST-029: the grants of a routed document number, from the document number lists PAM
  // holds (budgets, alerts, FFR reports, Upstream loads) and the PMS financial lines of the grant. In grant ID order.
  protected grantsForDocument(documentNumber: string): PaymentGrantRef[] {
    if (documentNumber === '' || !this.hasTable('grant_record')) return [];
    const sources = ['grant_document_budget', 'grant_ffr_report', 'grant_upstream_document', 'grant_pms_fco_line']
      .filter((t) => this.hasTable(t))
      .map((t) => `SELECT grant_id AS grantId FROM ${t} WHERE document_number = ?`);
    // AB#FIX-02, criterion 1: an SF-425 or document alert of the nightly refresh (GMPA_ALERT) links its grant (by FAIN) to the document.
    if (this.alertTablesExist()) {
      sources.push(
        "SELECT g.id AS grantId FROM GMPA_ALERT a JOIN grant_record g ON g.fain = a.GRANT_FAIN WHERE a.SUBJECT_KIND IN ('SF425', 'DOCUMENT') AND a.SUBJECT_KEY = ?"
      );
    }
    if (sources.length === 0) return [];
    const ids = sources.join(' UNION ');
    return this.db
      .prepare(
        `SELECT g.id AS grantId, g.fain AS fain, COALESCE(g.recipient, '') AS recipient, COALESCE(g.portfolio, '') AS portfolio,
                COALESCE(g.region, '') AS region, COALESCE(g.grant_program, '') AS grantProgram,
                COALESCE(g.program_office, '') AS programOffice, COALESCE(g.gs_module, '') AS gsModule
         FROM grant_record g WHERE g.id IN (${ids}) ORDER BY g.id`
      )
      .all(...sources.map(() => documentNumber)) as unknown as PaymentGrantRef[];
  }

  // ST-012 (FR-MPA-04): grant lines of one Request ID, limited to grants assigned to the user (same scope as the queue).
  // Owner emails are the GMS and GMO assignments of each grant.
  listPaymentRequestGrants(userEmail: string, requestNumber: string): PaymentRequestGrantLine[] {
    const email = userEmail.trim().toLowerCase();
    if (email === '') return [];
    return this.paymentRequestGrantLines(requestNumber, email);
  }

  // AB#ST-029, criterion 2: grant lines of one Request ID with no assignment restriction (Payment Request Detail page).
  listAllPaymentRequestGrants(requestNumber: string): PaymentRequestGrantLine[] {
    return this.paymentRequestGrantLines(requestNumber, undefined);
  }

  // Grant lines of one Request ID; limited to grants assigned to the email when one is given (undefined: every grant).
  protected paymentRequestGrantLines(requestNumber: string, email: string | undefined): PaymentRequestGrantLine[] {
    // AB#ST-029, criterion 2 / AB#ST-012, criterion 3: the grants of the request's routed document number (PAM_WF_PAYMENT_REQUEST).
    const request = this.paymentRequestWorkflowRows().find((r) => r.requestNumber === requestNumber);
    if (!request) return [];
    const ownersStmt = this.db.prepare(
      `SELECT DISTINCT TRIM(email) AS e FROM grant_assignment WHERE grant_id = ? AND TRIM(email) <> '' AND ((',' || REPLACE(role, ' ', '') || ',') LIKE '%,GMS,%' OR (',' || REPLACE(role, ' ', '') || ',') LIKE '%,GMO,%') AND ${OWNER_ASSIGNMENT_SQL} ORDER BY e`
    );
    // AB#PAM-15, G-PRD-21 (AC1-AC3): the Grant Summary values. The current PMS budget period is the period of the routed
    // document number; the overall project period, grant type, GMM/MGM and OGM portfolio are read from the grant record.
    const budgetStmt = this.hasTable('grant_document_budget')
      ? this.db.prepare(
          "SELECT COALESCE(budget_start, '') AS budgetStart, COALESCE(budget_end, '') AS budgetEnd FROM grant_document_budget WHERE grant_id = ? AND document_number = ? ORDER BY id LIMIT 1"
        )
      : undefined;
    const periodStmt = this.db.prepare(
      "SELECT COALESCE(project_period_start, '') AS projectPeriodStart, COALESCE(project_period_end, '') AS projectPeriodEnd, COALESCE(funding_type, '') AS fundingType FROM grant_record WHERE id = ?"
    );
    const lines: PaymentRequestGrantLine[] = [];
    for (const g of this.grantsForDocument(request.documentNumber)) {
      if (email !== undefined && !this.grantAssignedTo(g.grantId, email)) continue;
      const budget = request.documentNumber !== '' && budgetStmt
        ? (budgetStmt.get(g.grantId, request.documentNumber) as unknown as { budgetStart: string; budgetEnd: string } | undefined)
        : undefined;
      const period = periodStmt.get(g.grantId) as unknown as
        { projectPeriodStart: string; projectPeriodEnd: string; fundingType: string } | undefined;
      lines.push({
        grantId: g.grantId,
        fain: g.fain,
        recipient: g.recipient,
        grantProgram: g.grantProgram,
        programOffice: g.programOffice,
        documentNumber: request.documentNumber,
        ownerEmails: (ownersStmt.all(g.grantId) as unknown as { e: string }[]).map((x) => x.e),
        budgetStart: budget?.budgetStart ?? '',
        budgetEnd: budget?.budgetEnd ?? '',
        projectPeriodStart: period?.projectPeriodStart ?? '',
        projectPeriodEnd: period?.projectPeriodEnd ?? '',
        fundingType: period?.fundingType ?? '',
        gsModule: g.gsModule,
        portfolio: g.portfolio,
      });
    }
    return lines;
  }

  // ST-012 criterion 2 / 3: workflow values of a payment request, keyed by its Request ID (REQUEST_REF).
  // Undefined when the MPA intake has not stored the request (its tables are created by the intake).
  getPaymentRequestWorkflow(requestRef: string): PaymentRequestWorkflow | undefined {
    if (!this.hasTable('PAM_WF_PAYMENT_REQUEST')) return undefined;
    const t = 'PAM_WF_PAYMENT_REQUEST';
    const row = this.db
      .prepare(
        `SELECT STATUS AS status, ${this.blankIfMissing(t, 'REQUESTED_AMOUNT')} AS requestedAmount,
                ${this.blankIfMissing(t, 'ASSIGNED_EMAILS')} AS assigned,
                ${this.blankIfMissing(t, 'REQUEST_REASON')} AS requestReason,
                ${this.blankIfMissing(t, 'OTHER_DETAIL')} AS otherDetail,
                ${this.blankIfMissing(t, 'SUBACCOUNT_NUMBER')} AS subaccountNumber,
                ${this.blankIfMissing(t, 'PAYEE_ACCOUNT_NUMBER')} AS payeeAccountNumber
         FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1`
      )
      .get(requestRef) as unknown as {
        status: string; requestedAmount: string; assigned: string; requestReason: string; otherDetail: string;
        subaccountNumber: string; payeeAccountNumber: string;
      } | undefined;
    if (!row) return undefined;
    const owners = [...new Set(row.assigned.split(';').map((e) => e.trim()).filter((e) => e !== ''))];
    return {
      status: row.status ?? '',
      requestedAmount: row.requestedAmount ?? '',
      ownerEmails: owners,
      requestReason: row.requestReason ?? '',
      otherDetail: row.otherDetail ?? '',
      subaccountNumber: row.subaccountNumber ?? '',
      payeeAccountNumber: row.payeeAccountNumber ?? '',
    };
  }

  // ST-012 AC4: emails received for a payment request from PAM_EMAIL_RECEIVED: the PMS email that created it, and
  // every email explicitly associated with the request (PAM_WF_PAYMENT_REQUEST_EMAIL_RECEIVED, e.g. replies).
  // Matching is by that association only, never by subject text.
  listPaymentRequestReceivedEmails(requestRef: string): PaymentRequestEmail[] {
    if (requestRef.trim() === '' || !this.hasTable('PAM_WF_PAYMENT_REQUEST') || !this.hasTable('PAM_EMAIL_RECEIVED')) return [];
    this.installIntakeLogImmutability();
    const linkTable = 'PAM_WF_PAYMENT_REQUEST_EMAIL_RECEIVED';
    const linked = this.hasTable(linkTable)
      ? `OR e.ID IN (SELECT l.EMAIL_RECEIVED_ID FROM ${linkTable} l JOIN PAM_WF_PAYMENT_REQUEST lr ON lr.ID = l.REQUEST_ID WHERE lr.REQUEST_REF = ?)`
      : '';
    const params = linked === '' ? [requestRef] : [requestRef, requestRef];
    const rows = this.db
      .prepare(
        `SELECT e.ID AS id, e.FROM_ADDRESS AS senderEmail, e.TO_ADDRESSES AS toAddresses, e.CC_ADDRESSES AS ccAddresses,
                e.SUBJECT AS subject, e.BODY_TEXT AS body, e.RECEIVED_AT AS sentAt
         FROM PAM_EMAIL_RECEIVED e
         WHERE e.ID IN (SELECT r.EMAIL_RECEIVED_ID FROM PAM_WF_PAYMENT_REQUEST r WHERE r.REQUEST_REF = ?)
            ${linked}
         ORDER BY e.ID`
      )
      .all(...params) as unknown as ReceivedEmailRow[];
    return rows.map(toReceivedEmail);
  }

  // ST-012 criterion 3: the PMS email the request was created from (its EMAIL_RECEIVED_ID), as received.
  getPaymentRequestOriginalEmail(requestRef: string): PaymentRequestEmail | undefined {
    if (requestRef.trim() === '' || !this.hasTable('PAM_WF_PAYMENT_REQUEST') || !this.hasTable('PAM_EMAIL_RECEIVED')) return undefined;
    this.installIntakeLogImmutability();
    const row = this.db
      .prepare(
        `SELECT e.ID AS id, e.FROM_ADDRESS AS senderEmail, e.TO_ADDRESSES AS toAddresses, e.CC_ADDRESSES AS ccAddresses,
                e.SUBJECT AS subject, e.BODY_TEXT AS body, e.RECEIVED_AT AS sentAt
         FROM PAM_WF_PAYMENT_REQUEST r JOIN PAM_EMAIL_RECEIVED e ON e.ID = r.EMAIL_RECEIVED_ID
         WHERE r.REQUEST_REF = ? ORDER BY r.ID LIMIT 1`
      )
      .get(requestRef) as unknown as ReceivedEmailRow | undefined;
    return row ? toReceivedEmail(row) : undefined;
  }

  // ST-012 AC4: emails sent for a payment request: those logged with its Request ID (routing, reminders, decisions,
  // already-decided replies, recorded through recordPaymentRequestEmailSent). Matching is by that association only,
  // never by subject text. Emails logged against a grant only are not linked to a request.
  listPaymentRequestSentEmails(requestRef: string): PaymentRequestEmail[] {
    if (requestRef.trim() === '') return [];
    const rows = this.db
      .prepare(
        `SELECT id, sender_name AS senderName, sender_email AS senderEmail, to_addresses AS toAddresses,
                cc_addresses AS ccAddresses, subject, body, template_type AS templateType, sent_at AS sentAt
         FROM pam_email_sent WHERE payment_request_ref = ? ORDER BY id`
      )
      .all(requestRef) as unknown as (Omit<PaymentRequestEmail, 'key' | 'direction' | 'status'> & { id: number })[];
    const sent = rows.map(({ id, ...r }): PaymentRequestEmail => ({ ...r, key: `sent-${id}`, direction: 'Sent', status: 'Sent' }));
    return [...sent, ...this.listPaymentRequestWaitingEmails(requestRef)];
  }

  // AB#R-71, criterion 4: outgoing emails of a payment request that are still in the outbox: Waiting (pending, sent again by
  // the scheduler) or Failed (marked after 24 hours). Sent entries are listed from pam_email_sent, so they are not repeated.
  listPaymentRequestWaitingEmails(requestRef: string): PaymentRequestEmail[] {
    if (!this.hasTable('pam_email_outbox')) return [];
    const rows = this.db
      .prepare(
        `SELECT id, payload, state FROM pam_email_outbox
         WHERE state IN ('pending', 'failed')
           AND (json_extract(payload, '$.ref') = ? OR json_extract(payload, '$.paymentRequestRef') = ?)
         ORDER BY id`
      )
      .all(requestRef, requestRef) as unknown as { id: number; payload: string; state: string }[];
    return rows.map(({ id, payload, state }): PaymentRequestEmail => {
      const p = JSON.parse(payload) as Record<string, unknown>;
      // Routing entries keep their addresses as lists; decision entries keep them as "; " separated text.
      const addresses = (v: unknown): string => (Array.isArray(v) ? v.map(String).join('; ') : String(v ?? ''));
      return {
        key: `outbox-${id}`,
        direction: 'Sent',
        senderName: String(p.senderName ?? ''),
        senderEmail: String(p.senderEmail ?? ''),
        toAddresses: addresses(p.to),
        ccAddresses: addresses(p.cc),
        subject: String(p.subject ?? ''),
        body: String(p.body ?? ''),
        templateType: String(p.templateType ?? ''),
        sentAt: String(p.sentAt ?? ''),
        status: state === 'failed' ? 'Failed' : 'Waiting',
      };
    });
  }

  // ST-012 AC4: logs an email PAM sent for a payment request (routing assignment or dead-letter email).
  // AB#ST-009, criterion 1 (NFR-AUD-01): the log row and a "Sent Email" history event on the request are written in one
  // transaction, with the acting user (empty means "System"), the time, the subject as the new value and the sent email id.
  recordPaymentRequestEmailSent(requestId: number, e: PaymentRequestEmailLog, actor: string = ''): void {
    const row = this.db
      .prepare('SELECT REQUEST_REF AS ref FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?')
      .get(requestId) as unknown as { ref: string | null } | undefined;
    if (!row || !row.ref) throw new Error('Payment request not found.');
    const sentAt = new Date().toISOString();
    this.db.exec('BEGIN');
    try {
      this.insertPaymentRequestEmail(row.ref, e, actor, sentAt, e.attachments ?? []);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  // AB#ST-010, criterion 1 (NFR-AUD-02) with ST-028 / BR-EML-03, criterion 1: the outbox entry of a payment request email, written
  // BEFORE the email is sent. It holds the full email and its attachments. completeEmailAudit writes the log row once the send
  // has succeeded; a failed send removes the entry (abandonEmailAudit). Returns the outbox id.
  beginPaymentRequestEmailAudit(requestId: number, e: PaymentRequestEmailLog, actor: string = ''): number {
    const row = this.db
      .prepare('SELECT REQUEST_REF AS ref FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?')
      .get(requestId) as unknown as { ref: string | null } | undefined;
    if (!row || !row.ref) throw new Error('Payment request not found.');
    const now = new Date().toISOString();
    const payload = {
      kind: 'paymentRequest',
      ref: row.ref,
      senderName: e.senderName,
      senderEmail: e.senderEmail,
      to: e.to,
      cc: e.cc,
      subject: e.subject,
      body: e.body,
      html: e.html ?? '',
      templateType: e.templateType,
      testMode: e.testMode,
      actor,
      sentAt: now,
      attachments: (e.attachments ?? []).map((a) => ({
        filename: a.filename,
        contentType: a.contentType,
        contentBase64: Buffer.from(a.content).toString('base64'),
      })),
    };
    const r = this.db
      .prepare("INSERT INTO pam_email_outbox (payload, state, created_at) VALUES (?, 'pending', ?)")
      .run(JSON.stringify(payload), now);
    return Number(r.lastInsertRowid);
  }

  // ST-012 AC5: History of a payment request: events recorded in the event log plus the workflow events of the
  // intake and routing. Each workflow event carries the actor, field, old value and new value stored when it was
  // written; an event whose actor was not stored shows no user (no user is substituted).
  listPaymentRequestHistory(requestRef: string): EventLogEntry[] {
    const logged = this.listEvents('paymentRequest', requestRef, []);
    const t = 'PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY';
    this.installIntakeLogImmutability();
    const workflow = this.hasTable('PAM_WF_PAYMENT_REQUEST') && this.hasTable(t)
      ? (this.db
          .prepare(
            `SELECT h.EVENT_TYPE AS eventType, ${this.blankIfMissing(t, 'ACTOR', 'h.')} AS user,
                    ${this.blankIfMissing(t, 'FIELD', 'h.')} AS field,
                    ${this.blankIfMissing(t, 'OLD_VALUE', 'h.')} AS oldValue,
                    ${this.blankIfMissing(t, 'NEW_VALUE', 'h.')} AS newValue,
                    h.EVENT_AT AS createdAt
             FROM PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY h JOIN PAM_WF_PAYMENT_REQUEST r ON r.ID = h.REQUEST_ID
             WHERE r.REQUEST_REF = ? ORDER BY h.ID`
          )
          .all(requestRef) as unknown as { eventType: string; user: string; field: string; oldValue: string; newValue: string; createdAt: string }[])
      : [];
    const fromWorkflow: EventLogEntry[] = workflow.map((w): EventLogEntry => ({
      recordType: 'paymentRequest', recordId: requestRef, eventTypeId: 0, eventType: w.eventType, user: w.user ?? '',
      field: w.field ?? '', oldValue: w.oldValue ?? '', newValue: w.newValue ?? '', comment: '', createdAt: w.createdAt,
    }));
    return [...logged, ...fromWorkflow].sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
  }
}
