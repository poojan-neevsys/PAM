import http from 'node:http';
import { buildXlsx, exportFileName } from '../xlsxExport';
import type { XlsxCell } from '../xlsxExport';
import { EMPTY_VALUE } from '../emptyValue';
import { naturalCompare } from '../gridControls';
import type { Mailer } from '../mailer';
import { ContactStore } from '../contactStore';
import type { UpstreamClient } from '../upstreamWriteback';
import { htmlPage } from '../layout';

export const escHtml =(s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

// The request body is read once and kept, so the CSRF gate and the route handler both see it.
export const BODY_READ_LIMIT = 20_000;

const rawBodies = new WeakMap<http.IncomingMessage, Promise<string>>();

function rawBody(req: http.IncomingMessage): Promise<string> {
  let body = rawBodies.get(req);
  if (body === undefined) {
    body = new Promise<string>((resolve, reject) => {
      let data = '';
      req.on('data', (chunk) => {
        data += chunk;
        if (data.length > BODY_READ_LIMIT) {
          reject(new Error('too large'));
          req.destroy();
        }
      });
      req.on('end', () => resolve(data));
      req.on('error', reject);
    });
    rawBodies.set(req, body);
  }
  return body;
}

export function readBody(req: http.IncomingMessage, limit = 10_000): Promise<URLSearchParams> {
  return rawBody(req).then((data) => {
    if (data.length > limit) throw new Error('too large');
    return new URLSearchParams(data);
  });
}

// AB#ST-012, FR-GRID-02 (criteria 1-4): the repeated values of one filter parameter, blanks dropped and capped.
export function multiParam(p: URLSearchParams, k: string): string[] {
  return p
    .getAll(k)
    // Longer than any stored name, so a picked value still equals it.
    .map((v) => v.slice(0, 200))
    .filter((v) => v.trim() !== '')
    .slice(0, 100);
}

// AB#ST-012, criterion 1: the distinct non-blank values, sorted (the choices of a multi-select).
export function distinctSorted(values: string[]): string[] {
  return [...new Set(values.map((v) => v.trim()).filter((v) => v !== ''))].sort(naturalCompare);
}

// AB#ST-025, criteria 1-3 (FR-EXP-01): the .xlsx attachment of a grid export, named [Grid name]_YYYY-MM-DD.xlsx.
export function sendWorkbook(res: http.ServerResponse, gridName: string, rows: XlsxCell[][], now: Date = new Date()): void {
  const file = buildXlsx(gridName, rows, now);
  res.writeHead(200, {
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': `attachment; filename="${exportFileName(gridName, now.toISOString().slice(0, 10))}"`,
    'Content-Length': String(file.length),
  });
  res.end(file);
}

// AB#ST-025, criterion 4 (pam.export.maxRows): the message shown instead of a file when more rows match than the limit.
export function exportTooLargePage(maxRows: number, backHref: string): string {
  return htmlPage(
    'Export not available',
    `<main><h1>Export not available</h1><p role="alert">This export has more than ${maxRows} rows. Narrow the filters and export again.</p>` +
      `<p><a href="${escHtml(backHref)}">Back</a></p></main>`,
    backHref.split('?')[0]
  );
}

// AB#ST-025, criterion 1: an empty value of a grid export shows the en dash, as on the screen.
export function textOrDash(value: string | undefined): string {
  return (value ?? '').trim() === '' ? EMPTY_VALUE : (value ?? '');
}

// A route function returns NEXT when the request is not one of its routes; anything else means it was handled.
export const NEXT = Symbol('next');

export interface RouteContext {
  req: http.IncomingMessage;
  res: http.ServerResponse;
  url: URL;
  send: (status: number, body: string, headers?: Record<string, string>) => void;
  store: ContactStore;
  mailer: Mailer;
  upstream: UpstreamClient;
}
