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

// Reads the response body as text, stopping as soon as it exceeds MAX_UPSTREAM_RESPONSE_BYTES.
async function readBoundedBody(response: Response): Promise<string> {
  const tooLarge = () => new Error('Upstream grant response is too large.');
  const declared = response.headers.get('content-length');
  if (declared !== null && Number(declared) > MAX_UPSTREAM_RESPONSE_BYTES) throw tooLarge();
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_UPSTREAM_RESPONSE_BYTES) {
      await reader.cancel();
      throw tooLarge();
    }
    chunks.push(value);
  }
  return new TextDecoder('utf-8').decode(Buffer.concat(chunks));
}

// AB#ST-005, criterion 2 (NFR-SEC-05): the Upstream OAuth client secret is never stored in the repository. It is read from
// PAM_UPSTREAM_CLIENT_SECRET at start-up, together with PAM_UPSTREAM_CLIENT_ID and the token endpoint PAM_UPSTREAM_TOKEN_URL.
// The client credentials grant is used to obtain a bearer token, which is sent with each ingest request.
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

// Reads PAM_UPSTREAM_INGEST_URL and returns the Upstream source, or null when no endpoint is configured.
// Throws when the configured value is not an absolute http(s) URL, so a misconfiguration is not skipped silently.
// When an endpoint is configured, the OAuth settings and client secret are required too (fail closed): without them no
// request is sent to Upstream.
export function createUpstreamGrantSource(
  env: Record<string, string | undefined> = process.env
): UpstreamGrantSource | null {
  const configured = (env.PAM_UPSTREAM_INGEST_URL ?? '').trim();
  if (configured === '') return null;
  const endpoint = parseConfiguredUrl(configured, ['http:', 'https:']);
  if (!endpoint) throw new Error('Upstream ingest URL is not configured.');
  // The token endpoint receives the client secret, so it must be https.
  const tokenEndpoint = parseConfiguredUrl(env.PAM_UPSTREAM_TOKEN_URL, ['https:']);
  if (!tokenEndpoint) throw new Error('Upstream token URL is not configured.');
  const clientId = (env.PAM_UPSTREAM_CLIENT_ID ?? '').trim();
  const clientSecret = (env.PAM_UPSTREAM_CLIENT_SECRET ?? '').trim();
  if (clientId === '' || clientSecret === '') throw new Error('Upstream OAuth client is not configured.');

  let cached: { token: string; expiresAt: number } | null = null;
  // Returns a valid bearer token, requesting a new one when none is cached or the cached one is about to expire.
  // Errors are generic: neither the secret nor the Upstream answer is included.
  const getAccessToken = async (): Promise<string> => {
    if (cached && Date.now() < cached.expiresAt) return cached.token;
    const basic = Buffer.from(`${clientId}:${clientSecret}`, 'utf8').toString('base64');
    const response = await fetch(tokenEndpoint.toString(), {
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

  return {
    async findGrantByDocumentNumber(documentNumber: string): Promise<UpstreamGrant | null> {
      const accessToken = await getAccessToken();
      const response = await fetch(endpoint.toString(), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Bearer ${accessToken}`,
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
