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

// AB#ST-027, criterion 3 (NFR-USE-05): US dollars with a $ sign, thousands separators and cents (e.g. $44,000.00).
// A value that is missing or not a number shows an en dash.
export function formatUsd(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return EMPTY_DISPLAY;
  const cents = Math.round(Math.abs(value) * 100) / 100;
  const body = cents.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return value < 0 ? `-$${body}` : `$${body}`;
}
