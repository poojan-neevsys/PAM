import type { EmailTemplate } from './contactStore';
import { ModalFrame } from './ModalFrame';
import { grantDetailHref, recipientDetailHref } from './RecordLinks';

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
  // AB#PAM-14, G-EML-26 (AC5): pam.feature.contactEdit. The Add Recipient Contact links show only when it is on.
  contactEditEnabled?: boolean;
  // Message shown after a failed send / validation (announced to assistive tech).
  error?: string;
  // ST-036: per-field messages for To, Subject and Body. AB#PAM-12, criterion 2: CC is required too.
  fieldErrors?: { to?: string; cc?: string; subject?: string; body?: string };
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
// AB#PAM-12, criterion 2: an unknown placeholder is removed (empty), so no {placeholder} text reaches the sent email.
export function fillPlaceholders(text: string, values: Record<string, string>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (_m, k: string) => (Object.prototype.hasOwnProperty.call(values, k) ? values[k] : ''));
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
  // AB#PAM-12, criterion 2: unknown ###tokens### resolve to empty text, so no template token is left in Subject or Message.
  return text.replace(/###(\w+)###/g, (_m, k: string) => (Object.prototype.hasOwnProperty.call(values, k) ? values[k] : ''));
}

// ST-009 AC6: rich-text body is kept as HTML but reduced to a formatting whitelist. Attributes are dropped except the
// href of a link, which must be http(s) or mailto.
// AB#PAM-12, criterion 1 (rich text): bold, italic, underline, strike, links, lists and tables.
const ALLOWED_TAGS = new Set([
  'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'br', 'p', 'div', 'span', 'ul', 'ol', 'li', 'a',
  'table', 'tbody', 'thead', 'tr', 'td', 'th',
]);
const SAFE_HREF = /^(https?:\/\/|mailto:)[^\s"<>]*$/i;
export function sanitizeHtml(input: string): string {
  let out = '';
  const re = /<(\/?)([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>|([^<]+)|</g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input)) !== null) {
    if (m[2] !== undefined) {
      const tag = m[2].toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) continue;
      if (tag === 'br') {
        out += '<br>';
      } else if (tag === 'a') {
        if (m[1] === '/') {
          out += '</a>';
        } else {
          const href = /\bhref\s*=\s*"([^"]*)"/i.exec(m[0]);
          const h = href ? href[1].trim() : '';
          out += SAFE_HREF.test(h) ? `<a href="${h.replace(/&/g, '&amp;')}">` : '<a>';
        }
      } else {
        out += `<${m[1]}${tag}>`;
      }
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
    .replace(/<br>|<\/(?:p|div|li|tr)>/g, '\n')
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

// AB#PAM-12, criterion 1: recipient chips ("Name | email") share one look; the script rebuilds them with the same CSS.
// AB#PAM-14, G-EML-09 (AC3): one chip per line, light grey with a thin grey border and a small radius; the To and CC boxes are grey.
const CHIP_STYLE = {
  display: 'block',
  margin: '2px 0',
  padding: '2px 8px',
  border: '1px solid #8a8a8a',
  borderRadius: 4,
  background: '#f5f5f5',
} as const;
const CHIP_CSS = 'display:block;margin:2px 0;padding:2px 8px;border:1px solid #8a8a8a;border-radius:4px;background:#f5f5f5';
const CHIP_BOX_STYLE = {
  listStyle: 'none',
  margin: '4px 0',
  padding: 4,
  minHeight: 32,
  boxSizing: 'border-box',
  border: '1px solid #bdbdbd',
  borderRadius: 4,
  background: '#e6e6e6',
} as const;

// AB#PAM-12, criterion 1 (rich text): toolbar buttons. The command name is passed to document.execCommand, except the
// two special commands (createLink asks for a URL, insertTable inserts a 2x2 table).
const RICH_TEXT_TOOLS: { cmd: string; label: string; text: string }[] = [
  { cmd: 'bold', label: 'Bold', text: 'B' },
  { cmd: 'italic', label: 'Italic', text: 'I' },
  { cmd: 'underline', label: 'Underline', text: 'U' },
  { cmd: 'strikeThrough', label: 'Strikethrough', text: 'S' },
  { cmd: 'createLink', label: 'Insert link', text: 'Link' },
  { cmd: 'insertOrderedList', label: 'Numbered list', text: '1.' },
  { cmd: 'insertUnorderedList', label: 'Bulleted list', text: '•' },
  { cmd: 'insertTable', label: 'Insert table', text: 'Table' },
];

// ST-009 AC1/AC2/AC4: checklists add or remove addresses in To / CC; the Send button needs a valid To, CC, subject and body.
// AB#PAM-12, criterion 1-2: To and CC are shown as chips that follow the address field; CC is required.
// DOM text nodes / values only (no innerHTML). Every element is looked up and skipped when absent.
export const SEND_EMAIL_SCRIPT = `(function(){
function el(id){return document.getElementById(id);}
function val(id){var e=el(id);return e?e.value:'';}
function list(v){return v.split(';').map(function(s){return s.trim();}).filter(Boolean);}
function valid(a){return a.length<=254&&/^[^\\s@;]+@[^\\s@;]+\\.[^\\s@;]+$/.test(a);}
function validList(v){var l=list(v);return l.length>0&&l.every(valid);}
function nameOf(a){var n='';document.querySelectorAll('input[data-target]').forEach(function(c){if(!n&&c.value.toLowerCase()===a.toLowerCase())n=c.getAttribute('data-name')||'';});return n;}
function chips(id,v){var ul=el(id);if(!ul)return;while(ul.firstChild)ul.removeChild(ul.firstChild);list(v).forEach(function(a){var li=document.createElement('li');var n=nameOf(a);li.textContent=n?n+' | '+a:a;li.style.cssText='${CHIP_CSS}';ul.appendChild(li);});}
function edText(){var ed=el('email-body-editor');return ed?ed.innerText.trim():'';}
function sync(){var b=el('email-send'),ed=el('email-body-editor'),h=el('email-body');
if(ed&&h)h.value=ed.innerHTML;
chips('email-to-chips',val('email-to'));chips('email-cc-chips',val('email-cc'));
var ok=validList(val('email-to'))&&validList(val('email-cc'))&&val('email-subject').trim()!==''&&edText()!=='';
if(b)b.disabled=!ok;}
function show(id,msg,field){var e=el(id);if(e)e.textContent=msg;if(field){if(msg)field.setAttribute('aria-invalid','true');else field.removeAttribute('aria-invalid');}}
function checkTo(){var to=el('email-to');if(to)show('email-to-error',validList(to.value)?'':'${TO_INVALID_MESSAGE}',to);}
function checkCc(){var cc=el('email-cc');if(cc)show('email-cc-error',list(cc.value).length===0?'${REQUIRED_MESSAGE}':(validList(cc.value)?'':'${TO_INVALID_MESSAGE}'),cc);}
function checkSub(){var s=el('email-subject');if(s)show('email-subject-error',s.value.trim()===''?'${REQUIRED_MESSAGE}':'',s);}
function checkBody(){var ed=el('email-body-editor');if(ed)show('email-body-error',ed.innerText.trim()===''?'${REQUIRED_MESSAGE}':'',ed);}
function listen(id,ev,fn){var e=el(id);if(e)e.addEventListener(ev,fn);}
listen('email-to','blur',checkTo);
listen('email-cc','blur',checkCc);
listen('email-subject','blur',checkSub);
listen('email-body-editor','blur',checkBody);
document.querySelectorAll('input[data-target]').forEach(function(c){c.addEventListener('change',function(){
var f=el(c.getAttribute('data-target'));if(!f)return;var e=c.value,l=list(f.value).filter(function(a){return a.toLowerCase()!==e.toLowerCase();});
if(c.checked)l.push(e);f.value=l.join('; ');sync();});});
['email-to','email-cc','email-subject'].forEach(function(id){listen(id,'input',sync);});
listen('email-body-editor','input',sync);
listen('email-form','submit',sync);
document.querySelectorAll('[data-rt]').forEach(function(b){b.addEventListener('click',function(e){
e.preventDefault();var ed=el('email-body-editor');if(!ed)return;ed.focus();var c=b.getAttribute('data-rt');
if(c==='createLink'){var u=window.prompt('Link address (https:// or mailto:)','https://');if(u&&/^(https?:\\/\\/|mailto:)[^\\s"<>]*$/i.test(u))document.execCommand('createLink',false,u);}
else if(c==='insertTable'){document.execCommand('insertHTML',false,'<table><tbody><tr><td>&nbsp;</td><td>&nbsp;</td></tr></tbody></table>');}
else{document.execCommand(c,false,null);}
sync();});});
var nc=el('no-contacts-close');if(nc)nc.addEventListener('click',function(){var d=el('no-contacts-dialog');if(d)d.style.display='none';var t=el('email-to');if(t)t.focus();});
var cd=el('custom-template-dialog'),cbtn=el('custom-template-close'),ts=el('email-template');
function bg(enable){['template-form','email-form'].forEach(function(id){var f=el(id);if(f){if(enable)f.setAttribute('inert','');else f.removeAttribute('inert');}});}
function closeC(){if(!cd)return;cd.style.display='none';bg(false);var t=el('email-to');if(t)t.focus();}
if(cbtn)cbtn.addEventListener('click',closeC);
if(cd)cd.addEventListener('keydown',function(e){if(e.key==='Escape')closeC();else if(e.key==='Tab'){e.preventDefault();if(cbtn)cbtn.focus();}});
// AB#PAM-14, G-EML-05 (AC5): choosing a template applies it at once (the page reloads with its Subject and Message); the Custom Email pop-up is shown by the server on that reload.
if(ts)ts.addEventListener('change',function(){var f=el('template-form');if(f)f.submit();});
if(cd&&cd.style.display!=='none')bg(true);
sync();})();`;

// AB#PAM-12, criterion 1: a recipient shown as "Name | email" when it is a known contact, otherwise the address itself.
function chipLabel(address: string, contacts: EmailContact[]): string {
  const c = contacts.find((x) => x.email.trim().toLowerCase() === address.toLowerCase());
  return c ? `${c.name} | ${c.email.trim()}` : address;
}

function Chips({ id, label, addresses, contacts }: { id: string; label: string; addresses: string[]; contacts: EmailContact[] }) {
  return (
    <ul id={id} aria-label={label} style={CHIP_BOX_STYLE}>
      {addresses.map((a, i) => (
        <li key={`${a}-${i}`} style={CHIP_STYLE}>{chipLabel(a, contacts)}</li>
      ))}
    </ul>
  );
}

function Checklist({ legend, name, target, contacts, checked, emptyLink }: {
  emptyLink?: { href: string; text: string };
  legend: string;
  name: string;
  target: string;
  contacts: EmailContact[];
  checked: string[];
}) {
  const on = new Set(checked.map((a) => a.toLowerCase()));
  // AB#PAM-12, criterion 1: the "Select ... Contacts (On Grant)" link opens the contact checklist (keyboard accessible).
  return (
    <details>
      <summary style={{ cursor: 'pointer', color: '#1a5ea8', textDecoration: 'underline' }}>{legend}</summary>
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
    </details>
  );
}

// ST-009: Send Email form for a grant or recipient. Sending itself is not available yet (see server).
export function SendEmail(p: SendEmailProps) {
  const fe = p.fieldErrors ?? {};
  const toList = parseAddresses(p.to);
  const ccList = parseAddresses(p.cc);
  const initiallyValid =
    toList.length > 0 && toList.every(isValidAddress) && ccList.length > 0 && ccList.every(isValidAddress) &&
    p.subject.trim() !== '' && p.body.trim() !== '';
  const bodyLines = p.body.split(/\r?\n/);
  // AB#PAM-14, G-EML-22 (AC2): Cancel and × close the dialog and return to the record it was opened from (Grant Detail).
  const cancelHref = p.recordQuery.key === 'grant' ? grantDetailHref(Number(p.recordQuery.value)) : recipientDetailHref(p.recordQuery.value);
  // AB#PAM-14, G-EML-06 (AC6, AC7): nothing of the message is offered until a template is chosen ('' means none chosen).
  const picked = p.template !== '';
  return (
    <main>
      {/* AB#PAM-14, G-EML-01 / G-EML-02 (AC1): the shared modal, titled "Send Email", with × at the top right. */}
      <ModalFrame titleId="send-email-title" title="Send Email" closeHref={cancelHref}>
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
              {/* AB#PAM-14, G-EML-26 (AC5): the link shows only while pam.feature.contactEdit is on. */}
              {p.contactEditEnabled === true && (
                <a id="no-contacts-add" href={`/recipient-contacts/new?${p.recordQuery.key}=${encodeURIComponent(p.recordQuery.value)}`}>Add Recipient Contact</a>
              )}
            </p>
          </div>
        </div>
      )}
      <form method="get" action="/send-email" id="template-form" aria-label="Template">
        <input type="hidden" name={p.recordQuery.key} value={p.recordQuery.value} />
        <p>
          <label htmlFor="email-template">Select Template</label>{' '}
          <select id="email-template" name="template" defaultValue={p.template}>
            {/* AB#PAM-14, G-EML-03 (AC3): the placeholder is the default choice, shown in italics. */}
            <option value="" style={{ fontStyle: 'italic' }}>--- Select a Template ---</option>
            {/* AB#PAM-14, G-EML-04 (AC4): Custom Blank first, then this grant's alert templates. */}
            {/* AB#PAM-12, criterion 3: Custom Blank leaves Subject and Message empty (the form posts template=custom). */}
            <option value="custom">Custom Blank</option>
            {p.templates.map((t) => (
              <option key={t.id} value={String(t.id)}>{t.name}</option>
            ))}
          </select>
        </p>
        {/* AB#PAM-14, G-EML-05 (AC5): no Apply button; the change of the select submits this form. */}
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
      <form method="post" action="/send-email" id="email-form" aria-label="Send Email">
        {p.error && <p role="alert">{p.error}</p>}
        <input type="hidden" name={p.recordQuery.key} value={p.recordQuery.value} />
        <input type="hidden" name="template" value={p.template} />
        {p.testMode && (
          <p role="status">
            Test mode: this email will be sent to the test recipients only, not to the addresses below.
          </p>
        )}
        {/* AB#PAM-12, criterion 1: two columns. Left: Subject, From, To, CC. Right: Message. */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)', gap: 24, alignItems: 'start' }}>
          <div>
            {/* AB#PAM-14, G-EML-06 (AC6): Subject is hidden until a template is chosen. */}
            {/* AB#PAM-14, G-EML-07 (AC1): the Subject placeholder "Enter Subject Text" is italic grey. */}
            {picked && (
            <div>
              <style>{'#email-subject::placeholder{font-style:italic;color:#9B9C9B;opacity:1;}'}</style>
              <label htmlFor="email-subject"><strong>Subject *</strong></label>
              <input id="email-subject" name="subject" type="text" maxLength={500} placeholder="Enter Subject Text" defaultValue={p.subject} aria-describedby="email-subject-error" aria-invalid={fe.subject ? true : undefined} style={{ display: 'block', width: '100%' }} />
              <span id="email-subject-error" role="alert" style={{ display: 'block', color: '#b00020' }}>{fe.subject}</span>
            </div>
            )}
            {/* AB#PAM-14, G-EML-08 (AC2): From is a read-only grey box with the signed-in user's email. */}
            <div style={{ marginTop: 12 }}>
              <span id="email-from-label"><strong>From</strong></span>
              <p id="email-from" aria-labelledby="email-from-label" style={{ margin: '4px 0', padding: '6px 8px', border: '1px solid #bdbdbd', borderRadius: 4, background: '#e6e6e6', boxSizing: 'border-box' }}>{p.sender.email}</p>
            </div>
            <div style={{ marginTop: 12 }}>
              <label htmlFor="email-to"><strong>To *</strong></label>
              <Chips id="email-to-chips" label="To recipients" addresses={toList} contacts={p.recipientContacts} />
              <input id="email-to" name="to" type="text" maxLength={2000} defaultValue={p.to} aria-describedby="email-to-hint email-to-error" aria-invalid={fe.to ? true : undefined} style={{ display: 'block', width: '100%' }} />
              <span id="email-to-hint">{ADDRESS_HINT}</span>
              <span id="email-to-error" role="alert" style={{ display: 'block', color: '#b00020' }}>{fe.to}</span>
              {/* AB#PAM-14, G-EML-06 (AC7): the Select ... Contacts (On Grant) links show once a template is chosen. */}
              {/* AB#PAM-14, G-EML-26 (AC5): the Add link shows only while pam.feature.contactEdit is on. */}
              {picked && (
                <Checklist
                  legend="Select Recipient Contacts (On Grant)"
                  name="rc"
                  target="email-to"
                  contacts={p.recipientContacts}
                  emptyLink={p.contactEditEnabled === true ? { href: '/recipient-contacts/new', text: 'Add a recipient contact' } : undefined}
                  checked={toList}
                />
              )}
            </div>
            <div style={{ marginTop: 12 }}>
              <label htmlFor="email-cc"><strong>CC *</strong></label>
              <Chips id="email-cc-chips" label="CC recipients" addresses={ccList} contacts={p.grantorContacts} />
              <input id="email-cc" name="cc" type="text" maxLength={2000} defaultValue={p.cc} aria-describedby="email-cc-hint email-cc-error" aria-invalid={fe.cc ? true : undefined} style={{ display: 'block', width: '100%' }} />
              <span id="email-cc-hint">{ADDRESS_HINT}</span>
              <span id="email-cc-error" role="alert" style={{ display: 'block', color: '#b00020' }}>{fe.cc}</span>
              {picked && (
                <Checklist
                  legend="Select Grantor Contacts (On Grant)"
                  name="gc"
                  target="email-cc"
                  contacts={p.grantorContacts}
                  checked={ccList}
                />
              )}
            </div>
            <div style={{ marginTop: 12 }}>
              <span id="email-bcc-label"><strong>BCC</strong></span>
              <p aria-labelledby="email-bcc-label" style={{ margin: '4px 0' }}>{p.bcc}</p>
            </div>
          </div>
          <div>
            <span id="email-body-label"><strong>Message</strong></span>
            <div role="toolbar" aria-labelledby="email-body-label" style={{ display: 'flex', flexWrap: 'wrap', gap: 4, margin: '4px 0' }}>
              {RICH_TEXT_TOOLS.map((t) => (
                <button key={t.cmd} type="button" data-rt={t.cmd} aria-label={t.label} title={t.label} className="btn-secondary" disabled={!picked}>
                  {t.text}
                </button>
              ))}
            </div>
            {/* AB#PAM-14, G-EML-06 (AC6): before a template the Message is a grey, disabled area with an italic hint. */}
            {picked ? (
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
              style={{ display: 'block', minHeight: 240, padding: 8, border: '1px solid var(--muted)', borderRadius: 8, background: '#fff' }}
              {...(p.bodyHtml !== undefined ? { dangerouslySetInnerHTML: { __html: p.bodyHtml } } : {})}
            >
              {p.bodyHtml === undefined && bodyLines.map((l, i) => (
                <span key={i} style={{ display: 'block', minHeight: '1.5em' }}>{l}</span>
              ))}
            </span>
            ) : (
            <span
              id="email-body-disabled"
              role="textbox"
              aria-multiline="true"
              aria-disabled="true"
              aria-labelledby="email-body-label"
              style={{ display: 'block', minHeight: 240, padding: 8, border: '1px solid var(--muted)', borderRadius: 8, background: '#e6e6e6', color: '#555' }}
            >
              <em>Select a template to create and edit your message.</em>
            </span>
            )}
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
        {/* AB#PAM-14, G-EML-22 (AC2): CANCEL is the secondary action at the left, SEND the navy action at the right. */}
        <footer className="modal-footer">
          <a id="email-cancel" href={cancelHref} role="button">Cancel</a>
          <button type="submit" id="email-send" disabled={!initiallyValid}>Send</button>
        </footer>
      </form>
      </ModalFrame>
    </main>
  );
}
