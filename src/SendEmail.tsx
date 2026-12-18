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
  // AB#PAM-11, criterion 5: the PAM_MPA_TEST_RECIPIENTS addresses every email goes to in test mode.
  testRecipients?: string[];
  // Message shown after a failed send / validation (announced to assistive tech).
  error?: string;
  // ST-036: per-field messages for To, Subject and Body.
  fieldErrors?: { to?: string; cc?: string; subject?: string; body?: string };
  // AB#PAM-11, criterion 7: where Cancel returns to (the grant or recipient the email was opened from).
  cancelHref?: string;
  // True when body already ends with the signature (re-rendered after a post).
  signed?: boolean;
  // Sanitized HTML of the edited body (re-rendered after a post); body is then ignored by the editor.
  bodyHtml?: string;
}

export const CUSTOM_TEMPLATE_MESSAGE =
  'You have selected the Custom Email template. Review and fill in the message body before sending.';

// ST-039 AC1 (POP-09)
export const NO_RECIPIENT_CONTACTS_MESSAGE =
  'There are no recipient contacts on this grant. Add a recipient contact before sending an email.';

export const ADDRESS_HINT = 'Separate each email address with a semi-colon (;)';
// ST-036 (VAL-13, VAL-14)
export const TO_INVALID_MESSAGE = 'Email must be a valid email address';
export const REQUIRED_MESSAGE = 'A value is required';

// ST-035 / TPL-06: every template, Custom Email included, ends with this closing before the signature.
export const CUSTOM_CLOSING = 'If you have any questions, please contact your Grants Management Team. Thank you,';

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

// AB#PAM-11, criterion 2: placeholder tokens (###Name### or {{Name}}) that were not replaced; such text must not be sent.
// AB#PAM-11, criterion 2 and 8: the story's single-brace tokens ({FAIN}) count as placeholders too.
export function hasPlaceholderText(text: string): boolean {
  return /###\w+###|\{\{\s*\w+\s*\}\}|\{\s*\w+\s*\}/.test(text);
}

// ST-026 / BR-EML-01: values for the ###Placeholder### tokens of an email template.
export interface TemplateContext {
  fain?: string;
  // Name of the chosen template; the No Drawdown fallback (AC3) applies only to that template.
  templateName?: string;
  recipientName?: string;
  ueiNumber?: string;
  numOfDays?: string;
  expirationDate?: string;
  // Document number the alert is on.
  documentNumber?: string;
  // Budget start/end dates (yyyy-mm-dd) of that document number.
  budgetStarts?: string[];
  budgetEnds?: string[];
  // Overdue SF-425 reports of the grant.
  ffrItems?: { awardNumber: string; reportingPeriod: string; reportingFrequency: string; dueDate: string }[];
}

// ST-026 AC1: "<minimum budget start> to <maximum budget end>"; empty when there are no dates.
export function obligationPeriod(c: TemplateContext): string {
  const starts = (c.budgetStarts ?? []).filter((d) => d !== '').sort();
  const ends = (c.budgetEnds ?? []).filter((d) => d !== '').sort();
  if (starts.length === 0 || ends.length === 0) return '';
  return `${starts[0]} to ${ends[ends.length - 1]}`;
}

function escapeText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// AB#PAM-11, criterion 8: the overdue SF-425 reports as an HTML table (values escaped).
function ffrTableHtml(items: NonNullable<TemplateContext['ffrItems']>): string {
  const rows = items
    .map((i) => `<tr><td>${escapeText(i.awardNumber)}</td><td>${escapeText(i.reportingPeriod)}</td><td>${escapeText(i.reportingFrequency)}</td><td>${escapeText(i.dueDate)}</td></tr>`)
    .join('');
  return `<table><thead><tr><th>Award Number</th><th>Reporting Period</th><th>Reporting Frequency</th><th>Report Due Date</th></tr></thead><tbody>${rows}</tbody></table>`;
}

// AB#PAM-11, criterion 2 and 8: a template body as the HTML shown in the Message editor. Placeholders are filled, text is
// escaped and each non-empty line becomes a paragraph; the ###FFRItems### token becomes the overdue-report table.
export function templateBodyToHtml(text: string, c: TemplateContext): string {
  const table = (c.ffrItems ?? []).length === 0 ? '' : ffrTableHtml(c.ffrItems ?? []);
  return text
    .split('###FFRItems###')
    .map((part) => convertEmailTemplateToEmailText(part, c)
      .split(/\r?\n/)
      .filter((l) => l.trim() !== '')
      .map((l) => `<p>${escapeText(l)}</p>`)
      .join(''))
    .join(table);
}

// ST-026 AC1-AC3 (BR-EML-01): replaces the ###...### placeholders; values are plain text.
export function convertEmailTemplateToEmailText(text: string, c: TemplateContext): string {
  const items = c.ffrItems ?? [];
  const values: Record<string, string> = {
    FAIN: c.fain ?? '',
    RecipientName: c.recipientName ?? '',
    UEINumber: c.ueiNumber ?? '',
    NumOfDays: c.numOfDays ?? '',
    ExpirationDate: c.expirationDate ?? '',
    DocumentNumber: c.documentNumber ?? '',
    // AC3 (known defect): when the period would be empty, fall back to the current document number.
    ObligationPeriod: obligationPeriod(c) || (/no\s*drawdown/i.test(c.templateName ?? '') ? (c.documentNumber ?? '') : ''),
    // AC2: bulleted list "FAIN \" and a table of the overdue SF-425 reports.
    DueDate: items.length === 0 ? `• FAIN \\ ${c.fain ?? ''}` : items
      .map((i) => `• FAIN \\ ${c.fain ?? ''} - ${i.awardNumber} - ${i.reportingPeriod} - Due ${i.dueDate}`)
      .join('\n'),
    FFRItems: items.length === 0 ? '' : [
      'Award Number | Reporting Period | Reporting Frequency | Report Due Date',
      ...items.map((i) => `${i.awardNumber} | ${i.reportingPeriod} | ${i.reportingFrequency} | ${i.dueDate}`),
    ].join('\n'),
  };
  // AB#PAM-11, criterion 2 and 8: fills both ###Name### and the story's {Name} tokens; unknown tokens are left as they are.
  return text.replace(/###(\w+)###|\{\s*(\w+)\s*\}/g, (m, a: string | undefined, b: string | undefined) => {
    const k = a ?? b ?? '';
    return Object.prototype.hasOwnProperty.call(values, k) ? values[k] : m;
  });
}

// ST-009 AC6: rich-text body is kept as HTML but reduced to a small formatting whitelist without attributes.
// AB#PAM-11, criterion 7 (FR-EML-06): the rich-text Message keeps bold, italic, underline, strike, links, lists and tables.
// Only http, https and mailto links keep their href; no other attributes are kept.
const ALLOWED_TAGS = new Set([
  'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'br', 'p', 'div', 'span', 'ul', 'ol', 'li', 'a', 'table', 'thead', 'tbody', 'tr', 'th', 'td',
]);
export function sanitizeHtml(input: string): string {
  let out = '';
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>|([^<]+)|</g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) {
    if (m[2] !== undefined) {
      const tag = m[2].toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) continue;
      if (tag === 'br') {
        out += '<br>';
      } else if (m[1] === '/') {
        out += `</${tag}>`;
      } else if (tag === 'a') {
        const href = /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(m[3] ?? '');
        const url = href ? (href[1] ?? href[2] ?? href[3] ?? '').trim() : '';
        out += /^(https?:\/\/|mailto:)[^\s<>"]*$/i.test(url)
          ? `<a href="${url.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}" rel="noopener noreferrer">`
          : '<a>';
      } else {
        out += `<${tag}>`;
      }
    } else if (m[4] !== undefined) {
      out += m[4].replace(/&(?!(?:amp|lt|gt|quot|#39|nbsp);)/g, '&amp;').replace(/>/g, '&gt;');
    } else {
      out += '&lt;';
    }
  }
  return out;
}

export function htmlToText(html: string): string {
  return html
    .replace(/<br>|<\/(?:p|div|li|tr)>/g, '\n')
    .replace(/<\/(?:td|th)>/g, ' | ')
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
// AB#PAM-11, criterion 7 (FR-EML-03): the To and CC chips and the contact checkboxes follow the typed addresses.
function chips(fieldId,listId){var f=document.getElementById(fieldId),ul=document.getElementById(listId);if(!f||!ul)return;
var boxes=document.querySelectorAll('input[data-target]');var names={};boxes.forEach(function(c){names[c.value.toLowerCase()]=c.getAttribute('data-name')||'';});
var on=list(f.value);var lower=on.map(function(a){return a.toLowerCase();});
boxes.forEach(function(c){if(c.getAttribute('data-target')===fieldId)c.checked=lower.indexOf(c.value.toLowerCase())>=0;});
while(ul.firstChild)ul.removeChild(ul.firstChild);
on.forEach(function(a){var li=document.createElement('li');var n=names[a.toLowerCase()];li.style.cssText='border:1px solid var(--muted);border-radius:16px;padding:2px 10px;background:#f4f4f4';li.textContent=n?n+' | '+a:a;ul.appendChild(li);});}
function valid(a){return a.length<=254&&/^[^\\s@;]+@[^\\s@;]+\\.[^\\s@;]+$/.test(a);}
function sync(){var to=document.getElementById('email-to'),cc=document.getElementById('email-cc'),sub=document.getElementById('email-subject'),ed=document.getElementById('email-body-editor'),h=document.getElementById('email-body'),b=document.getElementById('email-send');
if(ed&&h)h.value=ed.innerHTML;
var hint=document.getElementById('email-body-hint');if(hint&&ed)hint.style.display=ed.innerText.trim()===''?'':'none';
chips('email-to','email-to-chips');chips('email-cc','email-cc-chips');
var tl=list(to.value);var ok=tl.length>0&&tl.every(valid)&&!!cc&&list(cc.value).length>0&&sub.value.trim()!==''&&ed&&ed.innerText.trim()!=='';
b.disabled=!ok;}
function show(id,msg,el){var e=document.getElementById(id);if(e)e.textContent=msg;if(el){if(msg)el.setAttribute('aria-invalid','true');else el.removeAttribute('aria-invalid');}}
function checkTo(){var to=document.getElementById('email-to'),tl=list(to.value);show('email-to-error',tl.length>0&&tl.every(function(a){return a.length<=254&&/^[^\\s@;]+@[^\\s@;]+\\.[^\\s@;]+$/.test(a);})?'':'${TO_INVALID_MESSAGE}',to);}
function checkSub(){var s=document.getElementById('email-subject');show('email-subject-error',s.value.trim()===''?'${REQUIRED_MESSAGE}':'',s);}
function checkBody(){var ed=document.getElementById('email-body-editor');if(ed)show('email-body-error',ed.innerText.trim()===''?'${REQUIRED_MESSAGE}':'',ed);}
document.getElementById('email-to').addEventListener('blur',checkTo);
document.getElementById('email-subject').addEventListener('blur',checkSub);
(function(){var ed=document.getElementById('email-body-editor');if(ed)ed.addEventListener('blur',checkBody);})();
document.querySelectorAll('input[data-target]').forEach(function(c){c.addEventListener('change',function(){
var f=document.getElementById(c.getAttribute('data-target')),e=c.value,l=list(f.value).filter(function(a){return a.toLowerCase()!==e.toLowerCase();});
if(c.checked)l.push(e);f.value=l.join('; ');sync();});});
['email-to','email-cc','email-subject'].forEach(function(id){var e=document.getElementById(id);if(e)e.addEventListener('input',sync);});
var ed=document.getElementById('email-body-editor');if(ed)ed.addEventListener('input',sync);
document.getElementById('email-form').addEventListener('submit',sync);
var nc=document.getElementById('no-contacts-close');if(nc)nc.addEventListener('click',function(){var d=document.getElementById('no-contacts-dialog');if(d)d.style.display='none';var t=document.getElementById('email-to');if(t)t.focus();});
var cd=document.getElementById('custom-template-dialog'),cc=document.getElementById('custom-template-close'),ts=document.getElementById('email-template');
function bg(on){['template-form','email-form'].forEach(function(id){var f=document.getElementById(id);if(f){if(on)f.setAttribute('inert','');else f.removeAttribute('inert');}});}
function openC(){if(!cd)return;cd.style.display='flex';bg(true);if(cc)cc.focus();}
function closeC(){if(!cd)return;cd.style.display='none';bg(false);var t=document.getElementById('email-to');if(t)t.focus();}
if(cc)cc.addEventListener('click',closeC);
if(cd)cd.addEventListener('keydown',function(e){if(e.key==='Escape')closeC();else if(e.key==='Tab'){e.preventDefault();if(cc)cc.focus();}});
if(ts)ts.addEventListener('change',function(){if(ts.value==='custom')openC();});
if(cd&&cd.style.display!=='none')bg(true);
// AB#PAM-11, criterion 7: Message formatting toolbar (execCommand on the editor; the server sanitizes the result).
document.querySelectorAll('[data-cmd]').forEach(function(b){b.addEventListener('click',function(){
var e2=document.getElementById('email-body-editor');if(!e2)return;e2.focus();var cmd=b.getAttribute('data-cmd');
if(cmd==='createLink'){var u=window.prompt('Link address (https:// or mailto:)','https://');if(!u||!/^(https?:[/][/]|mailto:)/i.test(u.trim()))return;document.execCommand('createLink',false,u.trim());}
else if(cmd==='insertTable'){document.execCommand('insertHTML',false,'<table><tbody><tr><th>&nbsp;</th><th>&nbsp;</th></tr><tr><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table>');}
else{document.execCommand(cmd,false,null);}
sync();});});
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
  // AB#PAM-11, criterion 3 (FR-EML-03): the "Select ... Contacts (On Grant)" link opens the contact picker.
  return (
    <details>
      <summary>{legend}</summary>
      <fieldset>
        <legend className="visually-hidden">{legend}</legend>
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
              data-name={c.name}
              value={c.email}
              defaultChecked={on.has(c.email.toLowerCase())}
            />{' '}
            <label htmlFor={`${name}-${i}`}>
              {c.name} ({c.role}) - {c.email}
            </label>
          </div>
        ))}
      </fieldset>
    </details>
  );
}

// AB#PAM-11, criterion 7 (FR-EML-03): To and CC addresses shown as chips "Name | email".
// The client script (SEND_EMAIL_SCRIPT) rebuilds these chips from the field as the user types or ticks a contact.
function Chips({ id, label, addresses, contacts }: { id: string; label: string; addresses: string[]; contacts: EmailContact[] }) {
  const names = new Map(contacts.map((c) => [c.email.toLowerCase(), c.name]));
  return (
    <ul id={id} aria-label={label} style={{ listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 6, padding: 0, margin: '4px 0' }}>
      {addresses.map((a, i) => {
        const name = names.get(a.toLowerCase());
        return (
          <li key={`${a}-${i}`} style={{ border: '1px solid var(--muted)', borderRadius: 16, padding: '2px 10px', background: '#f4f4f4' }}>
            {name ? `${name} | ${a}` : a}
          </li>
        );
      })}
    </ul>
  );
}

// ST-009: Send Email form for a grant or recipient. Sending itself is not available yet (see server).
export function SendEmail(p: SendEmailProps) {
  const fe = p.fieldErrors ?? {};
  const toList = parseAddresses(p.to);
  const initiallyValid =
    toList.length > 0 && toList.every(isValidAddress) && p.subject.trim() !== '' && p.body.trim() !== '';
  const bodyLines = p.body.split(/\r?\n/);
  // AB#PAM-11, criterion 5: test mode names the addresses every email is routed to.
  const testRecipients = p.testRecipients ?? [];
  const testList = testRecipients.length > 0 ? testRecipients.join('; ') : 'the test recipients';
  return (
    <main>
      {/* AB#PAM-11, criterion 7: the dialog title is "Send Email"; the record is named for assistive tech only. */}
      <h1>Send Email</h1>
      <span className="visually-hidden">{p.recordLabel}</span>
      {p.recipientContacts.length === 0 && (
        // ST-039 AC1 (POP-09): pop-up when Send Email has no recipient contacts.
        <div id="no-contacts-dialog"
          style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div role="alertdialog" aria-modal="true" aria-labelledby="no-contacts-message" aria-describedby="no-contacts-message"
            style={{ border: '1px solid var(--muted)', borderRadius: 8, padding: 16, background: '#fff', maxWidth: 480 }}>
            <p id="no-contacts-message">{NO_RECIPIENT_CONTACTS_MESSAGE}</p>
            {/* AB#ST-012, AC3: the message links to Add Recipient Contact for this grant or recipient. */}
            <p style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <button type="button" id="no-contacts-close" className="btn-secondary" autoFocus>Close</button>
              <a id="no-contacts-add" href={`/recipient-contacts/new?${p.recordQuery.key}=${encodeURIComponent(p.recordQuery.value)}`}>Add Recipient Contact</a>
            </p>
          </div>
        </div>
      )}
      <form method="get" action="/send-email" id="template-form" aria-label="Template">
        <input type="hidden" name={p.recordQuery.key} value={p.recordQuery.value} />
      </form>
      {/* ST-040 AC1 (POP-10): pop-up when the Custom Email template is chosen (on select change, or shown on load when already custom). */}
      <div id="custom-template-dialog"
        style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: p.template === 'custom' ? 'flex' : 'none', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
        <div role="alertdialog" aria-modal="true" aria-labelledby="custom-template-message" aria-describedby="custom-template-message"
          style={{ border: '1px solid var(--muted)', borderRadius: 8, padding: 16, background: '#fff', maxWidth: 480 }}>
          <p id="custom-template-message">{CUSTOM_TEMPLATE_MESSAGE}</p>
          <button type="button" id="custom-template-close" autoFocus={p.template === 'custom'}>OK</button>
        </div>
      </div>
      {/* AB#PAM-11, criterion 7: two columns; left has template, From, To, CC and Subject, right has the Message. */}
      <form method="post" action="/send-email" id="email-form" aria-label="Send Email"
        style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
        {p.error && <p role="alert" style={{ gridColumn: '1 / -1' }}>{p.error}</p>}
        <input type="hidden" name={p.recordQuery.key} value={p.recordQuery.value} />
        <input type="hidden" name="template" value={p.template} />
        {p.testMode && (
          <p role="status" style={{ gridColumn: '1 / -1' }}>
            Test mode: every email is sent only to {testList}, not to the recipients shown below.
          </p>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {/* AB#PAM-11, criterion 4: Custom Blank is the default; the select and Apply button belong to the template form. */}
        <p>
          <label htmlFor="email-template">Select Template</label>{' '}
          <select id="email-template" name="template" form="template-form" defaultValue={p.template}>
            {p.templates.map((t) => (
              <option key={t.id} value={String(t.id)}>{t.name}</option>
            ))}
            <option value="custom">Custom Blank</option>
          </select>{' '}
          <button type="submit" form="template-form" className="btn-secondary">Apply template</button>
        </p>
        <p>
          <span id="email-from-label"><strong>From</strong></span>
          <span aria-labelledby="email-from-label">{p.sender.name} &lt;{p.sender.email}&gt;</span>
        </p>
        <p>
          <label htmlFor="email-to">To</label>
          <input id="email-to" name="to" type="text" maxLength={2000} defaultValue={p.to} aria-describedby="email-to-hint email-to-error" aria-invalid={fe.to ? true : undefined} />
          <span id="email-to-hint">{ADDRESS_HINT}</span>
          <span id="email-to-error" role="alert" style={{ display: 'block', color: '#b00020' }}>{fe.to}</span>
        </p>
        <Chips id="email-to-chips" label="To recipients" addresses={toList} contacts={[...p.recipientContacts, ...p.grantorContacts]} />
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
          <input id="email-cc" name="cc" type="text" maxLength={2000} defaultValue={p.cc} aria-describedby="email-cc-hint email-cc-error" aria-invalid={fe.cc ? true : undefined} />
          <span id="email-cc-hint">{ADDRESS_HINT}</span>
          <span id="email-cc-error" role="alert" style={{ display: 'block', color: '#b00020' }}>{fe.cc}</span>
        </p>
        <Chips id="email-cc-chips" label="CC recipients" addresses={parseAddresses(p.cc)} contacts={[...p.grantorContacts, ...p.recipientContacts]} />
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
          <input id="email-subject" name="subject" type="text" maxLength={500} defaultValue={p.subject} aria-describedby="email-subject-error" aria-invalid={fe.subject ? true : undefined} />
          <span id="email-subject-error" role="alert" style={{ display: 'block', color: '#b00020' }}>{fe.subject}</span>
        </p>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        <p>
          <span id="email-body-label"><strong>Message</strong></span>
        </p>
        {/* AB#PAM-11, criterion 7 (FR-EML-06): rich-text Message with bold, italic, underline, strike, link, lists and table. */}
        <div role="toolbar" aria-label="Message formatting" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 4 }}>
          <button type="button" data-cmd="bold" aria-label="Bold"><strong>B</strong></button>
          <button type="button" data-cmd="italic" aria-label="Italic"><em>I</em></button>
          <button type="button" data-cmd="underline" aria-label="Underline"><u>U</u></button>
          <button type="button" data-cmd="strikeThrough" aria-label="Strikethrough"><s>S</s></button>
          <button type="button" data-cmd="createLink" aria-label="Link">Link</button>
          <button type="button" data-cmd="insertOrderedList" aria-label="Numbered list">1. List</button>
          <button type="button" data-cmd="insertUnorderedList" aria-label="Bulleted list">• List</button>
          <button type="button" data-cmd="insertTable" aria-label="Table">Table</button>
        </div>
        <div>
          <span
            id="email-body-editor"
            contentEditable
            suppressContentEditableWarning
            role="textbox"
            aria-multiline="true"
            aria-labelledby="email-body-label"
            aria-describedby="email-body-error"
            aria-invalid={fe.body ? true : undefined}
            tabIndex={0}
            style={{ display: 'block', minHeight: 160, padding: 8, border: '1px solid var(--muted)', borderRadius: 8, background: '#fff' }}
            {...(p.bodyHtml !== undefined ? { dangerouslySetInnerHTML: { __html: p.bodyHtml } } : {})}
          >
            {p.bodyHtml === undefined && bodyLines.map((l, i) => (
              <span key={i} style={{ display: 'block', minHeight: '1.5em' }}>{l}</span>
            ))}
          </span>
          {/* AB#PAM-11, criterion 4: Custom Blank starts empty and asks for a template or typed message. */}
          <span id="email-body-hint" style={{ display: p.body === '' && p.bodyHtml === undefined ? 'block' : 'none', color: 'var(--muted)' }}>
            Select a template to create and edit your message.
          </span>
          <span id="email-body-error" role="alert" style={{ display: 'block', color: '#b00020' }}>{fe.body}</span>
          {/* Signature is shown outside the editor and appended by the server; it is not message content. */}
          {!p.body.includes(CUSTOM_CLOSING) && (
            <span id="email-closing" style={{ display: 'block', marginTop: 8 }}>{CUSTOM_CLOSING}</span>
          )}
          {!p.body.trimEnd().endsWith(`${p.sender.name}\n${p.sender.email}`) && (
            <span id="email-signature" style={{ display: 'block', marginTop: 8 }}>
              <strong>{p.sender.name}</strong>
              <br />
              <strong>{p.sender.email}</strong>
            </span>
          )}
          <input type="hidden" id="email-body" name="body" defaultValue={p.body} />
        </div>
        </div>
        <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
          <a id="email-cancel" href={p.cancelHref ?? '/grants'} role="button" className="btn-secondary">Cancel</a>
          <button type="submit" id="email-send" disabled={!initiallyValid}>Send</button>
        </div>
      </form>
    </main>
  );
}
