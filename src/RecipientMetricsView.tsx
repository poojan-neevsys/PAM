import type { CSSProperties, ReactNode } from 'react';
import { NoItemsMessage } from './Pager';
import { ChartInfoNote } from './AlertCharts';
import { CHART_PALETTE, GREY } from './chartPalette';
import { BUSINESS_TYPE_NOT_RECORDED, RECIPIENT_METRICS_NOTE, UEI_STATUS_LEGEND_LABELS } from './recipientMetrics';
import type { MetricCount, RecipientMetricsData, UeiExpirationStatus } from './recipientMetrics';

// AB#PAM-14, U-08.4 G-REC-04 (AC3, 08-09-recipients.md): the UEI donut colours by status (120 days dark green, 60 light green,
// 30 teal, Expired blue).
const UEI_COLORS: Record<UeiExpirationStatus, string> = {
  'Expiring 120 Days': '#507847',
  'Expiring 60 Days': '#82C272',
  'Expiring 30 Days': '#00A88F',
  Expired: '#0087AC',
};
const DONUT_R = 60;
const DONUT_STROKE = 24;
const DONUT_C = 2 * Math.PI * DONUT_R;

// AB#PAM-12, criterion 1 (00-shared.md Metric tile): white box, 1px border, no radius, 10px padding, 84px minimum height.
const TILE_STYLE: CSSProperties = {
  background: 'var(--card-bg)',
  border: '1px solid var(--border)',
  borderRadius: 0,
  padding: 10,
  minHeight: 84,
  margin: 0,
};
const TILE_LABEL_STYLE: CSSProperties = { margin: 0, fontSize: 11, color: 'var(--text-muted)' };
const TILE_VALUE_STYLE: CSSProperties = { margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--brand)' };

// AB#PAM-12, criterion 2 (00-shared.md Charts): the donut with its legend to the right, 10px legend text.
const LEGEND_STYLE: CSSProperties = { listStyle: 'none', margin: 0, padding: 0, fontSize: 10, flex: 1, minWidth: 0 };

// AB#PAM-14, U-08.4 G-REC-06 (AC5): where a donut segment or legend line goes (the grid filtered by it) and whether it is the one applied.
export interface DonutLink {
  href: string;
  active: boolean;
}

// AB#ST-023, criterion 1 (FR-REC-01): one donut chart with counts. The legend and the segment tooltips carry the same label and count.
// AB#PAM-12, criterion 2: a donut with one value is drawn as a full ring, so it renders the same as a donut with many values.
// AB#PAM-14, U-08.4 (G-REC-04, G-REC-05, G-REC-06): optional colour by value, legend label by value, a link per segment and legend line.
function CountDonut({
  id, title, items, colorOf, legendLabelOf, linkOf, uppercaseLegend = true,
}: {
  id: string;
  title: string;
  items: MetricCount[];
  colorOf: (label: string) => string;
  legendLabelOf?: (label: string) => string;
  linkOf?: (label: string) => DonutLink;
  uppercaseLegend?: boolean;
}) {
  const total = items.reduce((sum, i) => sum + i.count, 0);
  const shownLabel = (label: string) => (legendLabelOf ? legendLabelOf(label) : label);
  const segments: ReactNode[] = [];
  let offset = 0;
  items.forEach((item) => {
    if (item.count <= 0 || total <= 0) return;
    const color = colorOf(item.label);
    // AB#PAM-24, R-79 criterion 2: the tooltip shows the same "Label (count)" as the legend.
    const tip = <title>{`${shownLabel(item.label)} (${item.count.toLocaleString('en-US')})`}</title>;
    const full = item.count === total;
    const len = full ? DONUT_C : (item.count / total) * DONUT_C;
    // A value that is the whole total is drawn as a full ring (no dash pattern).
    const ringProps = full
      ? {}
      : { strokeDasharray: `${len} ${DONUT_C - len}`, strokeDashoffset: -offset, transform: 'rotate(-90 80 80)' };
    const ring = (
      <circle key={item.label} cx={80} cy={80} r={DONUT_R} fill="none" stroke={color} strokeWidth={DONUT_STROKE} {...ringProps}>
        {tip}
      </circle>
    );
    const link = linkOf?.(item.label);
    segments.push(
      link ? (
        <a key={item.label} href={link.href} aria-current={link.active ? 'true' : undefined}>
          {ring}
        </a>
      ) : (
        ring
      )
    );
    offset += len;
  });
  return (
    <section className="card" aria-labelledby={`${id}-title`} style={{ margin: 0, minWidth: 0 }}>
      <h2 id={`${id}-title`}>{title}</h2>
      {total === 0 ? (
        <NoItemsMessage />
      ) : (
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <svg aria-hidden="true" focusable="false" width={140} height={140} viewBox="0 0 160 160" style={{ flex: 'none' }}>
            {segments}
          </svg>
          <ul className="chart-legend" style={LEGEND_STYLE}>
            {items.map((item) => {
              const text = `${shownLabel(item.label)} (${item.count.toLocaleString('en-US')})`;
              const link = linkOf?.(item.label);
              return (
                <li
                  key={item.label}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                    margin: '4px 0',
                    textTransform: uppercaseLegend ? 'uppercase' : 'none',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{ display: 'inline-block', flex: 'none', width: 10, height: 10, borderRadius: '50%', background: colorOf(item.label) }}
                  />
                  {link ? (
                    <a
                      href={link.href}
                      aria-current={link.active ? 'true' : undefined}
                      style={{ color: 'var(--text)', textDecoration: link.active ? 'underline' : 'none' }}
                    >
                      {text}
                    </a>
                  ) : (
                    text
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

// AB#ST-023, criteria 1-2 (FR-REC-01, MSG-04, FR-GEN-06): the metric tiles and the two donut cards above the Recipients grid.
// AB#PAM-12, criterion 1 (00-shared.md Page shell, Recipients): no extra heading; one info line under the page title.
// AB#PAM-12, criterion 2: the two tiles share the full width, and the two donut cards sit side by side.
// AB#PAM-14, U-08.4 G-REC-02 (AC2): the two tiles sit in one white card strip; the donut cards are separate white cards.
export function RecipientMetricsPanel({
  metrics, ueiLinkOf,
}: {
  metrics: RecipientMetricsData;
  // AB#PAM-14, U-08.4 G-REC-06 (AC5): the link of a UEI donut segment and legend line (set by the Recipients grid).
  ueiLinkOf?: (status: UeiExpirationStatus) => DonutLink;
}) {
  // Each business type takes the next colour of the shared palette (seven colours, seven types); "Not recorded" is grey.
  const types = metrics.businessTypes.map((t) => t.label).filter((label) => label !== BUSINESS_TYPE_NOT_RECORDED);
  const typeColor = (label: string) =>
    label === BUSINESS_TYPE_NOT_RECORDED ? GREY : CHART_PALETTE[types.indexOf(label) % CHART_PALETTE.length];
  return (
    <section aria-label="Recipient metrics">
      {/* AB#ST-023, ST-023-AC2 / MSG-04 and FR-GEN-06: the fine print and the hover note, shown once. */}
      <p className="chart-note" style={{ margin: '0 0 12px', fontSize: 10 }}>
        <span aria-hidden="true" style={{ color: 'var(--brand)', marginRight: 6 }}>&#9432;</span>
        {/* AB#PAM-14, U-04 AC17: the hover note is not shown on report charts. */}
        {RECIPIENT_METRICS_NOTE}
      </p>
      {/* AB#PAM-24, R-79 criterion 3 (AC3): the info icon and the hover sentence under the title. */}
      <ChartInfoNote />
      <div className="card" style={{ margin: '0 0 12px' }}>
        <ul style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 12, listStyle: 'none', padding: 0, margin: 0 }}>
          <li style={TILE_STYLE}>
            <p style={TILE_LABEL_STYLE}>Total Recipients</p>
            <p style={TILE_VALUE_STYLE}>{/* AB#PAM-14, U-04 G-REC-03 (AC14): thousands separator. */}{Number(metrics.total).toLocaleString('en-US')}</p>
          </li>
          <li style={TILE_STYLE}>
            <p style={TILE_LABEL_STYLE}>Average Grants per Recipient</p>
            <p style={TILE_VALUE_STYLE}>{Math.round(metrics.averageGrants).toLocaleString('en-US')}</p>
          </li>
        </ul>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 360px), 1fr))', gap: 12, alignItems: 'start' }}>
        <CountDonut id="recipient-business-type" title="Business Type Breakdown" items={metrics.businessTypes} colorOf={typeColor} />
        <CountDonut
          id="recipient-uei-status"
          title="UEI Expiration Status Breakdown"
          items={metrics.ueiStatuses}
          colorOf={(label) => UEI_COLORS[label as UeiExpirationStatus]}
          legendLabelOf={(label) => (UEI_STATUS_LEGEND_LABELS as Record<string, string | undefined>)[label] ?? label}
          linkOf={ueiLinkOf ? (label) => ueiLinkOf(label as UeiExpirationStatus) : undefined}
          uppercaseLegend={false}
        />
      </div>
    </section>
  );
}
