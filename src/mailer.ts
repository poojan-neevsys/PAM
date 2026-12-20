import net from 'node:net';
import type { EmailType } from './featureFlags';
import { emailTestRecipientsRaw, isEmailTestModeOn } from './featureFlags';

// ST-008 (N-01): file attached to an outgoing email (the original PMS email attachments).
export interface OutgoingAttachment {
  filename: string;
  contentType: string;
  content: Uint8Array;
}

export interface OutgoingEmail {
  from: { name: string; email: string };
  to: string[];
  cc: string[];
  bcc: string[];
  subject: string;
  // Plain-text body (alternative part).
  text: string;
  // Sanitized rich-text body (HTML part), including the bold signature.
  html?: string;
  attachments?: OutgoingAttachment[];
  // AB#ST-060, criterion 1 (TR-INT-06): 'mpa' for MPA email, 'user' for user-sent email (the default).
  emailType?: EmailType;
  // AB#FIX-03, criterion 3: a system email (N-03, N-06, N-07) is sent from its From address, the configured no-reply address,
  // instead of the shared PAM mailbox. Other emails keep the shared PAM mailbox as their sender.
  systemSender?: boolean;
  // AB#PAM-12, criterion 3: raw test recipient list (same format as PAM_MPA_TEST_RECIPIENTS) used in test mode for this email.
  // When it is not set, the email type's test list applies.
  testRecipients?: string;
}

const b64 = (s: string) => (Buffer.from(s, 'utf8').toString('base64').match(/.{1,76}/g) ?? ['']).join('\r\n');
const b64Bytes = (bytes: Uint8Array) =>
  (Buffer.from(bytes).toString('base64').match(/.{1,76}/g) ?? ['']).join('\r\n');
// Header parameter values: no quotes or line breaks.
const cleanParam = (v: string) => clean(v).replace(/"/g, '');

export type Mailer = (mail: OutgoingEmail) => Promise<void>;

// Header values never contain line breaks (prevents header injection).
const clean = (v: string) => v.replace(/[\r\n]+/g, ' ').trim();

// AB#ST-058, criterion 2: a configuration problem is reported as a send failure and is retried like any other failure.
class MailConfigError extends Error {}
const configError = (message: string) => new MailConfigError(message);

// AB#ST-058, criterion 1: the PAM mailbox is the shared PAM mailbox (PAM_EMAIL_BCC). The message is sent from it, for both
// the MAIL FROM envelope and the From header; the sender address supplied by the caller is not used. AB#FIX-03, criterion 3:
// the exception is a system email (systemSender), which is sent from the no-reply address instead.
const pamMailboxAddress = (): string => clean(process.env.PAM_EMAIL_BCC ?? '');

// AB#ST-060, criterion 1: when test mode is on, the intended recipients are listed at the top of the body so the test
// reviewer can see who the email was meant for.
const intendedRecipientLines = (mail: OutgoingEmail): string[] => {
  const list = (addresses: string[]) => addresses.map(clean).join(', ') || '(none)';
  return [
    'TEST MODE: this email was sent to test recipients only.',
    `Intended To: ${list(mail.to)}`,
    `Intended Cc: ${list(mail.cc)}`,
    `Intended Bcc: ${list(mail.bcc)}`,
  ];
};

const escapeHtml = (s: string): string =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);

// AB#ST-058, criterion 2: failed sends are retried up to SEND_ATTEMPTS times in total, RETRY_DELAY_MS apart.
const SEND_ATTEMPTS = 3;
const RETRY_DELAY_MS = 2000;

// AB#ST-058, criterion 1: a single SMTP conversation. Callers use smtpMailer, which logs and retries.
const smtpSendOnce = (mail: OutgoingEmail): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    const host = process.env.PAM_SMTP_HOST;
    if (!host) return reject(configError('mail relay not configured'));
    // ST-029 AC1 (BR-EML-04): the PAM shared mailbox is always BCC'd (envelope only, no Bcc header).
    // Refuse to send when it is not configured, so no email goes out without the BCC.
    const shared = pamMailboxAddress();
    if (!shared) return reject(configError('shared mailbox not configured'));
    // AB#FIX-03, criterion 3: a system email is sent from the no-reply address (its From address); refused when that is empty.
    const sender = mail.systemSender ? clean(mail.from.email) : shared;
    if (sender === '') return reject(configError('no-reply address not configured'));
    // AB#ST-005, criterion 2 (NFR-SEC-05): the mailbox credentials are read from the environment (PAM_SMTP_USER and
    // PAM_SMTP_PASSWORD), never from the repository. A relay that needs them is only used with both; a partial setting is
    // refused so that mail is never sent with a half-configured login.
    const smtpUser = clean(process.env.PAM_SMTP_USER ?? '');
    const smtpPassword = process.env.PAM_SMTP_PASSWORD ?? '';
    if ((smtpUser === '') !== (smtpPassword === '')) return reject(configError('mail relay credentials not configured'));
    // AB#ST-008, criterion 1 (NFR-SEC-09, TR-INT-06): real recipients are used only when the deployment is positively
    // identified as production (PAM_DEPLOYMENT_ENVIRONMENT=production). Any other value, or none, is test-only: every email
    // goes only to the fixed test address list (PAM_EMAIL_ADMINS). NODE_ENV is deliberately not used for this decision.
    // Real recipients, Cc and the shared mailbox are dropped from the envelope and the headers. Refused when test mode is
    // on and no test address is configured.
    // AB#ST-035, criterion 1 (NFR-MNT-04.2): the runtime test mode switch (PAM_TEST_MODE) also turns test mode on; it is read per send.
    // AB#ST-060, criteria 1-2 (TR-INT-06): the email type picks the switch (pam.mpa.testMode or pam.email.testMode, on by
    // default) and the test recipients: pam.mpa.testRecipients for MPA email (falls back to the test list), otherwise the test list.
    const emailType: EmailType = mail.emailType ?? 'user';
    const testMode = isEmailTestModeOn(emailType, process.env);
    const testList = (mail.testRecipients ?? emailTestRecipientsRaw(emailType, process.env))
      .split(/[;,]/)
      .map((a) => clean(a))
      .filter((a, i, all) => a !== '' && all.findIndex((b) => b.toLowerCase() === a.toLowerCase()) === i);
    if (testMode && testList.length === 0) return reject(configError('test mode is on but no test address is configured'));
    const port = Number(process.env.PAM_SMTP_PORT ?? 25);
    const sock = net.connect({ host, port });
    sock.setTimeout(15_000, () => sock.destroy(new Error('timeout')));
    // AB#ST-008, criterion 1: in test mode the recipients are the test list only.
    const toList = testMode ? testList : mail.to;
    const ccList = testMode ? [] : mail.cc;
    const bcc = testMode
      ? []
      : mail.bcc.some((b) => clean(b).toLowerCase() === shared.toLowerCase())
        ? mail.bcc
        : [...mail.bcc, shared];
    const rcpts = [...toList, ...ccList, ...bcc];
    // AB#ST-060, criterion 1: in test mode the intended recipients are listed at the top of both body parts.
    const intended = testMode ? intendedRecipientLines(mail) : [];
    const textBody = intended.length > 0 ? [...intended, '', mail.text].join('\n') : mail.text;
    const htmlBody =
      mail.html === undefined
        ? ''
        : intended.length > 0
          ? `<p>${intended.map(escapeHtml).join('<br>')}</p>${mail.html}`
          : mail.html;
    // Body: text/plain, or multipart/alternative when HTML is present (N-01: HTML with plain-text alternative).
    const bodyType =
      mail.html !== undefined
        ? 'multipart/alternative; boundary="pam-alt-boundary"'
        : 'text/plain; charset=utf-8';
    const bodyLines =
      mail.html !== undefined
        ? [
            '--pam-alt-boundary',
            'Content-Type: text/plain; charset=utf-8',
            'Content-Transfer-Encoding: base64',
            '',
            b64(textBody),
            '--pam-alt-boundary',
            'Content-Type: text/html; charset=utf-8',
            'Content-Transfer-Encoding: base64',
            '',
            b64(htmlBody),
            '--pam-alt-boundary--',
          ]
        : [textBody.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..')];
    // ST-008 (N-01): attachments make the message multipart/mixed; the body becomes its first part.
    const attachments = mail.attachments ?? [];
    const attachmentLines = attachments.flatMap((a) => [
      '--pam-mixed-boundary',
      `Content-Type: ${cleanParam(a.contentType) || 'application/octet-stream'}; name="${cleanParam(a.filename)}"`,
      `Content-Disposition: attachment; filename="${cleanParam(a.filename)}"`,
      'Content-Transfer-Encoding: base64',
      '',
      b64Bytes(a.content),
    ]);
    const messageLines =
      attachments.length === 0
        ? [`Content-Type: ${bodyType}`, '', ...bodyLines]
        : [
            'Content-Type: multipart/mixed; boundary="pam-mixed-boundary"',
            '',
            '--pam-mixed-boundary',
            `Content-Type: ${bodyType}`,
            '',
            ...bodyLines,
            ...attachmentLines,
            '--pam-mixed-boundary--',
          ];
    const data = [
      `From: ${clean(mail.from.name).replace(/[<>"]/g, '')} <${sender}>`,
      `To: ${toList.map(clean).join(', ')}`,
      ...(ccList.length ? [`Cc: ${ccList.map(clean).join(', ')}`] : []),
      `Subject: ${clean(mail.subject)}`,
      'MIME-Version: 1.0',
      ...messageLines,
    ].join('\r\n');
    const steps = [
      // AB#ST-005, criterion 2: AUTH PLAIN with the mailbox credentials from the environment, only when they are set.
      ...[
        `EHLO pam`,
        ...(smtpUser !== ''
          ? [`AUTH PLAIN ${Buffer.from(`\0${smtpUser}\0${smtpPassword}`, 'utf8').toString('base64')}`]
          : []),
        `MAIL FROM:<${sender}>`,
        ...rcpts.map((r) => `RCPT TO:<${clean(r)}>`),
        'DATA',
      ],
      `${data}\r\n.`,
      'QUIT',
    ];
    let i = -1;
    let buf = '';
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      // Wait for a complete final reply line ("NNN text").
      const lines = buf.split('\r\n');
      if (lines.length < 2) return;
      const last = lines[lines.length - 2];
      if (!/^\d{3} /.test(last)) return;
      buf = '';
      const code = Number(last.slice(0, 3));
      if (code >= 400) return sock.destroy(new Error('smtp error'));
      i += 1;
      if (i >= steps.length) return sock.end();
      sock.write(`${steps[i]}\r\n`);
      if (steps[i] === 'QUIT') resolve();
    });
    sock.on('error', reject);
    sock.on('close', () => reject(new Error('connection closed')));
  });

// AB#ST-058, criterion 1: the message is logged before each send attempt (recipients counted, no addresses or content).
function logBeforeSend(attempt: number, mail: OutgoingEmail): void {
  const recipients = mail.to.length + mail.cc.length + mail.bcc.length;
  // AB#FIX-03, criterion 3: the log names the sender kind, so a system email is not logged as sent from the shared mailbox.
  const from = mail.systemSender ? 'the no-reply address' : pamMailboxAddress() || '(PAM mailbox not configured)';
  console.info(`[email] Sending from ${from} (attempt ${attempt} of ${SEND_ATTEMPTS}, ${recipients} recipient(s)).`);
}

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

// ST-009 AC2: minimal SMTP client; relay is configured with PAM_SMTP_HOST / PAM_SMTP_PORT (no credentials in code).
// AB#ST-058, criterion 1: every message is logged before it is sent and is sent from the PAM mailbox (its From address).
// AB#ST-058, criterion 2: a failed send is detected (SMTP error, timeout or dropped connection) and retried.
export const smtpMailer: Mailer = async (mail) => {
  let lastError: unknown = new Error('email not sent');
  for (let attempt = 1; attempt <= SEND_ATTEMPTS; attempt++) {
    logBeforeSend(attempt, mail);
    try {
      await smtpSendOnce(mail);
      return;
    } catch (error) {
      lastError = error;
      console.warn(`[email] Send attempt ${attempt} failed: ${error instanceof Error ? error.message : 'unknown error'}.`);
      if (attempt < SEND_ATTEMPTS) await pause(RETRY_DELAY_MS);
    }
  }
  throw lastError;
};
