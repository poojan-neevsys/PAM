// AB#ST-004, BR-MET-05 (FR-HOME-04): "% over 30 days" on the Home alert cards.

// BR-MET-05: an alert is over 30 days when it has been active for more than this many days.
export const ALERT_OVER_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

// One alerted item (a grant on the card): its alert labels, and the day each alert became active (yyyy-mm-dd).
export interface AlertedItem {
  alerts: string[];
  alertSince?: Record<string, string>;
}

// Whole days from the start day to today (UTC calendar days); NaN when the start day is missing or unreadable.
function daysActive(since: string | undefined, today: Date): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((since ?? '').trim());
  if (!m) return Number.NaN;
  const start = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((now - start) / DAY_MS);
}

// AB#ST-004, criterion 2 (BR-MET-05): the share, as a whole percent, of the card's alerted items whose family alert has
// been active more than 30 days. An item is alerted when it carries any alert of the family. An alert with no known
// start day is not counted as over 30 days. Returns 0 when no item is alerted.
export function percentOver30Days(items: AlertedItem[], family: readonly string[], today: Date = new Date()): number {
  let alerted = 0;
  let over = 0;
  for (const item of items) {
    const mine = item.alerts.filter((a) => family.includes(a));
    if (mine.length === 0) continue;
    alerted += 1;
    if (mine.some((a) => daysActive(item.alertSince?.[a], today) > ALERT_OVER_DAYS)) over += 1;
  }
  return alerted === 0 ? 0 : Math.round((over / alerted) * 100);
}
