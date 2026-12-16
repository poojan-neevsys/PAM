import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { UpstreamGrant, UpstreamGrantAssignment, UpstreamGrantSource } from './mpaRouting';

// AB#ST-028, criterion 1 (BR-GEN-06): the scope rule of grantDataScope.ts (isHeldInPam), kept in step with it here. It is
// inlined because the tests load this module directly, and its relative imports must not need a file extension.
// Fail closed: only a valid calendar date on or after October 1, 2019 is held in PAM.
const PAM_DATA_START_DATE = '2019-10-01';
function isHeldInPam(projectStart: unknown): boolean {
  if (typeof projectStart !== 'string') return false;
  const match = /^(\d{4}-\d{2}-\d{2})(?:$|[T ])/.exec(projectStart.trim());
  if (!match) return false;
  const date = match[1];
  // Reject impossible dates such as 2019-13-45.
  const parsed = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return false;
  return date >= PAM_DATA_START_DATE;
}

// AB#ST-005, criterion 1 (FR-MPA-01, BR-MPA-64): the Upstream source ("Upstream Ingest Ad Hoc") used by the MPA intake and
// routing flows to load a grant that is not in PAM yet. The endpoint comes from PAM_UPSTREAM_INGEST_URL. Unset means no
// source is available; fetchMissingGrant (mpaRouting.ts) then fails the routing explicitly when a grant must be loaded,
// so a missing grant is never routed without being requested from Upstream.
// Assumption: no Upstream contract is defined in this repository (the story and the repo give none). The request is a POST
// with JSON {"documentNumber": "..."}; the answer is a grant in the UpstreamGrant shape (mpaRouting.ts), or 404 when
// Upstream does not know the document number. These details must be checked against the real Upstream contract.

const UPSTREAM_TIMEOUT_MS = 10_000;
// Size bounds for an Upstream answer, so an unexpectedly large response cannot exhaust memory or processing time.
const MAX_UPSTREAM_RESPONSE_BYTES = 1_000_000;
const MAX_UPSTREAM_ASSIGNMENTS = 500;

// Validates the Upstream answer on the server side. Throws a generic error (no value echoed back).
export function parseUpstreamGrant(raw: unknown): UpstreamGrant | null {
  if (raw === null) return null;
  const invalid = () => new Error('Upstream grant response is invalid.');
  if (typeof raw !== 'object' || Array.isArray(raw)) throw invalid();
  const m = raw as Record<string, unknown>;
  const text = (v: unknown, max: number): string => {
    if (v === undefined || v === null) return '';
    if (typeof v !== 'string' || v.length > max) throw invalid();
    return v.trim();
  };
  if (m.assignments !== undefined && m.assignments !== null && !Array.isArray(m.assignments)) throw invalid();
  const rawAssignments = (m.assignments as unknown[] | undefined | null) ?? [];
  // AB#ST-005, criterion 1: the assignment count is capped before any row is processed.
  if (rawAssignments.length > MAX_UPSTREAM_ASSIGNMENTS) throw invalid();
  const assignments: UpstreamGrantAssignment[] = rawAssignments.map((a) => {
    if (typeof a !== 'object' || a === null || Array.isArray(a)) throw invalid();
    const x = a as Record<string, unknown>;
    return {
      role: text(x.role, 100),
      name: text(x.name, 200),
      email: text(x.email, 320),
      startDate: text(x.startDate, 32),
      endDate: text(x.endDate, 32),
    };
  });
  return {
    fain: text(m.fain, 255),
    status: text(m.status, 100),
    recipient: text(m.recipient, 255),
    region: text(m.region, 100),
    grantProgram: text(m.grantProgram, 255),
    programOffice: text(m.programOffice, 255),
    gsModule: text(m.gsModule, 100),
    assignments,
  };
}

// Reads the response body as text, stopping as soon as it exceeds the byte limit.
async function readBoundedBody(response: Response, maxBytes: number = MAX_UPSTREAM_RESPONSE_BYTES): Promise<string> {
  const tooLarge = () => new Error('Upstream grant response is too large.');
  const declared = response.headers.get('content-length');
  if (declared !== null && Number(declared) > maxBytes) throw tooLarge();
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  return new TextDecoder('utf-8').decode(Buffer.concat(chunks));
}

// AB#ST-056, criterion 2 (TR-INT-02, NFR-SEC-05): the Upstream OAuth client secret is never stored in the repository. It is read
// from PAM_UPSTREAM_CLIENT_SECRET, together with PAM_UPSTREAM_CLIENT_ID and the token endpoint PAM_UPSTREAM_TOKEN_URL. The client
// credentials grant obtains a bearer token, which is sent with each table request of the live feed.
// Assumption: standard OAuth 2.0 client credentials grant (RFC 6749, section 4.4); the token answer carries access_token and
// optionally expires_in (seconds). These details must be checked against the real Upstream contract.
const TOKEN_EXPIRY_MARGIN_SECONDS = 60;
const DEFAULT_TOKEN_LIFETIME_SECONDS = 300;

// Parses an absolute http(s) URL from configuration; returns null when the value is missing or not such a URL.
function parseConfiguredUrl(value: string | undefined, allowedProtocols: string[]): URL | null {
  const configured = (value ?? '').trim();
  if (configured === '') return null;
  let url: URL;
  try {
    url = new URL(configured);
  } catch {
    return null;
  }
  return allowedProtocols.includes(url.protocol) ? url : null;
}

interface UpstreamTokenConfig {
  tokenEndpoint: URL;
  clientId: string;
  clientSecret: string;
}

// Reads the OAuth settings. Throws when they are missing, so no request is sent to Upstream without them (fail closed).
function readTokenConfig(env: Record<string, string | undefined>): UpstreamTokenConfig {
  // The token endpoint receives the client secret, so it must be https.
  const tokenEndpoint = parseConfiguredUrl(env.PAM_UPSTREAM_TOKEN_URL, ['https:']);
  if (!tokenEndpoint) throw new Error('Upstream token URL is not configured.');
  const clientId = (env.PAM_UPSTREAM_CLIENT_ID ?? '').trim();
  const clientSecret = (env.PAM_UPSTREAM_CLIENT_SECRET ?? '').trim();
  if (clientId === '' || clientSecret === '') throw new Error('Upstream OAuth client is not configured.');
  return { tokenEndpoint, clientId, clientSecret };
}

// Returns a function that gives a valid bearer token, requesting a new one when none is cached or the cached one is about to
// expire. Errors are generic: neither the secret nor the Upstream answer is included.
function makeAccessTokenGetter(config: UpstreamTokenConfig): () => Promise<string> {
  let cached: { token: string; expiresAt: number } | null = null;
  return async (): Promise<string> => {
    if (cached && Date.now() < cached.expiresAt) return cached.token;
    const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`, 'utf8').toString('base64');
    const response = await fetch(config.tokenEndpoint.toString(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        Authorization: `Basic ${basic}`,
      },
      body: new URLSearchParams({ grant_type: 'client_credentials' }).toString(),
      redirect: 'error',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });
    if (!response.ok) throw new Error('Upstream authorization failed.');
    const body = await readBoundedBody(response);
    let parsed: unknown;
    try {
      parsed = JSON.parse(body);
    } catch {
      throw new Error('Upstream authorization failed.');
    }
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      throw new Error('Upstream authorization failed.');
    }
    const answer = parsed as Record<string, unknown>;
    const token = answer.access_token;
    if (typeof token !== 'string' || token.trim() === '' || token.length > 4096) {
      throw new Error('Upstream authorization failed.');
    }
    const lifetime =
      typeof answer.expires_in === 'number' && Number.isFinite(answer.expires_in) && answer.expires_in > 0
        ? answer.expires_in
        : DEFAULT_TOKEN_LIFETIME_SECONDS;
    cached = {
      token: token.trim(),
      expiresAt: Date.now() + Math.max(0, lifetime - TOKEN_EXPIRY_MARGIN_SECONDS) * 1000,
    };
    return cached.token;
  };
}

// Reads PAM_UPSTREAM_INGEST_URL and returns the Upstream source, or null when no endpoint is configured.
// Throws when the configured value is not an absolute http(s) URL, so a misconfiguration is not skipped silently.
// AB#ST-005, criterion 2 (NFR-SEC-05): when an endpoint is configured, the OAuth settings and client secret are required too
// (fail closed), and each ingest request carries the bearer token, which is reused until it is about to expire.
export function createUpstreamGrantSource(
  env: Record<string, string | undefined> = process.env
): UpstreamGrantSource | null {
  const configured = (env.PAM_UPSTREAM_INGEST_URL ?? '').trim();
  if (configured === '') return null;
  const endpoint = parseConfiguredUrl(configured, ['http:', 'https:']);
  if (!endpoint) throw new Error('Upstream ingest URL is not configured.');
  const accessToken = makeAccessTokenGetter(readTokenConfig(env));

  return {
    async findGrantByDocumentNumber(documentNumber: string): Promise<UpstreamGrant | null> {
      const response = await fetch(endpoint.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${await accessToken()}`,
        },
        body: JSON.stringify({ documentNumber }),
        redirect: 'error',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });
      if (response.status === 404) return null;
      // The error does not include the response or the document number (no personal data in messages).
      if (!response.ok) throw new Error('Upstream grant request failed.');
      const body = await readBoundedBody(response);
      let parsed: unknown;
      try {
        parsed = JSON.parse(body);
      } catch {
        // The parser message is not passed on: it can contain part of the response.
        throw new Error('Upstream grant response is invalid.');
      }
      // AB#ST-028, criterion 1 (BR-GEN-06): only a grant whose project period starts on or after October 1, 2019 is held in
      // PAM. A grant with a missing or invalid start date is not verified as in scope, so it is not held (fail closed).
      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        Array.isArray(parsed) ||
        !isHeldInPam((parsed as Record<string, unknown>).projectStartDate)
      ) {
        return null;
      }
      return parseUpstreamGrant(parsed);
    },
  };
}

// AB#ST-047, criterion 1 (TR-DAT-09, TR-JOB-01): the nightly load jobs load their tables from Upstream in a production build.
// Assumption: no Upstream table contract is defined in this repository. The table feed is one GET per load job at
// PAM_UPSTREAM_TABLES_URL/{job code} (https), authorized with the same OAuth client as the grant source. The answer is JSON
// {"rows": [{"<COLUMN>": value, ...}, ...]}; each row is read into the table's columns in order, and a missing column is null.
// Values are strings, finite numbers or null. These details must be checked against the real Upstream contract.
// AB#ST-056, criterion 1 (TR-INT-02): a table answer is one page. It may carry "nextPageToken"; the client sends that token back
// as the "pageToken" query parameter and follows it until a page has no next-page token. Assumption: the token parameter name
// is "pageToken"; the answer field is "nextPageToken" (null or absent on the last page).
// AB#ST-056, criterion 3: when PAM_UPSTREAM_TABLES_DIR is set (the prototype), the rows are read from the file
// {dir}/{job code}.json instead of the live API, in the same JSON shape. No request is sent and no OAuth client is needed.
const UPSTREAM_TABLE_TIMEOUT_MS = 120_000;
const MAX_UPSTREAM_TABLE_RESPONSE_BYTES = 50_000_000;
const MAX_UPSTREAM_TABLE_ROWS = 500_000;
const MAX_UPSTREAM_TABLE_TEXT = 4000;
// Bounds for the page walk: a page token is short, and the number of pages is capped so a looping answer cannot run forever.
const MAX_UPSTREAM_PAGE_TOKEN_LENGTH = 2048;
const MAX_UPSTREAM_PAGES = 10_000;

export type UpstreamTableRow = ReadonlyArray<string | number | null>;

const invalidTableResponse = () => new Error('Upstream table response is invalid.');

// Reads one page of a table answer: its raw rows and the next-page token (null on the last page).
function parseTablePage(body: string): { rawRows: unknown[]; nextPageToken: string | null } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    throw invalidTableResponse();
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) throw invalidTableResponse();
  const page = parsed as Record<string, unknown>;
  if (!Array.isArray(page.rows)) throw invalidTableResponse();
  const token = page.nextPageToken;
  if (token === undefined || token === null || token === '') return { rawRows: page.rows, nextPageToken: null };
  if (typeof token !== 'string' || token.length > MAX_UPSTREAM_PAGE_TOKEN_LENGTH) throw invalidTableResponse();
  return { rawRows: page.rows, nextPageToken: token };
}

// Maps raw rows to the table's columns in order. A missing column is null; a value must be a string or a finite number.
function mapTableRows(rawRows: unknown[], columns: readonly string[]): UpstreamTableRow[] {
  return rawRows.map((raw) => {
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw invalidTableResponse();
    const record = raw as Record<string, unknown>;
    return columns.map((column): string | number | null => {
      const value = record[column];
      if (value === undefined || value === null) return null;
      if (typeof value === 'string') {
        if (value.length > MAX_UPSTREAM_TABLE_TEXT) throw invalidTableResponse();
        return value;
      }
      if (typeof value === 'number' && Number.isFinite(value)) return value;
      throw invalidTableResponse();
    });
  });
}

// AB#ST-056, criterion 3: reads the complete row set of one job from {dir}/{job code}.json (the prototype source). Throws when the
// file is missing, too large or invalid, so a load never proceeds on a partial read.
function readTableRowsFromFile(dir: string, jobCode: string, columns: readonly string[]): UpstreamTableRow[] {
  // The job code only names the file, so it must be a plain name (no path separators or dots).
  if (!/^[A-Za-z][A-Za-z0-9_]*$/.test(jobCode)) throw new Error('Upstream table file is not available.');
  const file = join(dir, `${jobCode}.json`);
  let body: string;
  try {
    if (statSync(file).size > MAX_UPSTREAM_TABLE_RESPONSE_BYTES) throw new Error('Upstream table file is too large.');
    body = readFileSync(file, 'utf8');
  } catch {
    // The file name and the file content are not included in the message.
    throw new Error('Upstream table file is not available.');
  }
  const { rawRows } = parseTablePage(body);
  if (rawRows.length > MAX_UPSTREAM_TABLE_ROWS) throw invalidTableResponse();
  return mapTableRows(rawRows, columns);
}

// Loads the complete current set of rows of one load job, in the given column order. The live source follows the next-page token
// of each page until all pages are read (AB#ST-056, criterion 1). Throws (fail closed) when the table source is not configured, a
// request fails, or the answer is not a valid row set.
export async function loadUpstreamTableRows(
  jobCode: string,
  columns: readonly string[],
  env: Record<string, string | undefined> = process.env
): Promise<UpstreamTableRow[]> {
  // AB#ST-056, criterion 3: the prototype reads the same objects from files instead of the live API.
  const tablesDir = (env.PAM_UPSTREAM_TABLES_DIR ?? '').trim();
  if (tablesDir !== '') return readTableRowsFromFile(tablesDir, jobCode, columns);

  // AB#ST-056, criterion 2 (TR-INT-02): the base URL and the OAuth client come from configuration.
  const base = parseConfiguredUrl(env.PAM_UPSTREAM_TABLES_URL, ['https:']);
  if (!base) throw new Error('Upstream table URL is not configured.');
  const getAccessToken = makeAccessTokenGetter(readTokenConfig(env));
  const baseText = base.toString().endsWith('/') ? base.toString() : `${base.toString()}/`;

  const rawRows: unknown[] = [];
  const seenTokens = new Set<string>();
  let pageToken: string | null = null;
  // AB#ST-056, criterion 1 (TR-INT-02): follow the next-page token until a page has none.
  for (let pageNumber = 0; pageNumber < MAX_UPSTREAM_PAGES; pageNumber++) {
    const url = new URL(jobCode, baseText);
    if (pageToken !== null) url.searchParams.set('pageToken', pageToken);
    const accessToken = await getAccessToken();
    const response = await fetch(url.toString(), {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${accessToken}` },
      redirect: 'error',
      signal: AbortSignal.timeout(UPSTREAM_TABLE_TIMEOUT_MS),
    });
    // The error does not include the response, the token or the table content.
    if (!response.ok) throw new Error('Upstream table request failed.');
    const body = await readBoundedBody(response, MAX_UPSTREAM_TABLE_RESPONSE_BYTES);
    const page = parseTablePage(body);
    for (const row of page.rawRows) {
      rawRows.push(row);
      if (rawRows.length > MAX_UPSTREAM_TABLE_ROWS) throw invalidTableResponse();
    }
    if (page.nextPageToken === null) return mapTableRows(rawRows, columns);
    // A token that repeats would loop forever, so it is rejected.
    if (seenTokens.has(page.nextPageToken)) throw invalidTableResponse();
    seenTokens.add(page.nextPageToken);
    pageToken = page.nextPageToken;
  }
  throw invalidTableResponse();
}
