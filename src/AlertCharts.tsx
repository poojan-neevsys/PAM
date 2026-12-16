import type { ReactNode } from 'react';
import { chartColor } from './chartPalette';

// AB#ST-010, criterion 1: the palette and colour rules live in chartPalette.ts; re-exported here for existing importers.
export { CHART_PALETTE } from './chartPalette';

// AB#ST-006, MSG-06 and criterion 4: the note shown under the charts.
export const CHART_NOTE = 'Hover over the data visualizations to view tooltips containing labels and their associated values.';

export interface ChartItem {
  label: string;
  value: number;
  // AB#ST-006, criteria 2-3: the grid filtered to this alert, or the filter cleared when it is already applied.
  // AB#ST-025, criterion 1: a report chart can leave href out; its segments and legend then show no link.
  href?: string;
  selected?: boolean;
}

const DONUT_R = 60;
const DONUT_STROKE = 24;
const DONUT_C = 2 * Math.PI * DONUT_R;
const BAR_ROW = 24;
const BAR_LABEL_W = 200;
const BAR_MAX_W = 160;

// AB#ST-006, criterion 1: the tooltip and the legend show the same label and value.
const tipText = (i: ChartItem): string => `${i.label}: ${i.value}`;

// AB#ST-006, criteria 2-3: a segment or bar is a filter link when the item has an href; otherwise it is a plain group.
function ChartLink({ item, children }: { item: ChartItem; children: ReactNode }) {
  if (item.href === undefined) return <g>{children}</g>;
  return (
    <a href={item.href} tabIndex={-1} aria-current={item.selected ? 'true' : undefined}>
      {children}
    </a>
  );
}

// AB#ST-006, criterion 1: a page can show more than one chart; the title and the id prefix tell them apart (defaults as before).
export function AlertCharts({ items, title = 'Alert Charts', idPrefix = 'ch' }: { items: ChartItem[]; title?: string; idPrefix?: string }) {
  const total = items.reduce((sum, i) => sum + i.value, 0);
  const max = items.reduce((m, i) => Math.max(m, i.value), 0);
  const colorOf = (index: number): string => chartColor(items[index].label, index);

  // Donut: one ring segment per item with a value, drawn as a dashed stroke around the circle.
  const donut: ReactNode[] = [];
  let offset = 0;
  items.forEach((item, index) => {
    if (item.value <= 0 || total <= 0) return;
    const len = (item.value / total) * DONUT_C;
    donut.push(
      <ChartLink key={item.label} item={item}>
        <circle
          cx={80}
          cy={80}
          r={DONUT_R}
          fill="none"
          stroke={colorOf(index)}
          strokeWidth={DONUT_STROKE}
          strokeDasharray={`${len} ${DONUT_C - len}`}
          strokeDashoffset={-offset}
          transform="rotate(-90 80 80)"
        >
          <title>{tipText(item)}</title>
        </circle>
      </ChartLink>
    );
    offset += len;
  });

  // Bar: one horizontal bar per item, scaled to the largest value.
  const bars = items.map((item, index) => {
    const y = index * BAR_ROW;
    const w = max > 0 ? (item.value / max) * BAR_MAX_W : 0;
    return (
      <ChartLink key={item.label} item={item}>
        <text x={0} y={y + 16} fontSize={12}>
          <title>{tipText(item)}</title>
          {item.label}
        </text>
        <rect x={BAR_LABEL_W} y={y + 4} width={w} height={16} fill={colorOf(index)}>
          <title>{tipText(item)}</title>
        </rect>
        <text x={BAR_LABEL_W + BAR_MAX_W + 8} y={y + 16} fontSize={12}>{item.value}</text>
      </ChartLink>
    );
  });

  return (
    <section className="card" aria-labelledby={`${idPrefix}-h`}>
      <h2 id={`${idPrefix}-h`}>{title}</h2>
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>
        <svg aria-hidden="true" focusable="false" width={160} height={160} viewBox="0 0 160 160">{donut}</svg>
        <svg
          aria-hidden="true"
          focusable="false"
          width={BAR_LABEL_W + BAR_MAX_W + 40}
          height={items.length * BAR_ROW}
          viewBox={`0 0 ${BAR_LABEL_W + BAR_MAX_W + 40} ${items.length * BAR_ROW}`}
        >
          {bars}
        </svg>
      </div>
      {/* The legend carries the same label and value as the tooltips and gives keyboard users the filter links. */}
      <ul className="chart-legend" style={{ listStyle: 'none', paddingLeft: 0, fontSize: 10 }}>
        {items.map((item, index) => (
          <li key={item.label}>
            <span aria-hidden="true" style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: colorOf(index), marginRight: 6 }} />
            {item.href === undefined ? (
              <span>{tipText(item)}</span>
            ) : (
              <a href={item.href} aria-current={item.selected ? 'true' : undefined}>{tipText(item)}</a>
            )}
            {item.selected && <span> (filtered; select again to clear)</span>}
          </li>
        ))}
      </ul>
      <p className="chart-note">{CHART_NOTE}</p>
    </section>
  );
}
