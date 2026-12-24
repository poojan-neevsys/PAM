import { metricTrend, trendChartPeriodLabel } from './metricTrends';
import type { TrendChartAudience } from './metricTrends';

// AB#ST-005, criteria 1-3: the trend line of a count tile. The text is rendered as React text (escaped).
// AB#ST-009, criterion 1 (00-shared.md, Metric tile): the third tile line is 9px italic #9B9C9B.
// AB#R-49, criterion 2 (AC2, AC3): no trend line when earlier is null (no count saved for that day); the line uses the FR-GEN-05 format.
export function MetricTrendLine({ today, earlier, days }: { today: number; earlier: number | null; days: number }) {
  const trend = metricTrend(today, earlier, days);
  if (trend === null) return null;
  return <p className="metric-trend" style={{ margin: 0, fontSize: 9, fontStyle: 'italic', color: '#9B9C9B' }}>{trend.text}</p>;
}

// AB#ST-039, criteria 1-2 (BR-MET-07): the period a trend chart covers. Report charts show 3 months, Management charts 6 months.
export function TrendChartPeriod({ audience, now }: { audience: TrendChartAudience; now?: Date }) {
  return <p className="chart-note">{`Period shown: ${trendChartPeriodLabel(audience, now)}`}</p>;
}
