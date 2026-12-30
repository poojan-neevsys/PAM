import { MetricTrendLine } from './MetricTrend';
import type { GrantMetricTileData } from './grantMetricTiles';
import { MetricTile } from './gridControls';

// AB#ST-008, criteria 1-2 (FR-GRT-01, FR-GEN-05): the Grants page metric tiles. Each alert tile shows its 30-day trend.
// AB#PAM-12 (U-08a), criterion 1: the five tiles share the full width evenly (five equal columns, no auto-fill).
// AB#PAM-12 (U-08a), criterion 2: the trend line sits directly under the number.
// AB#PAM-14, U-08.1 G-GRT-03 (AC3): the five tiles sit inside one white card; each tile keeps its thin grey border.
// AB#PAM-14, U-08.1 G-GRT-04 (AC4): no "Level: Grant" line in any tile.
// AB#R-49, criterion 1 (AC1): a tile count with thousands separators, e.g. 16,625.
const formatTileCount = (n: number): string => n.toLocaleString('en-US');

export function GrantMetricTiles({ tiles }: { tiles: GrantMetricTileData }) {
  return (
    <section aria-label="Grant metrics" className="card">
      <style>{'.grant-metric-tiles>li.card{margin-bottom:0}'}</style>
      <ul className="grant-metric-tiles" style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 12, listStyle: 'none', padding: 0, margin: 0 }}>
        <MetricTile label="Total Active Grants" value={formatTileCount(tiles.total)} />
        {tiles.alerts.map((t) => (
          // AB#ST-026, criterion 1: the alert tiles are the shared MetricTile.
          // AB#R-49, criterion 1 (AC1): the numbers show thousands separators (16,188).
          <MetricTile key={t.key} label={t.label} value={formatTileCount(t.today)}>
            {/* AB#R-77, criterion 2: the days in the text are the real age of the earlier count used. */}
            <MetricTrendLine today={t.today} earlier={t.earlier} days={t.earlierDays} />
          </MetricTile>
        ))}
      </ul>
    </section>
  );
}
