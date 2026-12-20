import { MetricTrendLine } from './MetricTrend';
import { TREND_DAYS_DEFAULT } from './metricTrends';
import { countLevelLabel } from './grantMetricTiles';
import type { CountLevel, GrantMetricTileData } from './grantMetricTiles';
import { MetricTile } from './gridControls';

// AB#ST-037, criterion 1 (BR-MET-03): the level each Drawdown and SF-425 tile counts at.
const TILE_LEVEL: Record<string, CountLevel> = { drawdown: 'grant', sf425: 'grant' };

// AB#ST-008, criteria 1-2 (FR-GRT-01, FR-GEN-05): the Grants page metric tiles. Each alert tile shows its 30-day trend.
// AB#PAM-12 (U-08a), criterion 1: the five tiles share the full width evenly (five equal columns, no auto-fill).
// AB#PAM-12 (U-08a), criterion 2: the trend line sits directly under the number; the count level line follows it.
export function GrantMetricTiles({ tiles }: { tiles: GrantMetricTileData }) {
  return (
    <section aria-label="Grant metrics">
      <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 12, listStyle: 'none', padding: 0, margin: 0 }}>
        <MetricTile label="Total Active Grants" value={tiles.total} />
        {tiles.alerts.map((t) => (
          // AB#ST-026, criterion 1: the alert tiles are the shared MetricTile.
          <MetricTile key={t.key} label={t.label} value={t.today}>
            <MetricTrendLine today={t.today} earlier={t.earlier} days={TREND_DAYS_DEFAULT} />
            {/* AB#ST-037, criterion 1: the Drawdown and SF-425 tiles state their count level. */}
            {TILE_LEVEL[t.key] && <p>{countLevelLabel(TILE_LEVEL[t.key])}</p>}
          </MetricTile>
        ))}
      </ul>
    </section>
  );
}
