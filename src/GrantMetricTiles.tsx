import { MetricTrendLine } from './MetricTrend';
import { TREND_DAYS_DEFAULT } from './metricTrends';
import type { GrantMetricTileData } from './grantMetricTiles';

// AB#ST-008, criteria 1-2 (FR-GRT-01, FR-GEN-05): the Grants page metric tiles. Each alert tile shows its 30-day trend.
export function GrantMetricTiles({ tiles }: { tiles: GrantMetricTileData }) {
  return (
    <section aria-label="Grant metrics">
      <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12, listStyle: 'none', padding: 0 }}>
        <li className="card">
          <p>Total Active Grants</p>
          <p><strong>{tiles.total}</strong></p>
        </li>
        {tiles.alerts.map((t) => (
          <li key={t.key} className="card">
            <p>{t.label}</p>
            <p><strong>{t.today}</strong></p>
            <MetricTrendLine today={t.today} earlier={t.earlier} days={TREND_DAYS_DEFAULT} />
          </li>
        ))}
      </ul>
    </section>
  );
}
