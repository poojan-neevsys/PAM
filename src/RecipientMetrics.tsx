import type { ReactNode } from 'react';
import { CHART_NOTE } from './AlertCharts';
import { NoItemsMessage } from './Pager';
import { RECIPIENT_METRICS_NOTE } from './recipientMetrics';
import type { MetricCount, RecipientMetricsData } from './recipientMetrics';

const COLORS = ['#1f6feb', '#2da44e', '#d29922', '#cf222e', '#8250df', '#0969da', '#bf3989'];
const DONUT_R = 60;
const DONUT_STROKE = 24;
const DONUT_C = 2 * Math.PI * DONUT_R;

// AB#ST-023, criterion 1 (FR-REC-01): one donut chart with counts. The legend and the segment tooltips carry the same label and count.
function CountDonut({ id, title, items }: { id: string; title: string; items: MetricCount[] }) {
  const total = items.reduce((sum, i) => sum + i.count, 0);
  const segments: ReactNode[] = [];
  let offset = 0;
  items.forEach((item, index) => {
    if (item.count <= 0 || total <= 0) return;
    const len = (item.count / total) * DONUT_C;
    segments.push(
      <circle
        key={item.label}
        cx={80}
        cy={80}
        r={DONUT_R}
        fill="none"
        stroke={COLORS[index % COLORS.length]}
        strokeWidth={DONUT_STROKE}
        strokeDasharray={`${len} ${DONUT_C - len}`}
        strokeDashoffset={-offset}
        transform="rotate(-90 80 80)"
      >
        <title>{`${item.label}: ${item.count}`}</title>
      </circle>
    );
    offset += len;
  });
  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <h3 id={`${id}-title`}>{title}</h3>
      {total === 0 ? (
        <NoItemsMessage />
      ) : (
        <>
          <svg aria-hidden="true" focusable="false" width={160} height={160} viewBox="0 0 160 160">{segments}</svg>
          <ul className="chart-legend" style={{ listStyle: 'none', paddingLeft: 0 }}>
            {items.map((item, index) => (
              <li key={item.label}>
                <span aria-hidden="true" style={{ display: 'inline-block', width: 12, height: 12, background: COLORS[index % COLORS.length], marginRight: 6 }} />
                {`${item.label}: ${item.count}`}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

// AB#ST-023, criteria 1-2 (FR-REC-01, MSG-04, FR-GEN-06): the metric tiles and charts above the Recipients grid.
export function RecipientMetricsPanel({ metrics }: { metrics: RecipientMetricsData }) {
  return (
    <section aria-labelledby="recipient-metrics-title">
      <h2 id="recipient-metrics-title">Recipient Metrics</h2>
      <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12, listStyle: 'none', padding: 0 }}>
        <li className="card">
          <p>Total Recipients</p>
          <p><strong>{metrics.total}</strong></p>
        </li>
        <li className="card">
          <p>Average Grants per Recipient</p>
          <p><strong>{metrics.averageGrants}</strong></p>
        </li>
      </ul>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <CountDonut id="recipient-business-type" title="Business Type Breakdown" items={metrics.businessTypes} />
        <CountDonut id="recipient-uei-status" title="UEI Expiration Status Breakdown" items={metrics.ueiStatuses} />
      </div>
      {/* AB#ST-023, ST-023-AC2 / MSG-04: the fine print, and the hover note of the charts (FR-GEN-06). */}
      <p role="status" className="chart-note">{RECIPIENT_METRICS_NOTE}</p>
      <p className="chart-note">{CHART_NOTE}</p>
    </section>
  );
}
