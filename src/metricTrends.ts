// AB#ST-005 (FR-GEN-05, BR-MET-01): trend figures for metric tiles.

// Default look-back for every tile except the UEI report (BR-MET-01: N = 30).
export const TREND_DAYS_DEFAULT = 30;
// Default look-back for the UEI report tile (BR-MET-01: N = 80).
export const TREND_DAYS_UEI_DEFAULT = 80;

export type TrendTile = 'uei' | 'default';

// Setting pam.metrics.trendDays.uei is read from PAM_METRICS_TRENDDAYS_UEI (same pattern as the feature switches).
// A missing or invalid value falls back to the default (ST-005 AC4).
export function trendDaysFor(tile: TrendTile, env: Record<string, string | undefined> = process.env): number {
  if (tile !== 'uei') return TREND_DAYS_DEFAULT;
  const raw = env.PAM_METRICS_TRENDDAYS_UEI?.trim() ?? '';
  if (!/^\d{1,4}$/.test(raw)) return TREND_DAYS_UEI_DEFAULT;
  const days = Number(raw);
  return days > 0 ? days : TREND_DAYS_UEI_DEFAULT;
}

// AB#ST-039, BR-MET-07: trend charts cover a fixed number of months. Management shows 6 months, reports show 3 months.
export const TREND_CHART_MONTHS_REPORT = 3;
export const TREND_CHART_MONTHS_MANAGEMENT = 6;
export type TrendChartAudience = 'report' | 'management';

export interface TrendChartRange {
  // First day of the first month of the chart, as yyyy-mm-dd.
  start: string;
  // Number of months covered, starting at `start`.
  months: number;
}

// AB#ST-039, criteria 1-2 (BR-MET-07): the chart covers N months starting on the first day of the month N−1 months ago
// (N = 3 for a report, N = 6 for Management), counted from the UTC month of `now`.
export function trendChartRange(audience: TrendChartAudience, now: Date = new Date()): TrendChartRange {
  const months = audience === 'management' ? TREND_CHART_MONTHS_MANAGEMENT : TREND_CHART_MONTHS_REPORT;
  const monthIndex = now.getUTCFullYear() * 12 + now.getUTCMonth() - (months - 1);
  const year = Math.floor(monthIndex / 12);
  const month = monthIndex - year * 12;
  const mm = String(month + 1).padStart(2, '0');
  return { start: `${year}-${mm}-01`, months };
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// AB#ST-039, criteria 1-2 (BR-MET-07): the period shown on a trend chart, e.g. "Oct 2026 to Dec 2026".
export function trendChartPeriodLabel(audience: TrendChartAudience, now: Date = new Date()): string {
  const { start, months } = trendChartRange(audience, now);
  const [year, month] = start.split('-').map(Number);
  const endIndex = year * 12 + (month - 1) + (months - 1);
  const endYear = Math.floor(endIndex / 12);
  const endMonth = endIndex - endYear * 12;
  return `${MONTH_NAMES[month - 1]} ${year} to ${MONTH_NAMES[endMonth]} ${endYear}`;
}

export interface MetricTrend {
  // "↓" for a decrease, "↑" for an increase, "" when the count did not change.
  arrow: '↓' | '↑' | '';
  // Text shown on the tile, e.g. "↓ 3,116 (55%) vs. 30 days ago" (AB#PAM-14, U-08.1 G-GRT-05: no sign inside the brackets).
  text: string;
}

// AB#R-77, criteria 1-2: one saved daily count; date is yyyy-mm-dd.
export interface SavedCount {
  date: string;
  count: number;
}

// The earlier count used for a trend and its real age in days.
export interface EarlierCount {
  count: number;
  days: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function dayMs(isoDay: string): number {
  const [y, m, d] = isoDay.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

// AB#R-77, criterion 1: the earlier count is the newest saved count at least `minDays` old (before today). If there is none,
// it is the oldest saved count from before today. `today` is yyyy-mm-dd. Returns null when no count was saved before today.
export function pickEarlierCount(history: readonly SavedCount[], today: string, minDays: number): EarlierCount | null {
  const todayMs = dayMs(today);
  const older: EarlierCount[] = history
    .filter((s) => s.date < today && Number.isFinite(dayMs(s.date)))
    .map((s) => ({ count: s.count, days: Math.round((todayMs - dayMs(s.date)) / DAY_MS) }));
  if (older.length === 0) return null;
  const atLeast = older.filter((s) => s.days >= minDays);
  if (atLeast.length > 0) return atLeast.reduce((best, s) => (s.days < best.days ? s : best));
  return older.reduce((best, s) => (s.days > best.days ? s : best));
}

// BR-MET-01: trend % = (today − earlier) ÷ earlier × 100, whole number. When the earlier count is 0 the
// percentage is not defined, so only the count change is shown (ST-005 AC3).
// AB#R-77, criterion 5: when no earlier count exists at all (earlier is null), there is no trend at all (null).
// `days` is the real age in days of the earlier count used (R-77 criterion 2), not necessarily the nominal look-back.
export function metricTrend(today: number, earlier: number | null, days: number): MetricTrend | null {
  if (earlier === null) return null;
  const change = today - earlier;
  const arrow: MetricTrend['arrow'] = change < 0 ? '↓' : change > 0 ? '↑' : '';
  const changeText = Math.abs(change).toLocaleString('en-US');
  // AB#PAM-14, U-08.1 G-GRT-05 (AC5): the arrow carries the direction; the percent in brackets has no sign.
  const percent = earlier === 0 ? null : Math.round((Math.abs(change) / earlier) * 100);
  const percentText = percent === null ? '' : ` (${percent}%)`;
  const prefix = arrow === '' ? '' : `${arrow} `;
  return { arrow, text: `${prefix}${changeText}${percentText} vs. ${days} days ago` };
}
