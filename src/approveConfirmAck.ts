import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

// AB#ST-016, criterion 3 (FR-MPA-08, POP-01): the Confirm Approval pop-up is the only way to record an approval. The
// server issues a signed confirmation token when it renders the pop-up; the Confirm POST must carry a token issued for
// this request and this user, so a direct POST cannot skip the pop-up. The MAC uses its own key and a purpose tag, so
// a token from another pop-up (for example the Return of Funds notice) is never accepted here. The key is generated per
// process; a token from before a restart is refused and the pop-up is shown again.
const CONFIRM_KEY = randomBytes(32);
// Tokens older than this are refused (the pop-up must be confirmed shortly after it is shown).
const CONFIRM_MAX_AGE_MS = 30 * 60 * 1000;
const CONFIRM_PATTERN = /^(\d{1,15})\.([A-Za-z0-9_-]{43})$/;
const APPROVE_PURPOSE = 'approve-confirm';
// AB#ST-018, criterion 3: the Confirm Rejection pop-up has its own purpose tag, so its token is never accepted for an approval.
const REJECT_PURPOSE = 'reject-confirm';

function confirmMac(purpose: string, requestRef: string, email: string, issuedAt: number): string {
  return createHmac('sha256', CONFIRM_KEY)
    .update(`${purpose}\n${requestRef}\n${email.trim().toLowerCase()}\n${issuedAt}`)
    .digest('base64url');
}

function issueConfirmToken(purpose: string, requestRef: string, email: string, nowMs: number): string {
  return `${nowMs}.${confirmMac(purpose, requestRef, email, nowMs)}`;
}

// True only for a token issued for this purpose, request and user, not expired.
function verifyConfirmToken(purpose: string, token: string, requestRef: string, email: string, nowMs: number): boolean {
  const match = CONFIRM_PATTERN.exec(token);
  if (!match) return false;
  const issuedAt = Number(match[1]);
  const age = nowMs - issuedAt;
  if (!Number.isSafeInteger(issuedAt) || age < 0 || age > CONFIRM_MAX_AGE_MS) return false;
  const expected = Buffer.from(confirmMac(purpose, requestRef, email, issuedAt));
  const given = Buffer.from(match[2]);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

// Issued when the Confirm Approval pop-up is rendered.
export function issueApproveConfirmToken(requestRef: string, email: string, nowMs: number = Date.now()): string {
  return issueConfirmToken(APPROVE_PURPOSE, requestRef, email, nowMs);
}

// True only for a token issued for this request and this user, not expired.
export function verifyApproveConfirmToken(token: string, requestRef: string, email: string, nowMs: number = Date.now()): boolean {
  return verifyConfirmToken(APPROVE_PURPOSE, token, requestRef, email, nowMs);
}

// AB#ST-018, criterion 3: issued when the Confirm Rejection pop-up is rendered; the Confirm POST must carry it.
export function issueRejectConfirmToken(requestRef: string, email: string, nowMs: number = Date.now()): string {
  return issueConfirmToken(REJECT_PURPOSE, requestRef, email, nowMs);
}

export function verifyRejectConfirmToken(token: string, requestRef: string, email: string, nowMs: number = Date.now()): boolean {
  return verifyConfirmToken(REJECT_PURPOSE, token, requestRef, email, nowMs);
}
