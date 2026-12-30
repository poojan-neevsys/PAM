// AB#R-65: Return of Funds tracking. A request answered "ACF will work to reopen the document number..." is followed
// until the document number is closed again. The statuses below are stored in order and moved one step per daily run.

export const RETURN_OF_FUNDS_REQUESTED = 'Return Of Funds Requested';
export const RETURN_OF_FUNDS_RE_OPENED = 'Return Of Funds Re-Opened';
export const RETURN_OF_FUNDS_VERIFIED = 'Return Of Funds Verified';
export const RETURN_OF_FUNDS_CLOSED = 'Return Of Funds Closed';

// The PMS amounts saved at the decision (or read at a daily run). Values are the stored text of each amount.
export interface ReturnOfFundsPmsAmounts {
  authorized: string | null;
  charged: string | null;
  disbursed: string | null;
  expired: string | null;
}

// Compares two stored amounts: numbers when both parse, otherwise the trimmed text.
function sameAmount(a: string, b: string): boolean {
  const left = a.trim();
  const right = b.trim();
  const leftNumber = Number(left);
  const rightNumber = Number(right);
  if (left !== '' && right !== '' && Number.isFinite(leftNumber) && Number.isFinite(rightNumber)) {
    return leftNumber === rightNumber;
  }
  return left === right;
}

function amountsDiffer(saved: ReturnOfFundsPmsAmounts, current: ReturnOfFundsPmsAmounts): boolean {
  const pairs: [string | null, string | null][] = [
    [saved.authorized, current.authorized],
    [saved.charged, current.charged],
    [saved.disbursed, current.disbursed],
    [saved.expired, current.expired],
  ];
  return pairs.some(([s, c]) => !sameAmount(s ?? '', c ?? ''));
}

function isOpenPms(pmsStatus: string): boolean {
  const value = pmsStatus.trim().toLowerCase();
  return value === 'open' || value === 're-opened';
}

function isClosedPms(pmsStatus: string): boolean {
  return pmsStatus.trim().toLowerCase() === 'closed';
}

// Returns the next tracking status. It moves at most one step per call, and returns the current status unchanged when
// there is no PMS data (AB#R-65, criterion 4) or the step's condition is not met.
// An empty current status is an older reopen request, which counts as Return Of Funds Requested (AB#R-65).
export function nextReturnOfFundsTrackingStatus(
  currentStatus: string | null | undefined,
  pmsStatus: string | null | undefined,
  savedAmounts: ReturnOfFundsPmsAmounts,
  currentAmounts: ReturnOfFundsPmsAmounts | null
): string {
  const current = (currentStatus ?? '').trim() === '' ? RETURN_OF_FUNDS_REQUESTED : (currentStatus ?? '').trim();
  const pms = (pmsStatus ?? '').trim();
  // AB#R-65, criterion 4: no PMS data, no change.
  if (pms === '') return current;
  switch (current) {
    case RETURN_OF_FUNDS_REQUESTED:
      // AB#R-65, criterion 2: step 2 when PMS is Open or Re-opened.
      return isOpenPms(pms) ? RETURN_OF_FUNDS_RE_OPENED : current;
    case RETURN_OF_FUNDS_RE_OPENED:
      // AB#R-65, criterion 2/3: step 3 when still Open or Re-opened and the PMS amounts differ from those saved at the decision.
      if (isOpenPms(pms) && currentAmounts !== null && amountsDiffer(savedAmounts, currentAmounts)) {
        return RETURN_OF_FUNDS_VERIFIED;
      }
      return current;
    case RETURN_OF_FUNDS_VERIFIED:
      // AB#R-65, criterion 2/4: step 4 when PMS is Closed again after step 3.
      return isClosedPms(pms) ? RETURN_OF_FUNDS_CLOSED : current;
    default:
      return current;
  }
}
