// AB#ST-027 (NFR-USE-05): one set of display formats for the UI.
// Dates show as M/D/YYYY, date-times in US Eastern time with "ET", money as US dollars with thousands separators and cents.
// This module has no relative imports so that it loads on its own; the empty-value dash and the money rule match
// emptyValue.ts (EMPTY_VALUE) and financialSummary.ts (formatUsd).

const EMPTY_DISPLAY = '–';

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DISPLAY_ZONE = 'America/New_York';

// Parses an ISO date-time. A value without a zone is read as UTC. Returns undefined when empty or not a valid date-time.
function parseInstant(raw: string): Date | undefined {
  const t = raw.trim();
  if (t === '') return undefined;
  const withZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(t) ? `${t}Z` : t;
  const d = new Date(withZone);
  return isNaN(d.getTime()) ? undefined : d;
}

// AB#ST-027, criterion 1: a date value shown as M/D/YYYY. A yyyy-mm-dd value is shown as written (no time zone shift);
// a date-time is shown as its US Eastern calendar date. Empty when the value is missing or not a date.
export function formatDisplayDate(value: string | Date | null | undefined): string {
  if (value === null || value === undefined) return EMPTY_DISPLAY;
  if (value instanceof Date) {
    return isNaN(value.getTime()) ? EMPTY_DISPLAY : formatEtParts(value, true);
  }
  const t = value.trim();
  const m = DATE_ONLY.exec(t);
  if (m) return `${Number(m[2])}/${Number(m[3])}/${m[1]}`;
  const d = parseInstant(t);
  return d === undefined ? EMPTY_DISPLAY : formatEtParts(d, true);
}

// AB#PAM-14, G-RPT-11 (AC10): a period shown as "M/D/YYYY-M/D/YYYY" (start, a hyphen, end; no spaces). A missing side shows the dash.
// Empty when both ends are missing.
export function formatDisplayPeriod(start: string | null | undefined, end: string | null | undefined): string {
  const s = formatDisplayDate(start);
  const e = formatDisplayDate(end);
  if (s === EMPTY_DISPLAY && e === EMPTY_DISPLAY) return EMPTY_DISPLAY;
  return `${s}-${e}`;
}

// AB#ST-027, criterion 2 (AB#PAM-12, criterion 3): a date-time shown in US Eastern time as M/D/YYYY h:mm AM/PM.
export function formatDisplayDateTime(value: string | Date | null | undefined): string {
  if (value === null || value === undefined) return EMPTY_DISPLAY;
  const d = value instanceof Date ? value : parseInstant(value);
  if (d === undefined || isNaN(d.getTime())) return EMPTY_DISPLAY;
  return formatEtParts(d, false);
}

// One shared formatter: a report formats a date for each of its rows.
const ET_PARTS = new Intl.DateTimeFormat('en-US', {
  timeZone: DISPLAY_ZONE,
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
});
function formatEtParts(d: Date, dateOnly: boolean): string {
  const parts = ET_PARTS.formatToParts(d);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  const date = `${get('month')}/${get('day')}/${get('year')}`;
  if (dateOnly) return date;
  // AB#PAM-12, criterion 3: date-times show as M/D/YYYY h:mm AM/PM (no zone suffix).
  return `${date} ${get('hour')}:${get('minute')} ${get('dayPeriod').toUpperCase()}`;
}

// AB#R-50, criterion 1 (AC1): a stored note (which may hold HTML such as "<p>follow up</p>") shown as plain text. Block ends and
// <br> become line breaks; every other tag is removed; entities are decoded. The result is plain text (React escapes it on output),
// so no stored markup is ever drawn as HTML. Empty when nothing is left.
const NAMED_ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
export function htmlToPlainText(raw: string | null | undefined): string {
  if (raw === null || raw === undefined) return '';
  const withBreaks = String(raw)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])\s*>/gi, '\n');
  const noTags = withBreaks.replace(/<[^>]*>/g, '');
  const decoded = noTags.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (all, name: string) => {
    if (name[0] === '#') {
      const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
      return Number.isFinite(code) && code >= 0 && code <= 0x10ffff ? String.fromCodePoint(code) : all;
    }
    const mapped = NAMED_ENTITIES[name.toLowerCase()];
    return mapped === undefined ? all : mapped;
  });
  return decoded.replace(/\r\n?/g, '\n').split('\n').map((l) => l.trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

// AB#ST-027, criterion 3 (NFR-USE-05): US dollars with a $ sign, thousands separators and cents (e.g. $44,000.00).
// A value that is missing or not a number shows an en dash.
export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EMPTY_DISPLAY;
  const cents = Math.round(Math.abs(value) * 100) / 100;
  const body = cents.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return value < 0 ? `-$${body}` : `$${body}`;
}
