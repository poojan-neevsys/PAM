import type { EmailTemplate } from './contactStore';

export interface EmailContact {
  name: string;
  email: string;
  role: string;
}

export interface SendEmailProps {
  sender: { name: string; email: string };
  // Query used to reopen the form for the same record, e.g. "grant=3" or "recipient=Acme".
  recordQuery: { key: 'grant' | 'recipient'; value: string };
  recordLabel: string;
  recipientContacts: EmailContact[];
  grantorContacts: EmailContact[];
  templates: EmailTemplate[];
  // 'custom' or a template id.
  template: string;
  to: string;
  cc: string;
  subject: string;
  body: string;
  bcc: string;
  testMode: boolean;
  // Message shown after a failed send / validation (announced to assistive tech).
  error?: string;
  // True when body already ends with the signature (re-rendered after a post).
  signed?: boolean;
  // Sanitized HTML of the edited body (re-rendered after a post); body is then ignored by the editor.
  bodyHtml?: string;
}

export const CUSTOM_TEMPLATE_MESSAGE =
  'You have selected the Custom Email template. Review and fill in the message body before sending.';

export const ADDRESS_HINT = 'Separate each email address with a semi-colon (;)';

// Plain-text email check used for the Send button state (server must re-check on send).
export function parseAddresses(value: string): string[] {
  return value.split(';').map((a) => a.trim()).filter((a) => a !== '');
}

export function isValidAddress(a: string): boolean {
  return a.length <= 254 && /^[^\s@;]+@[^\s@;]+\.[^\s@;]+$/.test(a);
}

// ST-009 AC6: placeholders are replaced with values of the record and the sender.
// Assumption: {{GrantNumber}}, {{Recipient}}, {{SenderName}} and {{SenderEmail}} are the supported placeholders.
export function fillPlaceholders(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => (k in values ? values[k] : m));
}

// ST-009 AC6: rich-text body is kept as HTML but reduced to a small formatting whitelist without attributes.
const ALLOWED_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'br', 'p', 'div', 'span', 'ul', 'ol', 'li']);
export function sanitizeHtml(input: string): string {
  let out = '';
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>|([^<]+)|</g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) {
    if (m[2] !== undefined) {
      const tag = m[2].toLowerCase();
      if (ALLOWED_TAGS.has(tag)) out += tag === 'br' ? '<br>' : `<${m[1]}${tag}>`;
    } else if (m[3] !== undefined) {
      out += m[3].replace(/&(?!(?:amp|lt|gt|quot|#39|nbsp);)/g, '&amp;').replace(/>/g, '&gt;');
    } else {
      out += '&lt;';
    }
  }
  return out;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<br>|<\/(?:p|div|li)>/g, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ST-009 AC1/AC2/AC4: checklists add or remove addresses in To / CC; the Send button needs a valid To, subject and body.
// DOM text nodes / values only (no innerHTML).
export const SEND_EMAIL_SCRIPT = `(function(){
function list(v){return v.split(';').map(function(s){return s.trim();}).filter(Boolean);}
function sync(){var to=document.getElementById('email-to'),sub=document.getElementById('email-subject'),ed=document.getElementById('email-body-editor'),h=document.getElementById('email-body'),b=document.getElementById('email-send');
if(ed&&h)h.value=ed.innerHTML;
var tl=list(to.value);var ok=tl.length>0&&tl.every(function(a){return a.length<=254&&/^[^\\s@;]+@[^\\s@;]+\\.[^\\s@;]+$/.test(a);})&&sub.value.trim()!==''&&ed&&ed.innerText.trim()!=='';
b.disabled=!ok;}
document.querySelectorAll('input[data-target]').forEach(function(c){c.addEventListener('change',function(){
var f=document.getElementById(c.getAttribute('data-target')),e=c.value,l=list(f.value).filter(function(a){return a.toLowerCase()!==e.toLowerCase();});
if(c.checked)l.push(e);f.value=l.join('; ');sync();});});
['email-to','email-subject'].forEach(function(id){document.getElementById(id).addEventListener('input',sync);});
var ed=document.getElementById('email-body-editor');if(ed)ed.addEventListener('input',sync);
document.getElementById('email-form').addEventListener('submit',sync);
sync();})();`;

function Checklist({ legend, name, target, contacts, checked, emptyLink }: {
  emptyLink?: { href: string; text: string };
  legend: string;
  name: string;
  target: string;
  contacts: EmailContact[];
  checked: string[];
}) {
  const on = new Set(checked.map((a) => a.toLowerCase()));
  return (
    <fieldset>
      <legend>{legend}</legend>
      {contacts.length === 0 && (
        <p>
          No contacts with an email address.
          {emptyLink && <> <a href={emptyLink.href}>{emptyLink.text}</a></>}
        </p>
      )}
      {contacts.map((c, i) => (
        <div key={`${c.email}-${i}`}>
          <input
            type="checkbox"
            id={`${name}-${i}`}
            data-target={target}
            value={c.email}
            defaultChecked={on.has(c.email.toLowerCase())}
          />{' '}
          <label htmlFor={`${name}-${i}`}>
            {c.name} ({c.role}) - {c.email}
          </label>
        </div>
      ))}
    </fieldset>
  );
}

// ST-009: Send Email form for a grant or recipient. Sending itself is not available yet (see server).
export function SendEmail(p: SendEmailProps) {
  const toList = parseAddresses(p.to);
  const initiallyValid =
    toList.length > 0 && toList.every(isValidAddress) && p.subject.trim() !== '' && p.body.trim() !== '';
  const bodyLines = p.body.split(/\r?\n/);
  return (
    <main>
      <h1>Send Email - {p.recordLabel}</h1>
      <form method="get" action="/send-email" aria-label="Template">
        <input type="hidden" name={p.recordQuery.key} value={p.recordQuery.value} />
        <p>
          <label htmlFor="email-template">Template</label>
          <select id="email-template" name="template" defaultValue={p.template}>
            {p.templates.map((t) => (
              <option key={t.id} value={String(t.id)}>{t.name}</option>
            ))}
            <option value="custom">Custom Email</option>
          </select>
        </p>
        <button type="submit" className="btn-secondary">Apply template</button>
      </form>
      {p.template === 'custom' && <p role="status">{CUSTOM_TEMPLATE_MESSAGE}</p>}
      <form method="post" action="/send-email" id="email-form" aria-label="Send Email">
        {p.error && <p role="alert">{p.error}</p>}
        <input type="hidden" name={p.recordQuery.key} value={p.recordQuery.value} />
        <input type="hidden" name="template" value={p.template} />
        {p.testMode && (
          <p role="status">
            Test mode: this email will be sent to the system administrators only.
          </p>
        )}
        <p>
          <span id="email-from-label"><strong>From</strong></span>
          <span aria-labelledby="email-from-label">{p.sender.name} &lt;{p.sender.email}&gt;</span>
        </p>
        <p>
          <label htmlFor="email-to">To</label>
          <input id="email-to" name="to" type="text" maxLength={2000} defaultValue={p.to} aria-describedby="email-to-hint" />
          <span id="email-to-hint">{ADDRESS_HINT}</span>
        </p>
        <Checklist
          legend="Select Recipient Contacts (On Grant)"
          name="rc"
          target="email-to"
          contacts={p.recipientContacts}
          emptyLink={{ href: '/recipient-contacts/new', text: 'Add a recipient contact' }}
          checked={toList}
        />
        <p>
          <label htmlFor="email-cc">CC</label>
          <input id="email-cc" name="cc" type="text" maxLength={2000} defaultValue={p.cc} aria-describedby="email-cc-hint" />
          <span id="email-cc-hint">{ADDRESS_HINT}</span>
        </p>
        <Checklist
          legend="Select Grantor Contacts (On Grant)"
          name="gc"
          target="email-cc"
          contacts={p.grantorContacts}
          checked={parseAddresses(p.cc)}
        />
        <p>
          <span id="email-bcc-label"><strong>BCC</strong></span>
          <span aria-labelledby="email-bcc-label">{p.bcc}</span>
        </p>
        <p>
          <label htmlFor="email-subject">Subject</label>
          <input id="email-subject" name="subject" type="text" maxLength={500} defaultValue={p.subject} />
        </p>
        <p>
          <span id="email-body-label"><strong>Body</strong></span>
          <span
            id="email-body-editor"
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-labelledby="email-body-label"
            tabIndex={0}
            style={{ display: 'block', minHeight: 160, padding: 8, border: '1px solid var(--muted)', borderRadius: 8, background: '#fff' }}
            {...(p.bodyHtml !== undefined ? { dangerouslySetInnerHTML: { __html: p.bodyHtml } } : {})}
          >
            {p.bodyHtml === undefined && bodyLines.map((l, i) => (
              <span key={i} style={{ display: 'block', minHeight: '1.5em' }}>{l}</span>
            ))}
          </span>
          {/* Signature is shown outside the editor and appended by the server; it is not message content. */}
          <span id="email-signature" style={{ display: 'block', marginTop: 8 }}>
            <strong>{p.sender.name}</strong>
            <br />
            <strong>{p.sender.email}</strong>
          </span>
          <input type="hidden" id="email-body" name="body" defaultValue={p.body} />
        </p>
        <button type="submit" id="email-send" disabled={!initiallyValid}>Send</button>
      </form>
    </main>
  );
}
