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

export interface MetricTrend {
  // "↓" for a decrease, "↑" for an increase, "" when the count did not change.
  arrow: '↓' | '↑' | '';
  // Text shown on the tile, e.g. "↓ 3,116 (−55%) vs. 30 days ago".
  text: string;
}

// BR-MET-01: trend % = (today − earlier) ÷ earlier × 100, whole number. When the earlier count is 0 the
// percentage is not defined, so only the count change is shown (ST-005 AC3).
export function metricTrend(today: number, earlier: number, days: number): MetricTrend {
  const change = today - earlier;
  const arrow: MetricTrend['arrow'] = change < 0 ? '↓' : change > 0 ? '↑' : '';
  const changeText = Math.abs(change).toLocaleString('en-US');
  const sign = change < 0 ? '−' : change > 0 ? '+' : '';
  const percent = earlier === 0 ? null : Math.round((Math.abs(change) / earlier) * 100);
  const percentText = percent === null ? '' : ` (${sign}${percent}%)`;
  const prefix = arrow === '' ? '' : `${arrow} `;
  return { arrow, text: `${prefix}${changeText}${percentText} vs. ${days} days ago` };
}
