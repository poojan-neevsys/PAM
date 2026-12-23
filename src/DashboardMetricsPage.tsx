import type { CSSProperties } from 'react';
import { NoItemsMessage } from './Pager';
import { trendChartRange } from './metricTrends';
import type { DashboardBar, DashboardMetrics } from './dashboardMetrics';

// AB#PAM-11, criteria 1-2 (FR-MGT-01): one bar list. The bar length is the count as a share of the largest count in the list. The
// table carries the label and the count, so the bar is decorative (aria-hidden). Values are rendered as text (React escapes them).
function BarList({ id, caption, bars, labelHeader }: { id: string; caption: string; bars: DashboardBar[]; labelHeader: string }) {
  if (bars.length === 0) {
    return <NoItemsMessage />;
  }
  const max = bars.reduce((m, b) => Math.max(m, b.count), 0);
  return (
    <div className="table-scroll">
      <table aria-labelledby={id}>
        <caption id={id}>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{labelHeader}</th>
            <th scope="col">Count</th>
            <th scope="col">Share of the largest</th>
          </tr>
        </thead>
        <tbody>
          {bars.map((b, i) => (
            <tr key={`${b.label}-${i}`}>
              <td>{b.label}</td>
              <td>{b.count.toLocaleString('en-US')}</td>
              <td>
                <span
                  aria-hidden="true"
                  className="dm-bar"
                  style={{ width: max > 0 ? `${Math.round((b.count / max) * 100)}%` : '0%' }}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const NAVY = '#26448C';
const GREY_TEXT = '#6B6B6B';
const GRID_LINE = '#DDE3EA';
const AXIS = '#9D9D9D';
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// AB#PAM-14, U-13.3 G-MGT-14 and G-MGT-15 (AC5, AC6): the Post-Award cards and their lines, in Appian order. The marker shape and
// colour of each line are as in the Appian legend (the drawdown colours are not in the record; assumption, see the summary).
type MarkerShape = 'circle' | 'diamond' | 'square' | 'triangle';
interface PostAwardLine {
  label: string;
  // The alert type (as in the alert catalogue) whose daily counts feed this line.
  alert: string;
  shape: MarkerShape;
  color: string;
}
interface PostAwardCardDef {
  id: string;
  title: string;
  subtitle: string;
  lines: PostAwardLine[];
}

export const POST_AWARD_CARDS: PostAwardCardDef[] = [
  {
    id: 'dm-grantor-assignment-h',
    title: 'Avg Avg # Active Grants with Grantor Assignment Alerts',
    subtitle: 'Resolve GMM Grants in GS vs. MGM Grants in PAM',
    lines: [
      { label: 'No GMS Assigned', alert: 'No GMS', shape: 'circle', color: '#E83E8C' },
      { label: 'No GMO Assigned', alert: 'No GMO', shape: 'diamond', color: '#6F42C1' },
      { label: 'No PO Assigned', alert: 'No PO', shape: 'square', color: '#1F6FEB' },
      { label: 'No PAO Assigned', alert: 'No PAO', shape: 'triangle', color: '#00A88F' },
    ],
  },
  {
    id: 'dm-drawdown-h',
    title: 'Avg # Active Grants with Drawdown Alerts',
    subtitle: 'No drawdown & Full drawdrawn may need a nudge or checkpoint',
    lines: [
      // Assumption: "No Draw 180 Days" is the catalogue alert "No Draw 180+ Days".
      { label: 'No Draw 90 Days', alert: 'No Draw 90 Days', shape: 'circle', color: '#B50909' },
      { label: 'No Draw 120 Days', alert: 'No Draw 120 Days', shape: 'diamond', color: '#FFBE2E' },
      { label: 'No Draw 180 Days', alert: 'No Draw 180+ Days', shape: 'square', color: '#00BDE3' },
      { label: 'Full Draw 120 Days', alert: 'Full Draw 120 Days', shape: 'triangle', color: NAVY },
    ],
  },
  // AB#PAM-14, U-13.4 G-MGT-16 (AC1): one line, the Carryover Available alert.
  {
    id: 'dm-carryover-h',
    title: 'Avg # Active Grants with Carryover Alerts',
    subtitle: 'Discretionary Grants not closed and not last budget period with remaining funds',
    lines: [{ label: 'Carryover Available', alert: 'Carryover Available', shape: 'circle', color: '#2DA44E' }],
  },
  // AB#PAM-14, U-13.4 G-MGT-17 (AC2): the three closeout buckets named in the subtitle (Ready < 90, Period 90-365, Past Due > 365).
  {
    id: 'dm-closeout-h',
    title: 'Avg # Active Grants with Closeout Alerts',
    subtitle: 'Relative to end date in days (Ready: < 90, Period: 90-365, Past Due: > 365)',
    lines: [
      { label: 'Closeout Ready', alert: 'Closeout Ready', shape: 'circle', color: '#00A3A3' },
      { label: 'Closeout Period', alert: 'Closeout Period', shape: 'diamond', color: '#F5C518' },
      { label: 'Closeout Past Due', alert: 'Closeout Past Due', shape: 'square', color: '#B50909' },
    ],
  },
];

// AB#PAM-14, U-13.3 AC7: the month labels of the 6-month window (Management window, BR-MET-07), e.g. "Jul '26".
export function postAwardMonths(now?: Date): string[] {
  const { start, months } = trendChartRange('management', now);
  const [year, month] = start.split('-').map(Number);
  return Array.from({ length: months }, (_, i) => {
    const index = year * 12 + (month - 1) + i;
    const y = Math.floor(index / 12);
    const m = index - y * 12;
    return `${MONTH_NAMES[m]} '${String(y).slice(-2)}`;
  });
}

// One marker of a line, centred on (x, y). Shapes follow the Appian legend.
function Marker({ shape, color, x, y }: { shape: MarkerShape; color: string; x: number; y: number }) {
  if (shape === 'circle') return <circle cx={x} cy={y} r={4} fill={color} />;
  if (shape === 'diamond') {
    return <polygon points={`${x},${y - 5} ${x + 5},${y} ${x},${y + 5} ${x - 5},${y}`} fill={color} />;
  }
  if (shape === 'square') return <rect x={x - 4} y={y - 4} width={8} height={8} fill={color} />;
  return <polygon points={`${x},${y - 5} ${x + 5},${y + 4} ${x - 5},${y + 4}`} fill={color} />;
}

const CHART_W = 480;
const CHART_H = 220;
const PAD_L = 36;
const PAD_R = 16;
const PAD_T = 20;
const PAD_B = 28;

// AB#PAM-14, U-13.3 G-MGT-13 (AC4): a line chart of monthly values with a data label on every point and the legend at the bottom.
// The values are rendered as text (React escapes them).
function PostAwardChart({
  id,
  title,
  lines,
  values,
  months,
}: {
  id: string;
  title: string;
  lines: PostAwardLine[];
  values: Record<string, (number | null)[]>;
  months: string[];
}) {
  // AB#PAM-18, criterion 3: a null value is a month with no saved count, so it has no point (not drawn, not counted in the scale).
  const all = lines.flatMap((l) => (values[l.label] ?? []).filter((v): v is number => v !== null));
  const yMax = Math.max(1, ...all);
  const innerW = CHART_W - PAD_L - PAD_R;
  const innerH = CHART_H - PAD_T - PAD_B;
  const xOf = (i: number): number => (months.length <= 1 ? PAD_L + innerW / 2 : PAD_L + (i / (months.length - 1)) * innerW);
  const yOf = (v: number): number => PAD_T + innerH - (v / yMax) * innerH;
  const yTicks = [...new Set([0, Math.ceil(yMax / 2), yMax])];
  return (
    <>
      {all.length === 0 ? <p role="status">No monthly values have been recorded for these lines.</p> : null}
      <svg role="img" aria-labelledby={`${id}-title`} focusable="false" width="100%" viewBox={`0 0 ${CHART_W} ${CHART_H}`}>
        <title id={`${id}-title`}>{title}</title>
        {yTicks.map((t) => (
          <g key={`y-${t}`}>
            <line x1={PAD_L} x2={CHART_W - PAD_R} y1={yOf(t)} y2={yOf(t)} stroke={GRID_LINE} />
            <text x={PAD_L - 6} y={yOf(t)} textAnchor="end" dominantBaseline="middle" fontSize={10}>
              {t}
            </text>
          </g>
        ))}
        <line x1={PAD_L} x2={PAD_L} y1={PAD_T} y2={PAD_T + innerH} stroke={AXIS} />
        <line x1={PAD_L} x2={CHART_W - PAD_R} y1={PAD_T + innerH} y2={PAD_T + innerH} stroke={AXIS} />
        {months.map((m, i) => (
          <text key={`x-${m}`} x={xOf(i)} y={CHART_H - PAD_B + 16} textAnchor="middle" fontSize={10}>
            {m}
          </text>
        ))}
        {lines.map((line) => {
          const vals = values[line.label] ?? [];
          // Only the months with a value have a point (AB#PAM-18, criterion 3).
          const points = vals.flatMap((v, i) => (v === null ? [] : [{ i, v }]));
          return (
            <g key={line.label}>
              {points.length > 1 ? (
                <polyline
                  fill="none"
                  stroke={line.color}
                  strokeWidth={2}
                  points={points.map((p) => `${xOf(p.i)},${yOf(p.v)}`).join(' ')}
                />
              ) : null}
              {points.map((p) => (
                <g key={`${line.label}-${p.i}`}>
                  <Marker shape={line.shape} color={line.color} x={xOf(p.i)} y={yOf(p.v)} />
                  <text x={xOf(p.i)} y={yOf(p.v) - 9} textAnchor="middle" fontSize={10}>
                    {p.v.toLocaleString('en-US')}
                  </text>
                </g>
              ))}
            </g>
          );
        })}
      </svg>
      <ul
        className="chart-legend"
        style={{ listStyle: 'none', paddingLeft: 0, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 12, fontSize: 11 }}
      >
        {lines.map((line) => (
          <li key={line.label} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <svg aria-hidden="true" focusable="false" width={12} height={12} viewBox="0 0 12 12">
              <Marker shape={line.shape} color={line.color} x={6} y={6} />
            </svg>
            {line.label}
          </li>
        ))}
      </ul>
    </>
  );
}

// AB#PAM-14, U-13.3 G-MGT-13 (AC4): one white card. Bold title (13px), grey subtitle, download icon at the top right.
function PostAwardCard({
  def,
  months,
  values,
}: {
  def: PostAwardCardDef;
  months: string[];
  values: Record<string, (number | null)[]>;
}) {
  return (
    <section className="card" aria-labelledby={def.id} style={{ margin: 0, background: '#FFFFFF' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
        <div>
          <h2 id={def.id} style={{ fontSize: 13, fontWeight: 'bold', margin: 0 }}>
            {def.title}
          </h2>
          <p style={{ fontSize: 12, color: GREY_TEXT, margin: '2px 0 8px' }}>{def.subtitle}</p>
        </div>
        <span aria-hidden="true" style={{ flex: 'none', color: GREY_TEXT, lineHeight: 0 }}>
          <svg width={16} height={16} viewBox="0 0 16 16" focusable="false">
            <path d="M8 2v8m0 0L5 7m3 3 3-3M3 13h10" stroke="currentColor" strokeWidth={1.5} fill="none" />
          </svg>
        </span>
      </div>
      <PostAwardChart id={def.id} title={def.title} lines={def.lines} values={values} months={months} />
    </section>
  );
}

// AB#PAM-14, U-13.3 G-MGT-11 and G-MGT-12 (AC1, AC2): the underline tabs. The active tab is bold with a navy underline; a thin grey
// line runs under the row.
function tabStyle(active: boolean): CSSProperties {
  return {
    padding: '8px 0',
    textDecoration: 'none',
    color: active ? NAVY : '#333333',
    fontWeight: active ? 'bold' : 'normal',
    borderBottom: `3px solid ${active ? NAVY : 'transparent'}`,
    marginBottom: -1,
  };
}

// AB#PAM-11, criteria 1-2 (FR-MGT-01): the Metrics Dashboard page for super users (OGM Tech, under Management). Read-only: the Post-Award
// cards show the monthly values over the last 6 months, the tiles count PAM's grants, contacts, assignments, SF-425 reports and active
// alerts, and the lists show where they sit across offices.
// AB#PAM-14, U-13.3 AC7: postAwardValues holds one value per month (oldest first) for each card line, keyed by the line label.
export function DashboardMetricsPage({
  metrics,
  postAwardValues = {},
  now,
}: {
  metrics: DashboardMetrics;
  postAwardValues?: Record<string, (number | null)[]>;
  now?: Date;
}) {
  const months = postAwardMonths(now);
  return (
    <main aria-labelledby="dm-page-h">
      <h1 id="dm-page-h">Metrics Dashboard</h1>
      <nav aria-label="Metrics Dashboard views" style={{ display: 'flex', gap: 24, borderBottom: `1px solid ${GRID_LINE}`, marginBottom: 16 }}>
        <a href="/dashboard-metrics" aria-current="page" style={tabStyle(true)}>
          Post-Award Metrics
        </a>
        <a href="/user-metrics" style={tabStyle(false)}>
          User Metrics
        </a>
      </nav>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16, marginBottom: 16 }}>
        {POST_AWARD_CARDS.map((def) => (
          <PostAwardCard key={def.id} def={def} months={months} values={postAwardValues} />
        ))}
      </div>
      <section className="card" aria-labelledby="dm-tiles-h">
        <h2 id="dm-tiles-h">PAM totals</h2>
        <ul className="report-tiles">
          {metrics.tiles.map((t) => (
            <li key={t.key}>
              <span className="tile-count">{t.count.toLocaleString('en-US')}</span>
              {t.label}
            </li>
          ))}
        </ul>
      </section>
      <section className="card" aria-labelledby="dm-offices-h">
        <h2 id="dm-offices-h">Grants by program office</h2>
        <BarList
          id="dm-offices-caption"
          caption="Grants by program office, largest first"
          bars={metrics.grantsByProgramOffice}
          labelHeader="Program office"
        />
      </section>
      <section className="card" aria-labelledby="dm-alerts-h">
        <h2 id="dm-alerts-h">Active alerts by type</h2>
        <BarList
          id="dm-alerts-caption"
          caption="Active alerts by type, largest first"
          bars={metrics.alertsByType}
          labelHeader="Alert type"
        />
      </section>
    </main>
  );
}
