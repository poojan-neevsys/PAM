import { ContactStore } from '../contactStore';
import { AlertStore } from './alerts';
import { AdminEmailTemplate, CUSTOM_EMAIL_TEMPLATE_ID, EmailTemplate, SentEmailDetail } from './eventModel';

// Email templates, sent emails and the email audit.
export class EmailStore extends AlertStore {
  // AB#ST-015, criterion 1 (FR-ADM-03): every email template with its on/off state, for the Email templates screen.
  listAllEmailTemplates(): AdminEmailTemplate[] {
    const rows = this.db
      .prepare('SELECT id, name, alert_type AS alertType, subject, body, active FROM gmpa_email_template ORDER BY name, id')
      .all() as unknown as { id: number; name: string; alertType: string; subject: string; body: string; active: number }[];
    return rows.map((r) => ({
      id: Number(r.id),
      name: String(r.name),
      alertType: String(r.alertType),
      subject: String(r.subject),
      body: String(r.body ?? ''),
      active: Number(r.active) === 1,
    }));
  }

  // AB#ST-015, criterion 2 (FR-ADM-03): turns one template on or off. Returns false when no template has that id.
  setEmailTemplateActive(id: number, active: boolean): boolean {
    const result = this.db
      .prepare('UPDATE gmpa_email_template SET active = ? WHERE id = ?')
      .run(active ? 1 : 0, id);
    return Number(result.changes) > 0;
  }

  // AB#ST-016, criterion 3: one sent email (PAM_EMAIL_SENT) for the "View Email" page; undefined when no email has the id.
  getSentEmail(id: number): SentEmailDetail | undefined {
    if (!Number.isInteger(id) || id <= 0) return undefined;
    return this.db
      .prepare(
        `SELECT id, sender_name AS senderName, sender_email AS senderEmail, to_addresses AS toAddresses,
                cc_addresses AS ccAddresses, subject, body, template_type AS templateType, sent_at AS sentAt
         FROM pam_email_sent WHERE id = ?`
      )
      .get(id) as unknown as SentEmailDetail | undefined;
  }

  // AB#ST-016, criterion 3 (BR-EML / FR-HIS-01): where a sent email is linked to a grant history event (View Email), and the
  // payment request it belongs to ('' when none). Undefined when no sent email has the id.
  sentEmailAccess(id: number): { onGrantHistory: boolean; paymentRequestRef: string } | undefined {
    if (!Number.isInteger(id) || id <= 0) return undefined;
    const row = this.db
      .prepare(
        `SELECT p.payment_request_ref AS paymentRequestRef,
                EXISTS (SELECT 1 FROM event_log e WHERE e.record_type = 'grant' AND e.email_id = p.id) AS onGrantHistory
         FROM pam_email_sent p WHERE p.id = ?`
      )
      .get(id) as unknown as { paymentRequestRef: string; onGrantHistory: number } | undefined;
    if (row === undefined) return undefined;
    return { onGrantHistory: Number(row.onGrantHistory) === 1, paymentRequestRef: String(row.paymentRequestRef ?? '') };
  }

  // ST-009 AC2: logs a sent email and adds a "Sent Email" history event on each grant of the record.
  recordEmailSent(e: {
    grantIds: number[];
    recipient: string;
    senderName: string;
    senderEmail: string;
    to: string;
    cc: string;
    bcc: string;
    subject: string;
    body?: string;
    // AB#ST-010, criterion 1: the HTML part of the email, when it has one.
    html?: string;
    templateType: string;
    testMode: boolean;
    sentAt?: string;
  }): void {
    this.db.exec('BEGIN');
    try {
      this.writeEmailAudit(e);
      this.db.exec('COMMIT');
    } catch (err) {
      this.db.exec('ROLLBACK');
      throw err;
    }
  }

  // ST-028 / BR-EML-03, criterion 1: durable outbox so a sent email is never left without its log and history.
  // The payload is stored before sending; it is completed (logged, history event, outbox row removed) after sending.
  beginEmailAudit(e: Parameters<ContactStore['recordEmailSent']>[0]): number {
    const r = this.db
      .prepare("INSERT INTO pam_email_outbox (payload, state, created_at) VALUES (?, 'pending', ?)")
      .run(JSON.stringify({ ...e, sentAt: e.sentAt ?? new Date().toISOString() }), new Date().toISOString());
    return Number(r.lastInsertRowid);
  }

  // The send failed: nothing was sent, so nothing is audited.
  abandonEmailAudit(id: number): void {
    this.db.prepare("DELETE FROM pam_email_outbox WHERE id = ? AND state = 'pending'").run(id);
  }

  // The send succeeded: from now on the entry must end up in the log, even if completing fails and is retried.
  markEmailSent(id: number): void {
    this.db
      .prepare("UPDATE pam_email_outbox SET state = 'sent', payload = json_set(payload, '$.sentAt', ?) WHERE id = ?")
      .run(new Date().toISOString(), id);
  }

  listEmailsSent(): { grantId: number | null; subject: string; templateType: string; toAddresses: string; testMode: number }[] {
    return this.db
      .prepare('SELECT grant_id AS grantId, subject, template_type AS templateType, to_addresses AS toAddresses, test_mode AS testMode FROM pam_email_sent ORDER BY id')
      .all() as unknown as { grantId: number | null; subject: string; templateType: string; toAddresses: string; testMode: number }[];
  }

  // AB#PAM-11, performance: the grants of one recipient, filtered in SQL (not by loading every grant).
  listGrantsOfRecipient(recipient: string): { id: number; fain: string; recipient: string }[] {
    return (this.db
      .prepare('SELECT id, fain, recipient FROM grant_record WHERE recipient = ? ORDER BY id')
      .all(recipient) as unknown as { id: number; fain: string; recipient: string }[])
      .map((r) => ({ id: Number(r.id), fain: String(r.fain), recipient: String(r.recipient) }));
  }

  // ST-009 AC5: active templates whose alert type matches an active alert on the grant.
  // ST-027 / BR-EML-02: only active templates, offered by the record's active alerts (Custom Email is
  // always offered by the form). A template with a known name is matched by the alerts listed for it;
  // other templates fall back to their stored alert type.
  listEmailTemplates(grantId: number): EmailTemplate[] {
    // AB#FIX-02, criterion 1: the grant's active alert names, read from GMPA_ALERT (see activeAlertRows).
    const alerts = [...new Set(this.activeAlertRows([grantId]).map((a) => a.alert.trim().toLowerCase()))];
    const rows = this.db
      .prepare(
        `SELECT t.id AS id, t.name AS name, t.subject AS subject, t.body AS body, t.alert_type AS alertType
         FROM gmpa_email_template t WHERE t.active = 1 ORDER BY t.name, t.id`
      )
      .all() as unknown as (EmailTemplate & { alertType: string })[];
    // AB#FIX-03, criterion 2 (TPL-01 to TPL-05): the alert names are the GMPA_ALERT_TYPE names of alertCatalogue.ts (for example
    // "Full Draw 120 Days", "No Draw 90 Days", "SF-425 Delinquent 14+ Days"), so each template is offered by the alerts it applies to.
    const rules: Record<string, (a: string) => boolean> = {
      'uei 30 day reminder': (a) => a === 'uei exp 30 days',
      'uei 60 day reminder': (a) => a === 'uei exp 60 days',
      'uei expired reminder': (a) => a === 'uei expired',
      // ST-030 / TPL-01: offered by the 120, 60 and 30 day UEI expiration alerts.
      'uei 120 / 60 / 30 day reminder': (a) => a === 'uei exp 120 days' || a === 'uei exp 60 days' || a === 'uei exp 30 days',
      // ST-032 / TPL-03: offered by the SF-425 delinquent alerts (14+ days included).
      'sf-425 submission overdue': (a) => a === 'sf-425 delinquent' || a === 'sf-425 delinquent 14+ days',
      // ST-033 / TPL-04: offered by the no drawdown alerts (No Draw 90 / 120 / 180+ Days, and the "No Drawdown" names the nightly
      // refresh stores). AB#P-06, criterion 9: any active No Drawdown alert of the grant offers the template.
      'no drawdown': (a) => a.startsWith('no draw'),
      // ST-034 / TPL-05: offered by the full drawdown alert (catalogue name, or the name the nightly refresh stores).
      'full drawdown': (a) => a === 'full draw 120 days' || a === 'full drawdown 120 days',
    };
    return rows
      .filter((t) => {
        // ST-027 criterion 4: Custom Email (ID 9) is always offered, whatever the alerts.
        if (t.id === CUSTOM_EMAIL_TEMPLATE_ID) return true;
        const rule = rules[t.name.trim().toLowerCase()];
        return rule ? alerts.some(rule) : alerts.includes(t.alertType.trim().toLowerCase());
      })
      .map(({ id, name, subject, body }) => ({ id, name, subject, body }));
  }
}
