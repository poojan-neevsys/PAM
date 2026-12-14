import { metricTrend } from './metricTrends';

// AB#ST-005, criteria 1-3: the trend line of a count tile. The text is rendered as React text (escaped).
export function MetricTrendLine({ today, earlier, days }: { today: number; earlier: number; days: number }) {
  return <p className="metric-trend">{metricTrend(today, earlier, days).text}</p>;
}
