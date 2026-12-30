import type { ReactNode } from 'react';
import { chartColor } from './chartPalette';

// AB#ST-010, criterion 1: the palette and colour rules live in chartPalette.ts; re-exported here for existing importers.
export { CHART_PALETTE } from './chartPalette';

// AB#ST-006, MSG-06 and criterion 4: the note shown under the charts. AB#PAM-14, U-04 AC17: report charts no longer show it.
// AB#PAM-24, R-79 criterion 3: the note is shown again under the title of the Recipients and Amendment Alerts pages (ChartInfoNote).
export const CHART_NOTE = 'Hover over the data visualizations to view tooltips containing labels and their associated values.';

export interface ChartItem {
  label: string;
  value: number;
  // AB#ST-006, criteria 2-3: the grid filtered to this alert, or the filter cleared when it is already applied.
  // AB#ST-025, criterion 1: a report chart can leave href out; its segments and labels then show no link.
  href?: string;
  selected?: boolean;
}

// AB#PAM-24, R-79 criteria 1-2: the donut sits on the left and its labels in a list on the right (no leader lines).
const DONUT_SIZE = 140;
const DONUT_R = 52;
const DONUT_STROKE = 20;
const DONUT_C = 2 * Math.PI * DONUT_R;
const DONUT_CENTER = DONUT_SIZE / 2;

// AB#PAM-24, R-79 criterion 1: the count with thousands separators, as shown in the list, the tooltip and the hidden table.
const countText = (value: number): string => Number(value).toLocaleString('en-US');

// AB#PAM-24, R-79 criterion 2: the tooltip shows the same label and count as the list ("Label (count)").
const tipText = (i: ChartItem): string => `${i.label} (${countText(i.value)})`;

// AB#ST-006, criteria 2-3: a segment or label is a filter link when the item has an href; otherwise it is a plain group.
function ChartLink({ item, children }: { item: ChartItem; children: ReactNode }) {
  if (item.href === undefined) return <g>{children}</g>;
  return (
    <a href={item.href} tabIndex={-1} aria-current={item.selected ? 'true' : undefined}>
      {children}
    </a>
  );
}

// AB#PAM-24, R-79 criterion 3: the info icon and the hover sentence under the title of a page.
export function ChartInfoNote() {
  return (
    <p className="chart-info-note" style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '4px 0 12px', fontSize: 12, color: '#6B6B6B' }}>
      <svg aria-hidden="true" focusable="false" width="14" height="14" viewBox="0 0 16 16" style={{ flex: 'none' }}>
        <circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <rect x="7.25" y="7" width="1.5" height="5" fill="currentColor" />
        <rect x="7.25" y="4" width="1.5" height="1.5" fill="currentColor" />
      </svg>
      <span>{CHART_NOTE}</span>
    </p>
  );
}

// AB#ST-006, criterion 1: a page can show more than one chart; the title and the id prefix tell them apart (defaults as before).
export function AlertCharts({ items, title = 'Alert Charts', idPrefix = 'ch' }: { items: ChartItem[]; title?: string; idPrefix?: string }) {
  const total = items.reduce((sum, i) => sum + i.value, 0);
  const colorOf = (index: number): string => chartColor(items[index].label, index);

  // Donut: one ring segment per item with a value, drawn as a dashed stroke around the circle; the segment's tooltip shows its label and count.
  let offset = 0;
  const donut: ReactNode[] = [];
  items.forEach((item, index) => {
    if (item.value <= 0 || total <= 0) return;
    const len = (item.value / total) * DONUT_C;
    donut.push(
      <ChartLink key={`seg-${item.label}-${index}`} item={item}>
        <circle
          cx={DONUT_CENTER}
          cy={DONUT_CENTER}
          r={DONUT_R}
          fill="none"
          stroke={colorOf(index)}
          strokeWidth={DONUT_STROKE}
          strokeDasharray={`${len} ${DONUT_C - len}`}
          strokeDashoffset={-offset}
          transform={`rotate(-90 ${DONUT_CENTER} ${DONUT_CENTER})`}
        >
          <title>{tipText(item)}</title>
        </circle>
      </ChartLink>
    );
    offset += len;
  });

  return (
    <section className="card" aria-labelledby={`${idPrefix}-h`}>
      <h2 id={`${idPrefix}-h`}>{title}</h2>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16 }}>
        <svg aria-hidden="true" focusable="false" width={DONUT_SIZE} height={DONUT_SIZE} viewBox={`0 0 ${DONUT_SIZE} ${DONUT_SIZE}`} style={{ flex: 'none' }}>
          {donut}
        </svg>
        {/* AB#PAM-24, R-79 criteria 1-2: a color dot, then "Label (count)" per item; a long label wraps onto a second line.
            Same style as the Source System Breakdown on Contacts By Contact. */}
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, flex: '1 1 120px', minWidth: 0, fontSize: '11px' }}>
          {items.map((item, index) => (
            <li key={`lbl-${item.label}-${index}`} style={{ display: 'flex', alignItems: 'flex-start', gap: '6px', marginBottom: '4px' }}>
              <span
                aria-hidden="true"
                style={{ flex: 'none', width: '9px', height: '9px', marginTop: '3px', borderRadius: '50%', background: colorOf(index) }}
              />
              <span style={{ overflowWrap: 'anywhere' }}>
                {item.href === undefined ? (
                  tipText(item)
                ) : (
                  <a href={item.href} tabIndex={-1} aria-current={item.selected ? 'true' : undefined}>{tipText(item)}</a>
                )}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {/* AB#PAM-24, R-79 criterion 4: a hidden table with the same labels and counts for screen readers; keyboard users get the filter links here. */}
      <table className="visually-hidden">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Label</th>
            <th scope="col">Count</th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, index) => (
            <tr key={`row-${item.label}-${index}`}>
              <td>
                {item.href === undefined ? (
                  item.label
                ) : (
                  <a href={item.href} aria-current={item.selected ? 'true' : undefined}>{item.label}</a>
                )}
                {item.selected && <span> (filtered; select again to clear)</span>}
              </td>
              <td>{countText(item.value)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
