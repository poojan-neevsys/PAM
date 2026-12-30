import { deflateRawSync } from 'node:zlib';
import { maskPaymentRequestIdsInText } from './paymentRequestMask';

// AB#ST-025, FR-EXP-01: Excel (.xlsx) export of a list grid. The workbook is written here without a spreadsheet package:
// a zip container (deflated entries) around the SpreadsheetML parts. Text is written as inline strings, so no cell is
// ever read as a formula; a date is written as a date serial with a date format (criterion 2).

// AB#ST-025, criterion 4 (pam.export.maxRows): the default limit of rows per export file. AB#PAM-24, R-76 criterion 2: 50,000, so the
// Assignment report can be downloaded. A value an admin has saved (PAM_EXPORT_MAX_ROWS) still takes precedence.
export const EXPORT_MAX_ROWS_DEFAULT = 50_000;

// Settings come from configuration, never from code: pam.export.maxRows -> PAM_EXPORT_MAX_ROWS. A value that is not a
// positive whole number falls back to the default.
export function readExportMaxRows(env: Record<string, string | undefined> = process.env): number {
  const raw = (env.PAM_EXPORT_MAX_ROWS ?? '').trim();
  return /^\d{1,7}$/.test(raw) && Number(raw) > 0 ? Number(raw) : EXPORT_MAX_ROWS_DEFAULT;
}

// A cell: text, a number, or a calendar date (yyyy-mm-dd) shown as a date.
export type XlsxCell = string | number | { date: string };

// AB#ST-025, criterion 2: a stored calendar date (yyyy-mm-dd) is written as a date cell; any other value stays text.
export function dateOrText(value: string | undefined): XlsxCell {
  const v = (value ?? '').trim();
  return /^\d{4}-\d{2}-\d{2}$/.test(v) ? { date: v } : v;
}

// AB#ST-025, criterion 3: the file name of a grid export, [Grid name]_YYYY-MM-DD.xlsx.
export function exportFileName(gridName: string, day: string): string {
  return `${gridName}_${day}.xlsx`;
}

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < data.length; i++) c = CRC_TABLE[(c ^ data[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// XML text: control characters that XML does not allow are dropped; markup characters are escaped.
function xmlText(s: string): string {
  return s
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Column letters of a zero-based column index (0 gives A, 26 gives AA).
function columnName(index: number): string {
  let n = index + 1;
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

// Style 0: general. Style 1: date (built-in format 14, shown in the user's short date format).
function cellXml(ref: string, v: XlsxCell): string {
  if (typeof v === 'number') {
    return Number.isFinite(v) ? `<c r="${ref}"><v>${v}</v></c>` : `<c r="${ref}" t="inlineStr"><is><t></t></is></c>`;
  }
  if (typeof v === 'object') {
    const ms = Date.parse(`${v.date}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date) || Number.isNaN(ms)) return `<c r="${ref}" t="inlineStr"><is><t></t></is></c>`;
    // Serial 25569 is 1970-01-01 in the 1900 date system.
    return `<c r="${ref}" s="1"><v>${ms / 86_400_000 + 25_569}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${xmlText(v)}</t></is></c>`;
}

const XML_HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const SHEET_NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const REL_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PKG_REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';

const CONTENT_TYPES =
  XML_HEADER +
  '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
  '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
  '<Default Extension="xml" ContentType="application/xml"/>' +
  '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
  '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
  '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
  '</Types>';

const ROOT_RELS =
  XML_HEADER +
  `<Relationships xmlns="${PKG_REL_NS}"><Relationship Id="rId1" Type="${REL_NS}/officeDocument" Target="xl/workbook.xml"/></Relationships>`;

const WORKBOOK_RELS =
  XML_HEADER +
  `<Relationships xmlns="${PKG_REL_NS}">` +
  `<Relationship Id="rId1" Type="${REL_NS}/worksheet" Target="worksheets/sheet1.xml"/>` +
  `<Relationship Id="rId2" Type="${REL_NS}/styles" Target="styles.xml"/>` +
  '</Relationships>';

const STYLES =
  XML_HEADER +
  `<styleSheet xmlns="${SHEET_NS}">` +
  '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>' +
  '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>' +
  '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
  '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
  '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>' +
  '<xf numFmtId="14" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs>' +
  '</styleSheet>';

function workbookXml(sheetName: string): string {
  return (
    XML_HEADER +
    `<workbook xmlns="${SHEET_NS}" xmlns:r="${REL_NS}"><sheets><sheet name="${xmlText(sheetName)}" sheetId="1" r:id="rId1"/></sheets></workbook>`
  );
}

// AB#ST-006, criterion 2 (NFR-SEC-07): an exported workbook is a document shared outside the team, so every text cell
// has its Payment Request IDs masked before it is written.
function maskCell(v: XlsxCell): XlsxCell {
  return typeof v === 'string' ? maskPaymentRequestIdsInText(v) : v;
}

function sheetXml(rows: XlsxCell[][]): string {
  const body = rows
    .map((r, ri) => `<row r="${ri + 1}">${r.map((v, ci) => cellXml(`${columnName(ci)}${ri + 1}`, maskCell(v))).join('')}</row>`)
    .join('');
  return XML_HEADER + `<worksheet xmlns="${SHEET_NS}"><sheetData>${body}</sheetData></worksheet>`;
}

// DOS date and time of a zip entry (UTC).
function dosDateTime(d: Date): { time: number; date: number } {
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2);
  const date = ((Math.max(d.getUTCFullYear(), 1980) - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  return { time, date };
}

// Zip container: one local header and deflated data per file, then the central directory.
function zip(files: { name: string; data: Buffer }[], now: Date): Buffer {
  const { time, date } = dosDateTime(now);
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const name = Buffer.from(f.name, 'utf8');
    const crc = crc32(f.data);
    const comp = deflateRawSync(f.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6); // UTF-8 file names
    local.writeUInt16LE(8, 8); // deflate
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18);
    local.writeUInt32LE(f.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    parts.push(local, name, comp);

    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(20, 4);
    entry.writeUInt16LE(20, 6);
    entry.writeUInt16LE(0x0800, 8);
    entry.writeUInt16LE(8, 10);
    entry.writeUInt16LE(time, 12);
    entry.writeUInt16LE(date, 14);
    entry.writeUInt32LE(crc, 16);
    entry.writeUInt32LE(comp.length, 20);
    entry.writeUInt32LE(f.data.length, 24);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt16LE(0, 30);
    entry.writeUInt16LE(0, 32);
    entry.writeUInt16LE(0, 34);
    entry.writeUInt16LE(0, 36);
    entry.writeUInt32LE(0, 38);
    entry.writeUInt32LE(offset, 42);
    central.push(entry, name);

    offset += local.length + name.length + comp.length;
  }
  const centralSize = central.reduce((n, b) => n + b.length, 0);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, ...central, end]);
}

// AB#ST-025, criteria 1-2: the .xlsx file of a sheet. rows[0] is the header row; every row has the same columns.
export function buildXlsx(sheetName: string, rows: XlsxCell[][], now: Date = new Date()): Buffer {
  return zip(
    [
      { name: '[Content_Types].xml', data: Buffer.from(CONTENT_TYPES, 'utf8') },
      { name: '_rels/.rels', data: Buffer.from(ROOT_RELS, 'utf8') },
      { name: 'xl/workbook.xml', data: Buffer.from(workbookXml(sheetName), 'utf8') },
      { name: 'xl/_rels/workbook.xml.rels', data: Buffer.from(WORKBOOK_RELS, 'utf8') },
      { name: 'xl/styles.xml', data: Buffer.from(STYLES, 'utf8') },
      { name: 'xl/worksheets/sheet1.xml', data: Buffer.from(sheetXml(rows), 'utf8') },
    ],
    now
  );
}
