import type { SentEmailDetail } from './contactStore';
import { EmailLink, EmailLinks } from './EmailLink';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { formatEtDateTime } from './PaymentRequestsQueue';

// AB#ST-016, criterion 3 (FR-HIS-01): the "View Email" page of a Sent Email history event. Read-only; the body is shown as text.
export function SentEmailView({ email }: { email: SentEmailDetail }) {
  return (
    <main>
      <h1>Sent Email</h1>
      <dl>
        <dt>Subject</dt>
        <dd>{orEmptyDash(email.subject)}</dd>
        <dt>Date and Time</dt>
        <dd>{formatEtDateTime(email.sentAt) || EMPTY_VALUE}</dd>
        <dt>From</dt>
        <dd>
          {email.senderName.trim() === '' ? null : `${email.senderName} `}
          {email.senderEmail.trim() === '' ? EMPTY_VALUE : <EmailLink address={email.senderEmail} />}
        </dd>
        <dt>To</dt>
        <dd><EmailLinks value={email.toAddresses} fallback={EMPTY_VALUE} /></dd>
        <dt>Cc</dt>
        <dd><EmailLinks value={email.ccAddresses} fallback={EMPTY_VALUE} /></dd>
        <dt>Template</dt>
        <dd>{orEmptyDash(email.templateType)}</dd>
      </dl>
      <div className="email-body" style={{ whiteSpace: 'pre-wrap' }}>{email.body}</div>
    </main>
  );
}
