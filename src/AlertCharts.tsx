import type { ReactNode } from 'react';
import { chartColor } from './chartPalette';

// AB#ST-010, criterion 1: the palette and colour rules live in chartPalette.ts; re-exported here for existing importers.
export { CHART_PALETTE } from './chartPalette';

// AB#ST-006, MSG-06 and criterion 4: the note shown under the charts. AB#PAM-14, U-04 AC17: report charts no longer show it.
export const CHART_NOTE = 'Hover over the data visualizations to view tooltips containing labels and their associated values.';

export interface ChartItem {
  label: string;
  value: number;
  // AB#ST-006, criteria 2-3: the grid filtered to this alert, or the filter cleared when it is already applied.
  // AB#ST-025, criterion 1: a report chart can leave href out; its segments and labels then show no link.
  href?: string;
  selected?: boolean;
}

const DONUT_R = 60;
const DONUT_STROKE = 24;
const DONUT_C = 2 * Math.PI * DONUT_R;
// AB#PAM-14, U-04 G-RPT-09 (AC17, AC18): donut only, with leader-line labels in a column to the right.
const DONUT_CX = 90;
const LABEL_X = 200;
const LABEL_ROW = 18;
const LABEL_TOP = 24;
const SVG_W = 360;

// AB#ST-006, criterion 1: the tooltip shows the same label and value as the label.
const tipText = (i: ChartItem): string => `${i.label}: ${i.value}`;

// AB#ST-006, criteria 2-3: a segment or label is a filter link when the item has an href; otherwise it is a plain group.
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
  const colorOf = (index: number): string => chartColor(items[index].label, index);
  const height = Math.max(160, LABEL_TOP + items.length * LABEL_ROW + 12);
  const cy = height / 2;
  const outerR = DONUT_R + DONUT_STROKE / 2;

  // Donut: one ring segment per item with a value, drawn as a dashed stroke around the circle; a leader line joins each
  // segment to its label.
  const donut: ReactNode[] = [];
  const leaders: ReactNode[] = [];
  let offset = 0;
  items.forEach((item, index) => {
    if (item.value <= 0 || total <= 0) return;
    const len = (item.value / total) * DONUT_C;
    donut.push(
      <ChartLink key={`seg-${item.label}`} item={item}>
        <circle
          cx={DONUT_CX}
          cy={cy}
          r={DONUT_R}
          fill="none"
          stroke={colorOf(index)}
          strokeWidth={DONUT_STROKE}
          strokeDasharray={`${len} ${DONUT_C - len}`}
          strokeDashoffset={-offset}
          transform={`rotate(-90 ${DONUT_CX} ${cy})`}
        >
          <title>{tipText(item)}</title>
        </circle>
      </ChartLink>
    );
    // The leader starts at the middle of the segment on the outer edge, measured clockwise from 12 o'clock.
    const angle = ((offset + len / 2) / DONUT_C) * 2 * Math.PI;
    const sx = DONUT_CX + outerR * Math.sin(angle);
    const sy = cy - outerR * Math.cos(angle);
    const ly = LABEL_TOP + index * LABEL_ROW;
    leaders.push(
      <line key={`lead-${item.label}`} x1={sx} y1={sy} x2={LABEL_X - 4} y2={ly - 3} stroke={colorOf(index)} strokeWidth={1} />
    );
    offset += len;
  });

  // Labels: bold label, then the count after it (9px), one row per item.
  const labels = items.map((item, index) => {
    const ly = LABEL_TOP + index * LABEL_ROW;
    return (
      <ChartLink key={`lbl-${item.label}`} item={item}>
        <text x={LABEL_X} y={ly} fontSize={9}>
          <title>{tipText(item)}</title>
          <tspan fontWeight="bold">{item.label}</tspan>
          {` ${Number(item.value).toLocaleString('en-US')}`}
        </text>
      </ChartLink>
    );
  });

  return (
    <section className="card" aria-labelledby={`${idPrefix}-h`}>
      <h2 id={`${idPrefix}-h`}>{title}</h2>
      <svg aria-hidden="true" focusable="false" width={SVG_W} height={height} viewBox={`0 0 ${SVG_W} ${height}`}>
        {donut}
        {leaders}
        {labels}
      </svg>
      {/* The labels carry the same label and value as the tooltips; keyboard users get the filter links here, not on screen. */}
      <ul className="visually-hidden">
        {items.map((item) => (
          <li key={item.label}>
            {item.href === undefined ? (
              <span>{tipText(item)}</span>
            ) : (
              <a href={item.href} aria-current={item.selected ? 'true' : undefined}>{tipText(item)}</a>
            )}
            {item.selected && <span> (filtered; select again to clear)</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}
