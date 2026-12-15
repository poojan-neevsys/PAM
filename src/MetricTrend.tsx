import { metricTrend, trendChartPeriodLabel } from './metricTrends';
import type { TrendChartAudience } from './metricTrends';

// AB#ST-005, criteria 1-3: the trend line of a count tile. The text is rendered as React text (escaped).
export function MetricTrendLine({ today, earlier, days }: { today: number; earlier: number; days: number }) {
  return <p className="metric-trend">{metricTrend(today, earlier, days).text}</p>;
}

// AB#ST-039, criteria 1-2 (BR-MET-07): the period a trend chart covers. Report charts show 3 months, Management charts 6 months.
export function TrendChartPeriod({ audience, now }: { audience: TrendChartAudience; now?: Date }) {
  return <p className="chart-note">{`Period shown: ${trendChartPeriodLabel(audience, now)}`}</p>;
}
