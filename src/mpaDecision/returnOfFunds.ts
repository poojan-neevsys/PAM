import { DatabaseSync } from 'node:sqlite';
import type { OutgoingEmail } from '../mailer';
import { ensureMpaIntakeSchema, extractAddress } from '../mpaIntake';
import { mailTargets, parseAssignedEmails, readMpaRoutingSettings, uniqueEmails } from '../mpaRouting';
import type { MpaRoutingSettings } from '../mpaRouting';
import { RETURN_OF_FUNDS_OPTIONS, RETURN_OF_FUNDS_REMAINING_STEPS, RETURN_OF_FUNDS_REOPEN_OPTION, assertStoredRequestStatus } from '../paymentRequestAlerts';
import { RETURN_OF_FUNDS_REQUESTED } from '../returnOfFundsTracking';
import { DecisionRequestRow, loadDecisionRequest, storeDecisionSnapshot } from './outbox';

// AB#ST-020, criteria 2-7 (FR-MPA-11, BR-MPA-24, BR-MPA-25): the Response to Request must be one of the two options,
// with their exact wording. Anything else (including no choice) is refused.
export function parseReturnOfFundsResponse(raw: unknown): string {
  const value = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>).responseToRequest : undefined;
  if (typeof value !== 'string' || !RETURN_OF_FUNDS_OPTIONS.includes(value)) throw new Error('A value is required.');
  return value;
}

// AB#ST-020, criterion 7 (BAN-08): the response stored with the Return of Funds (History event "Response to Request").
// Returns '' when no response is stored for the request.
export function readReturnOfFundsResponse(dbPath: string, requestRef: string): string {
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare(
        `SELECT h.NEW_VALUE AS response
         FROM PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY h
         JOIN PAM_WF_PAYMENT_REQUEST r ON r.ID = h.REQUEST_ID
         WHERE r.REQUEST_REF = ? AND h.FIELD = 'Response to Request'
         ORDER BY h.ID DESC
         LIMIT 1`
      )
      .get(requestRef) as unknown as { response: string } | undefined;
    return row?.response ?? '';
  } finally {
    db.close();
  }
}

// AB#ST-020, criterion 6 (N-04b, BR-MPA-26): the Return of Funds email to PMS. To = the PMS requester, CC = every owner.
// The body carries the chosen option's exact wording and, for reopen only, the GrantSolutions steps that remain.
function buildReturnOfFundsEmail(
  requestRef: string,
  documentNumber: string,
  response: string,
  decisionUser: string,
  decisionDate: string,
  row: DecisionRequestRow,
  to: string[],
  cc: string[],
  settings: MpaRoutingSettings
): OutgoingEmail {
  const originalFields: [string, string][] = [
    ['From', row.fromAddress],
    ['Sent', row.sentAt],
    ['To', row.toAddresses],
    ['CC', row.ccAddresses],
    ['Subject', row.subject],
  ];
  const reopen = response === RETURN_OF_FUNDS_REOPEN_OPTION;
  const text = [
    'Hello,',
    '',
    `A Return of Funds decision has been made on your Request ${requestRef}.`,
    response,
    `Document #: ${documentNumber}`,
    `Decision User: ${decisionUser}`,
    `Decision Date: ${decisionDate}`,
    '',
    ...(reopen
      ? ['Remaining steps:', ...RETURN_OF_FUNDS_REMAINING_STEPS.map((step, i) => `${i + 1}. ${step}`), '']
      : []),
    'Thank you!',
    '',
    '----- Original email -----',
    ...originalFields.map(([k, v]) => `${k}: ${v}`),
    '',
    row.bodyText,
  ].join('\n');
  return {
    from: { name: 'No Reply', email: settings.noReplyAddress },
    to,
    cc,
    bcc: [],
    subject: `RE: ${row.subject}`,
    text,
    attachments: [],
    // AB#ST-060, criterion 1: MPA email (test mode from pam.mpa.testMode).
    emailType: 'mpa',
  };
}

// AB#ST-020, criterion 6: builds the Return of Funds email before any write, so a refused email changes nothing.
export function prepareReturnOfFundsEmail(
  dbPath: string,
  requestRef: string,
  response: string,
  decisionUser: string,
  nowIso: string,
  env: Record<string, string | undefined>
): { email: OutgoingEmail; testMode: boolean } {
  const settings = readMpaRoutingSettings(env);
  const db = new DatabaseSync(dbPath);
  let row: DecisionRequestRow | undefined;
  try {
    ensureMpaIntakeSchema(db);
    row = loadDecisionRequest(db, requestRef);
  } finally {
    db.close();
  }
  if (!row) throw new Error('Payment request not found.');
  // The same checks as a decision email (N-04): a requester address and the no-reply address are required.
  const requester = extractAddress(row.fromAddress);
  if (requester === '') throw new Error('PMS requester address is missing.');
  if (settings.noReplyAddress === '') throw new Error('MPA no-reply address is not configured.');
  // Refused when test mode has no test list; the real recipients are queued and routed at send time (AB#ST-026).
  mailTargets([requester], settings);
  const owners = uniqueEmails(parseAssignedEmails(row.assigned));
  const email = buildReturnOfFundsEmail(
    requestRef,
    (row.documentNumber ?? '').trim(),
    response,
    decisionUser,
    nowIso.slice(0, 10),
    row,
    uniqueEmails([requester]),
    owners,
    settings
  );
  return { email, testMode: settings.testMode };
}

// AB#ST-029, criterion 3 (BR-MPA-05, PF-08): Confirm Return of Funds is a terminal decision. In one transaction (the
// caller's) it stores the status Return of Funds with its source, user, time and the grant's PMS amounts, writes the
// Archive decision values on the grant-level request rows, and records the status change and the chosen response in
// the request history. The PMS email is queued by the caller in the same transaction (AB#ST-020, criterion 6).
export function recordReturnOfFunds(
  db: DatabaseSync,
  requestId: number,
  requestRef: string,
  user: string,
  nowIso: string,
  source: string,
  response: string,
  note: string = ''
): void {
  const status = assertStoredRequestStatus('Return of Funds');
  const previous = db
    .prepare(
      "SELECT COALESCE(STATUS, '') AS status, COALESCE(ROUTED_DOCUMENT_NUMBER, '') AS documentNumber FROM PAM_WF_PAYMENT_REQUEST WHERE ID = ?"
    )
    .get(requestId) as unknown as { status: string; documentNumber: string } | undefined;
  if (!previous) throw new Error('Payment request not found.');
  // AB#ST-030, criteria 1-2: decision snapshot (PMS totals) and source, written in the same transaction.
  // AB#ST-029, criterion 1: the decision, its user and time are stored on PAM_WF_PAYMENT_REQUEST by storeDecisionSnapshot.
  storeDecisionSnapshot(db, requestId, status, source, user, nowIso, previous.documentNumber, note);
  db.prepare(
    'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(requestId, 'Request Changed', nowIso, user, 'Status', previous.status, status);
  // AB#ST-020, criterion 7: the chosen Response to Request, read back for the Return of Funds banner.
  db.prepare(
    'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(requestId, 'Action Taken', nowIso, user, 'Response to Request', '', response);
  // AB#PAM-11, criterion 5: the decision note entered with the Return of Funds is shown in the request History tab.
  if (note !== '') {
    db.prepare(
      'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
    ).run(requestId, 'Request Changed', nowIso, user, 'Decision Note', '', note);
  }
  // AB#R-65, criterion 1: confirming the reopen answer starts the Return of Funds tracking. The other answer sets no tracking status.
  if (response === RETURN_OF_FUNDS_REOPEN_OPTION) {
    setReturnOfFundsTrackingStatus(db, requestId, '', RETURN_OF_FUNDS_REQUESTED, 'Return of Funds Tracking', user, nowIso);
  }
}

// AB#R-65, criterion 3: stores a tracking status and writes its single history event (old and new status). The caller
// passes the old status it works from (an older request with no stored status counts as Return Of Funds Requested).
export function setReturnOfFundsTrackingStatus(
  db: DatabaseSync,
  requestId: number,
  oldStatus: string,
  newStatus: string,
  field: string,
  actor: string,
  nowIso: string
): void {
  db.prepare('UPDATE PAM_WF_PAYMENT_REQUEST SET RETURN_OF_FUNDS_TRACKING_STATUS = ? WHERE ID = ?').run(newStatus, requestId);
  db.prepare(
    'INSERT INTO PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY (REQUEST_ID, EVENT_TYPE, EVENT_AT, ACTOR, FIELD, OLD_VALUE, NEW_VALUE) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(requestId, 'Request Changed', nowIso, actor, field, oldStatus, newStatus);
}
