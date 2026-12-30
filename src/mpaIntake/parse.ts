import type { MpaRoutingDetails } from '../mpaRouting';
import { MpaInboundAttachment, MpaInboundEmail } from './schema';

const BASE64_PATTERN = /^[A-Za-z0-9+/\r\n]*={0,2}$/;

// Validates the transport payload on the server side. Throws a generic error (no input echoed back).
export function parseMpaIntakeMessage(raw: unknown): MpaInboundEmail {
  const invalid = () => new Error('Invalid intake message.');
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw invalid();
  const m = raw as Record<string, unknown>;
  const text = (v: unknown, max: number, required = true): string => {
    if (v === undefined && !required) return '';
    if (typeof v !== 'string' || v.length > max) throw invalid();
    return v;
  };
  const list = (v: unknown): string[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v)) throw invalid();
    return v.map((x) => text(x, 320));
  };
  if (m.attachments !== undefined && !Array.isArray(m.attachments)) throw invalid();
  const attachments: MpaInboundAttachment[] = ((m.attachments as unknown[] | undefined) ?? []).map((a) => {
    if (typeof a !== 'object' || a === null) throw invalid();
    const att = a as Record<string, unknown>;
    const b64 = text(att.contentBase64, Number.MAX_SAFE_INTEGER);
    if (!BASE64_PATTERN.test(b64)) throw invalid();
    return {
      filename: text(att.filename, 255),
      contentType: text(att.contentType, 255),
      content: Buffer.from(b64, 'base64'),
    };
  });
  return {
    from: text(m.from, 320),
    to: list(m.to),
    cc: list(m.cc),
    subject: text(m.subject, 998),
    textBody: text(m.textBody, Number.MAX_SAFE_INTEGER, false),
    htmlBody: text(m.htmlBody, Number.MAX_SAFE_INTEGER, false),
    attachments,
  };
}

// ST-003 AC1/AC2 (BR-MPA-61 to 64, AC6): initial grant flag of an intake email. Parsing the document
// number, subaccount and payee account from the email text, and loading a grant from Upstream, are not
// specified in this repository, so the flag stays false here. The routing step (ST-008, resolveRoutingInput)
// finds the grant from the document number in the intake details and sets the final status.
export function matchGrantFound(_email: MpaInboundEmail): boolean {
  return false;
}

// AB#ST-002, criteria 1-4 (FR-MPA-01, BR-MPA-61, BR-MPA-62): the request details read from a PMS email. The
// subject and plain-text body are joined with " | " and searched in this order: discretionary document number,
// then (only if none) non-discretionary document number, subaccount, payee account, requested amount and reason.
// Patterns are the Appian constants of BR-MPA-62. AB#R-63, criterion 4 (AC4): a number followed by a word character,
// "@" or "%" is part of an email address or a longer token and is rejected, so the strict patterns do not match it.
const DISCRETIONARY_DOCUMENT_NUMBER_PATTERN = /(?<![@%])\b\d{2}([A-Z]{2,3})(?:\d{4,10})(?:C3|C5|C6)?(?![\w@%])/;

const NON_DISCRETIONARY_DOCUMENT_NUMBER_PATTERN = /\s\b\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})(?![\w@%])/;

const SUBACCOUNT_PATTERN =
  /(?<![\w@.%])[A-Z]{4}\d{2}(?![\w@%])|(?<![\w@.%])\d{2,4}[A-Z]{2,4}([A-Z0-9]{4})(?![\w@%])|(?<![\w@.%])[A-Z]{3}\d{3}(?![\w@%])/;

const PAYEE_ACCOUNT_PATTERN = /(?<![\w@.%\/])(?=.*\d)(?=.*[a-zA-Z])[a-zA-Z\d]{4,5}[G|P|B|V|D|A|F][1-9]?(?![\w@%>])/;

// AB#R-63, document number fallback: used only when the strict patterns above find nothing. They also allow the
// number to start the text, or to follow "(" or "[", and they accept lowercase. Email addresses are still excluded:
// a number preceded by "@", "%", "." or a word character, or followed by a word character, "@" or "%", is ignored.
// The capital-letter pass runs before the any-case pass, so a number in capitals is used before a lowercase one.
const DISCRETIONARY_RELAXED_PATTERN = /(?<![@%.\w])\d{2}[A-Z]{2,3}\d{4,10}(?:C3|C5|C6)?(?![\w@%])/;
const NON_DISCRETIONARY_RELAXED_PATTERN = /(?<![@%.\w])\d{2,4}[A-Z]{2,4}[A-Z0-9]{4}(?![\w@%])/;

const AMOUNT_PATTERN = /\$[0-9.,]*/;

// AB#R-63, criterion 1 (BR-MPA-30): the default request reasons, in list order. Used when PAM_MPA_REQUEST_REASONS is
// not set or has no reasons. A configured list replaces this default.
export const MPA_REQUEST_REASONS: readonly string[] = [
  'Closed Grant Refund',
  'Expired Payment',
  'Journal Voucher',
  'Reasonableness Check',
  'Restricted Grant',
  'Return of Funds',
  'Other',
];

// AB#ST-002, criterion 3 / AB#R-63, criterion 1: the BR-MPA-30 list is read from configuration (PAM_MPA_REQUEST_REASONS,
// reasons separated by ";", in list order). When it is unset or empty, the default list MPA_REQUEST_REASONS is used.
export function readMpaRequestReasons(env: Record<string, string | undefined> = process.env): readonly string[] {
  const configured = (env.PAM_MPA_REQUEST_REASONS ?? '')
    .split(';')
    .map((r) => r.trim())
    .filter((r) => r !== '');
  return configured.length > 0 ? configured : MPA_REQUEST_REASONS;
}

export interface ParsedMpaEmailDetails {
  documentNumber: string;
  subaccountNumber: string;
  payeeAccountNumber: string;
  requestedAmount: string;
  requestReason: string;
}

// AB#ST-002, criterion 1: the HTML body is reduced to plain text when no plain-text body was sent, so details that
// are only in the HTML body are still searched. Only text is kept; no markup is returned or rendered.
export function htmlBodyToText(html: string): string {
  const decode = (s: string): string =>
    s
      .replace(/&nbsp;/gi, ' ')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&amp;/gi, '&');
  return decode(
    html
      .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, ' ')
      .replace(/<br\s*\/?>|<\/(p|div|tr|li|h[1-6])\s*>/gi, '\n')
      .replace(/<[^>]*>/g, ' ')
  )
    .replace(/[ \t\r\f\v]+/g, ' ')
    .trim();
}

// AB#ST-002, criteria 1-4: parses the request details from the subject and body together.
// The first match of each pattern is taken; no match gives an empty value.
export function parseMpaEmailDetails(
  subject: string,
  body: string,
  reasons: readonly string[] = MPA_REQUEST_REASONS
): ParsedMpaEmailDetails {
  // Criterion 1: subject and body joined with " | ", then searched.
  const text = `${subject} | ${body}`;
  const first = (pattern: RegExp): string => (text.match(pattern)?.[0] ?? '').trim();
  // Criterion 4: the non-discretionary document number is used only when there is no discretionary one.
  // AB#R-63, criterion 2: the relaxed passes run only when the strict search finds nothing. The number is saved in capitals.
  const anyCaseRelaxed = (pattern: RegExp): RegExp => new RegExp(pattern.source, 'i');
  const documentNumber = (
    first(DISCRETIONARY_DOCUMENT_NUMBER_PATTERN) ||
    first(NON_DISCRETIONARY_DOCUMENT_NUMBER_PATTERN) ||
    first(DISCRETIONARY_RELAXED_PATTERN) ||
    first(NON_DISCRETIONARY_RELAXED_PATTERN) ||
    first(anyCaseRelaxed(DISCRETIONARY_RELAXED_PATTERN)) ||
    first(anyCaseRelaxed(NON_DISCRETIONARY_RELAXED_PATTERN))
  ).toUpperCase();
  // Criterion 2: the first "$" amount is the requested amount.
  const requestedAmount = first(AMOUNT_PATTERN);
  // Criterion 3: the first reason from the list, in list order, that is found in the text.
  const lowerText = text.toLowerCase();
  const requestReason = reasons.find((reason) => reason.trim() !== '' && lowerText.includes(reason.toLowerCase())) ?? '';
  return {
    documentNumber,
    subaccountNumber: first(SUBACCOUNT_PATTERN),
    payeeAccountNumber: first(PAYEE_ACCOUNT_PATTERN),
    requestedAmount,
    requestReason,
  };
}

// ST-008 (FR-MPA-02, PF-02): the routing details that come with an intake message. They are optional
// strings from the transport: documentNumber finds the grant and its owners; recipientName and
// requestedAmount are shown in the assignment email. Missing values are empty.
export function parseMpaRoutingDetails(raw: unknown): MpaRoutingDetails {
  const m = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const field = (key: string, max: number): string => {
    const v = m[key];
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string' || v.length > max) throw new Error('Invalid intake message.');
    return v.trim();
  };
  return {
    documentNumber: field('documentNumber', 255),
    recipientName: field('recipientName', 200),
    requestedAmount: field('requestedAmount', 100),
  };
}

// ST-012 criterion 3: request details of the PMS request shown on the Payment Request Detail. They are optional
// strings from the transport; missing values are empty. Assumption: the transport names them requestReason,
// otherDetail, subaccountNumber and payeeAccountNumber.
export interface MpaRequestDetails {
  requestReason: string;
  otherDetail: string;
  subaccountNumber: string;
  payeeAccountNumber: string;
}

export function parseMpaRequestDetails(raw: unknown): MpaRequestDetails {
  const m = typeof raw === 'object' && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const field = (key: string, max: number): string => {
    const v = m[key];
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string' || v.length > max) throw new Error('Invalid intake message.');
    return v.trim();
  };
  return {
    requestReason: field('requestReason', 2000),
    otherDetail: field('otherDetail', 2000),
    subaccountNumber: field('subaccountNumber', 100),
    payeeAccountNumber: field('payeeAccountNumber', 100),
  };
}
