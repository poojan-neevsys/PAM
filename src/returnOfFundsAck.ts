import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// AB#ST-020, criterion 4 (POP-05): the reopen choice is only accepted after the Action Required notice was issued by
// the server. The notice carries a signed acknowledgement token, bound to the Request ID and the signed-in user, so a
// direct POST cannot skip the notice. The key is generated per process; a token from before a restart is refused and
// the notice is shown again.
const ACK_KEY = randomBytes(32);
// Tokens older than this are refused (the notice must be acknowledged shortly after it is shown).
const ACK_MAX_AGE_MS = 30 * 60 * 1000;
const ACK_PATTERN = /^(\d{1,15})\.([A-Za-z0-9_-]{43})$/;

function ackMac(requestRef: string, email: string, issuedAt: number): string {
  return createHmac('sha256', ACK_KEY)
    .update(`${requestRef}\n${email.trim().toLowerCase()}\n${issuedAt}`)
    .digest('base64url');
}

// Issued when the Action Required notice is rendered.
export function issueReopenAck(requestRef: string, email: string, nowMs: number = Date.now()): string {
  return `${nowMs}.${ackMac(requestRef, email, nowMs)}`;
}

// True only for a token issued for this request and this user, not expired.
export function verifyReopenAck(token: string, requestRef: string, email: string, nowMs: number = Date.now()): boolean {
  const match = ACK_PATTERN.exec(token);
  if (!match) return false;
  const issuedAt = Number(match[1]);
  const age = nowMs - issuedAt;
  if (!Number.isSafeInteger(issuedAt) || age < 0 || age > ACK_MAX_AGE_MS) return false;
  const expected = Buffer.from(ackMac(requestRef, email, issuedAt));
  const given = Buffer.from(match[2]);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
