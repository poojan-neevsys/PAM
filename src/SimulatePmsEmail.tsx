import type { DecisionEmailResult, DecisionRefusalReason, MpaDecisionAction } from './mpaDecision';
import { extractAddress } from './mpaIntake';
import type { MpaIntakeResult } from './mpaIntake';
import type { SimulationDocuments } from './mpaIntake/process';
import { isValidAddress } from './SendEmail';

// AB#PAM-10, criteria 2-3 (FR-MPA-01, FR-MPA-13, PF-01, PF-03): the "Simulate PMS email" test page for administrators. A submitted
// email (sender, subject, body and an optional attachment) runs through the normal intake (processMpaIntakeMessage) or decision
// handling (processMpaDecisionEmail), and the page shows what happened. The route is refused in Production (server.ts).

export type SimulationKind = 'intake' | 'decision';
export type SimulationField = 'kind' | 'from' | 'subject' | 'body' | 'attachment' | 'testCase' | 'receivedAt' | 'form';
export type SimulationErrors = Partial<Record<SimulationField, string>>;
export interface SimulationValues {
  from: string;
  subject: string;
  body: string;
  // AB#PAM-24: the chosen test case and the received date and time (ET, YYYY-MM-DDTHH:mm), kept when the form is shown again.
  testCase?: string;
  receivedAt?: string;
}

// AB#PAM-24, criterion 1 (FR-MPA-01): the test cases. Picking one fills the subject and body (the user can still change them).
export const SIMULATE_TEST_CASES: readonly string[] = ['In Review', 'Needs Routing', 'Return of Funds', 'Two grants', 'Custom'];
export const SIMULATE_TEST_MODE_OFF_MESSAGE = 'Test mode is off, so nothing was sent. Turn on test mode to use this page.';
export const SIMULATE_NO_TWO_GRANTS_MESSAGE = 'No document number with two grants was found.';

// AB#PAM-24, criterion 1: the text each test case fills in. Custom is empty. The document number, reason and amount are read
// from the body by the intake ($ marks the amount). A document number is left out when none was found.
export function simulationPresets(documents: SimulationDocuments | undefined): Record<string, { subject: string; body: string }> {
  const docLine = (doc: string | null | undefined): string => (doc ? `Document number: ${doc}\n` : '');
  return {
    'In Review': {
      subject: 'Payment Request',
      body: `${docLine(documents?.inReview)}Reason: Expired Payment\nAmount: $1000.00`,
    },
    'Needs Routing': { subject: 'Payment Request', body: 'Amount: $1000.00' },
    'Return of Funds': {
      subject: 'Payment Request',
      body: `${docLine(documents?.returnOfFunds)}Reason: Return of Funds\nAmount: $1000.00`,
    },
    'Two grants': {
      subject: 'Payment Request',
      body: `${docLine(documents?.twoGrants)}Amount: $1000.00`,
    },
    Custom: { subject: '', body: '' },
  };
}
export interface SimulationResult {
  // warning: the change was saved but its notification email could not be sent (yellow, with an optional link).
  tone: 'success' | 'refused' | 'warning';
  text: string;
  href?: string;
}

// Assumption: the attachment is read in the browser and sent as base64 text inside the form body. PAM reads a form body of up to
// 20 KB, so the attachment is limited to 8 KB of file content.
export const SIMULATE_ATTACHMENT_MAX_BYTES = 8192;
const MAX_FROM = 254;
const MAX_SUBJECT = 200;
const MAX_BODY = 2000;
const MAX_NAME = 255;
const BASE64_TEXT = /^[A-Za-z0-9+/]*={0,2}$/;

export const SIMULATE_FAILED_MESSAGE = 'The email could not be processed. Try again.';

export interface SimulatedEmailInput {
  kind: SimulationKind;
  from: string;
  subject: string;
  body: string;
  attachment?: { filename: string; contentType: string; contentBase64: string };
}

export interface SimulatedEmailForm {
  kind: SimulationKind;
  values: SimulationValues;
  errors: SimulationErrors;
  // Present only when every field is valid.
  input?: SimulatedEmailInput;
}

// Validates the posted form on the server (the browser checks are extra). No submitted value is echoed in an error message.
export function parseSimulatedEmail(form: URLSearchParams): SimulatedEmailForm {
  const kindRaw = form.get('kind') ?? '';
  const kind: SimulationKind = kindRaw === 'decision' ? 'decision' : 'intake';
  const values: SimulationValues = {
    from: (form.get('from') ?? '').trim().slice(0, MAX_FROM + 1),
    subject: (form.get('subject') ?? '').trim(),
    body: (form.get('body') ?? '').slice(0, MAX_BODY + 1),
  };
  const errors: SimulationErrors = {};
  if (kindRaw !== 'intake' && kindRaw !== 'decision') errors.kind = 'Choose the type of email.';
  if (values.from.length > MAX_FROM || !isValidAddress(extractAddress(values.from))) {
    errors.from = 'Enter a valid sender email address.';
  }
  if (values.subject === '') errors.subject = 'Enter a subject.';
  else if (values.subject.length > MAX_SUBJECT) errors.subject = 'The subject can be up to 200 characters.';
  if (values.body.length > MAX_BODY) errors.body = 'The body can be up to 2,000 characters.';

  let attachment: SimulatedEmailInput['attachment'];
  const attachmentData = (form.get('attachmentBase64') ?? '').trim();
  if (attachmentData !== '') {
    const size = BASE64_TEXT.test(attachmentData) ? Buffer.from(attachmentData, 'base64').byteLength : -1;
    if (size < 0) errors.attachment = 'The attachment could not be read. Choose the file again.';
    else if (size > SIMULATE_ATTACHMENT_MAX_BYTES) errors.attachment = 'The attachment is larger than 8 KB. Choose a smaller file.';
    else {
      attachment = {
        filename: (form.get('attachmentName') ?? '').trim().slice(0, MAX_NAME) || 'attachment',
        contentType: (form.get('attachmentType') ?? '').trim().slice(0, MAX_NAME) || 'application/octet-stream',
        contentBase64: attachmentData,
      };
    }
  }

  const valid = Object.keys(errors).length === 0;
  return {
    kind,
    values,
    errors,
    input: valid ? { kind, from: values.from, subject: values.subject, body: values.body, attachment } : undefined,
  };
}

// Why an intake email was refused, in words (no request was created for these outcomes).
const INTAKE_REFUSALS: Partial<Record<MpaIntakeResult['outcome'], string>> = {
  'intake-off': 'Refused: MPA intake is switched off. The email was stored, but no request was created.',
  'not-addressed-to-intake': 'Refused: the email is not addressed to the MPA intake address. The email was stored, but no request was created.',
  'sender-domain-not-allowed': 'Refused: the sender domain is not allowed. The email was stored, but no request was created.',
};

// AB#PAM-10, criterion 3: the request created (with its status, Needs Routing or Open) or the reason the email was refused.
export function intakeResultText(result: MpaIntakeResult, status: string): SimulationResult {
  if (result.processed && result.paymentRequestId !== null) {
    return { tone: 'success', text: `Request created: ${result.paymentRequestId}. Status: ${status !== '' ? status : 'not recorded'}.` };
  }
  return { tone: 'refused', text: INTAKE_REFUSALS[result.outcome] ?? SIMULATE_FAILED_MESSAGE };
}

// AB#R-62, criteria 2-3: the change was saved but its email could not be sent. The yellow message is the one the request
// pages show; when the request is known (a new intake request) the result links to it. A save failure is not this result.
export function savedEmailNotSentResult(paymentRequestId?: string): SimulationResult {
  return {
    tone: 'warning',
    text: 'Saved. The notification email could not be sent.',
    href: paymentRequestId !== undefined ? `/payment-requests/${encodeURIComponent(paymentRequestId)}` : undefined,
  };
}

const DECISION_WORDS: Record<MpaDecisionAction, string> ={ Approve: 'Approved', Reject: 'Rejected', Cancel: 'Cancelled' };

// AB#PAM-10, criterion 3: the reason each ignored decision email was refused (DecisionEmailResult.refusal from mpaDecision.ts).
const DECISION_REFUSALS: Record<DecisionRefusalReason, string> = {
  'intake-off': 'Refused: MPA intake is switched off. Nothing was changed.',
  'sender-domain-not-allowed': 'Refused: the sender domain is not allowed. Nothing was changed.',
  'no-request-id': 'Refused: no Request ID (PA-NNNNNNNN-NNNNNNNN) was found after "Payment Request" in the subject. Nothing was changed.',
  'unknown-request': 'Refused: no payment request has this Request ID. Nothing was changed.',
  'decision-key-mismatch': 'Refused: the Decision Key does not match the payment request. Nothing was changed.',
  'request-not-visible': 'Refused: the payment request was not found for this sender. Nothing was changed.',
  'action-not-allowed': 'Refused: this decision is not allowed for the request in its current state. Nothing was changed.',
  'value-required': 'Refused: a required value on the request is missing or invalid. Nothing was changed.',
};

// AB#PAM-10, criterion 3: the decision recorded, or the reason the decision email was refused or ignored.
export function decisionResultText(result: DecisionEmailResult): SimulationResult {
  if (result.outcome === 'decided' && result.action !== null && result.paymentRequestId !== null) {
    return { tone: 'success', text: `Decision recorded: ${DECISION_WORDS[result.action]} for ${result.paymentRequestId}.` };
  }
  if (result.outcome === 'already-submitted') {
    return {
      tone: 'refused',
      text: `Refused: a decision has already been submitted for ${result.paymentRequestId ?? 'this request'}. Only the first valid decision is recorded.`,
    };
  }
  const reason = result.refusal !== undefined ? DECISION_REFUSALS[result.refusal] : undefined;
  return { tone: 'refused', text: reason ?? SIMULATE_FAILED_MESSAGE };
}

// Client-side helper: reads the chosen attachment into the hidden fields as base64 and then submits the form. Without a file
// the form is submitted as it is. The file input has no name, so the file itself is never sent as a form field.
// AB#PAM-24, criterion 1: picking a test case fills the subject and body fields from its preset (the values are JSON, not user input).
function simulatePresetScript(documents: SimulationDocuments | undefined): string {
  return `(function(){
var sel=document.getElementById('simulate-test-case');if(!sel)return;
var presets=${JSON.stringify(simulationPresets(documents))};
sel.addEventListener('change',function(){
var p=Object.prototype.hasOwnProperty.call(presets,sel.value)?presets[sel.value]:null;if(!p)return;
document.getElementById('simulate-subject').value=p.subject;
document.getElementById('simulate-body').value=p.body;
});
})();`;
}

// The page script: the test case presets (AB#PAM-24, criterion 1) and the attachment reader.
export function simulateScript(documents: SimulationDocuments | undefined): string {
  return `${simulatePresetScript(documents)}(function(){
var f=document.getElementById('simulate-form');if(!f||!window.FileReader)return;
var file=document.getElementById('simulate-attachment');
var err=document.getElementById('simulate-attachment-error');
var MAX=${SIMULATE_ATTACHMENT_MAX_BYTES};
f.addEventListener('submit',function(e){
if(f.getAttribute('data-attachment-ready')==='1')return;
var list=file&&file.files;if(!list||list.length===0)return;
e.preventDefault();
var picked=list[0];
if(picked.size>MAX){if(err)err.textContent='The attachment is larger than 8 KB. Choose a smaller file.';file.focus();return;}
var reader=new FileReader();
reader.onload=function(){
var bytes=new Uint8Array(reader.result),bin='';
for(var i=0;i<bytes.length;i++)bin+=String.fromCharCode(bytes[i]);
document.getElementById('simulate-attachment-name').value=picked.name;
document.getElementById('simulate-attachment-type').value=picked.type||'application/octet-stream';
document.getElementById('simulate-attachment-data').value=btoa(bin);
f.setAttribute('data-attachment-ready','1');
f.submit();};
reader.onerror=function(){if(err)err.textContent='The attachment could not be read. Try again.';};
reader.readAsArrayBuffer(picked);
});
})();`;
}

// AB#R-62: the same yellow colours as the "Saved. The notification email could not be sent." notice (EmailNotSentNotice).
const SAVED_EMAIL_NOT_SENT_STYLE = { background: '#FFF4E5', borderLeft: '4px solid #8A4B00', padding: '12px 16px' } as const;

export interface SimulatePmsEmailPageProps {
  kind: SimulationKind;
  values: SimulationValues;
  errors: SimulationErrors;
  result?: SimulationResult;
  documents?: SimulationDocuments;
}

export function SimulatePmsEmailPage({ kind, values, errors, result, documents }: SimulatePmsEmailPageProps) {
  return (
    <main>
      <h1>Simulate PMS email</h1>
      <p>
        Test page for administrators. The email runs through normal intake or decision handling. It is not available in Production.
      </p>
      {errors.form !== undefined && <p role="alert">{errors.form}</p>}
      {result !== undefined && result.tone === 'warning' && (
        <p role="status" id="simulate-result" data-toast="email-not-sent" style={SAVED_EMAIL_NOT_SENT_STYLE}>
          {result.text}
          {result.href !== undefined && (
            <>
              {' '}
              <a href={result.href}>Open the payment request</a>
            </>
          )}
        </p>
      )}
      {result !== undefined && result.tone !== 'warning' && (
        <p role={result.tone === 'refused' ? 'alert' : 'status'} id="simulate-result">
          {result.text}
        </p>
      )}
      <form method="post" action="/admin/simulate-email" id="simulate-form" aria-label="Simulate PMS email form">
        <fieldset>
          <legend>Type of email</legend>
          <p>
            <label>
              <input type="radio" name="kind" value="intake" defaultChecked={kind === 'intake'} /> Intake: PMS payment request email
            </label>
          </p>
          <p>
            <label>
              <input type="radio" name="kind" value="decision" defaultChecked={kind === 'decision'} /> Decision: reply from a reviewer
            </label>
          </p>
          {errors.kind !== undefined && <p role="alert">{errors.kind}</p>}
        </fieldset>
        <p>
          <label htmlFor="simulate-test-case">Test case</label>{' '}
          <select
            id="simulate-test-case"
            name="testCase"
            required
            defaultValue={values.testCase ?? ''}
            aria-invalid={errors.testCase !== undefined ? 'true' : undefined}
            aria-describedby={errors.testCase !== undefined ? 'simulate-test-case-error' : undefined}
          >
            <option value="">Choose a test case</option>
            {SIMULATE_TEST_CASES.map((testCase) => (
              <option key={testCase} value={testCase}>
                {testCase}
              </option>
            ))}
          </select>
          {errors.testCase !== undefined && <span id="simulate-test-case-error" role="alert">{errors.testCase}</span>}
          {documents !== undefined && documents.twoGrants === null && <span> {SIMULATE_NO_TWO_GRANTS_MESSAGE}</span>}
        </p>
        <p>
          <label htmlFor="simulate-received">Received date and time (ET)</label>{' '}
          <input
            id="simulate-received"
            name="receivedAt"
            type="datetime-local"
            required
            defaultValue={values.receivedAt ?? ''}
            aria-invalid={errors.receivedAt !== undefined ? 'true' : undefined}
            aria-describedby={errors.receivedAt !== undefined ? 'simulate-received-error' : undefined}
          />
          {errors.receivedAt !== undefined && <span id="simulate-received-error" role="alert">{errors.receivedAt}</span>}
        </p>
        <p>
          <label htmlFor="simulate-from">Sender (From)</label>
          <input
            id="simulate-from"
            name="from"
            type="text"
            value={values.from}
            aria-invalid={errors.from !== undefined ? 'true' : undefined}
            aria-describedby={errors.from !== undefined ? 'simulate-from-error' : undefined}
          />
          {errors.from !== undefined && <span id="simulate-from-error" role="alert">{errors.from}</span>}
        </p>
        <p>
          <label htmlFor="simulate-subject">Subject</label>
          <input
            id="simulate-subject"
            name="subject"
            type="text"
            value={values.subject}
            aria-invalid={errors.subject !== undefined ? 'true' : undefined}
            aria-describedby={errors.subject !== undefined ? 'simulate-subject-error' : undefined}
          />
          {errors.subject !== undefined && <span id="simulate-subject-error" role="alert">{errors.subject}</span>}
        </p>
        <p>
          <label htmlFor="simulate-body">Body</label>
          <textarea
            id="simulate-body"
            name="body"
            rows={8}
            defaultValue={values.body}
            aria-invalid={errors.body !== undefined ? 'true' : undefined}
            aria-describedby={errors.body !== undefined ? 'simulate-body-error' : undefined}
          />
          {errors.body !== undefined && <span id="simulate-body-error" role="alert">{errors.body}</span>}
        </p>
        <p>
          <label htmlFor="simulate-attachment">Attachment (optional, up to 8 KB)</label>
          <input id="simulate-attachment" type="file" aria-describedby="simulate-attachment-error" />
          <span id="simulate-attachment-error" role="alert">{errors.attachment ?? ''}</span>
          <input type="hidden" name="attachmentName" id="simulate-attachment-name" value="" />
          <input type="hidden" name="attachmentType" id="simulate-attachment-type" value="" />
          <input type="hidden" name="attachmentBase64" id="simulate-attachment-data" value="" />
        </p>
        <p>
          <button type="submit">Run simulated email</button>
        </p>
      </form>
    </main>
  );
}
