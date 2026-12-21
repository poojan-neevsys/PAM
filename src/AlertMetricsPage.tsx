import { chartColor } from './chartPalette';
import { TrendChartPeriod } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { FilterDateRange, GridFilterSelect } from './gridControls';
import { NO_REPORT_CONTROLS, ReportFilterForm } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import type { AlertMetricFilters, AlertMetricRow, AlertMetricSeries } from './alertMetrics';

// AB#ST-001, criterion 2 (U-13.1, AC2): the grid date as M/D/YYYY (12/2/2026), from the stored yyyy-mm-dd day.
function dateLabel(date: string): string {
  const [year, month, day] = date.split('-').map(Number);
  return `${month}/${day}/${year}`;
}

const CHART_W = 720;
const CHART_H = 260;
const PAD_L = 56; // room for the count scale and its labels
const PAD_R = 16;
const PAD_T = 16;
const PAD_B = 44; // room for the date scale and its labels

// AB#ST-001, criterion 1: a line per alert type with its daily count over the 6-month window. The chart has a date scale (the first,
// middle and last day of the window) and a count scale (0, half of the highest count, and the highest count). Values are numbers and
// labels are rendered as text (React escapes them).
function AlertMetricTrendChart({ series, days }: { series: AlertMetricSeries[]; days: string[] }) {
  if (series.length === 0 || days.length === 0) {
    return <p role="status">No alert counts have been recorded for the last 6 months.</p>;
  }
  const max = series.reduce((m, s) => s.values.reduce((a, v) => Math.max(a, v), m), 0);
  const yMax = max > 0 ? max : 1;
  const innerW = CHART_W - PAD_L - PAD_R;
  const innerH = CHART_H - PAD_T - PAD_B;
  const xOf = (i: number): number => (days.length <= 1 ? PAD_L + innerW / 2 : PAD_L + (i / (days.length - 1)) * innerW);
  const yOf = (v: number): number => PAD_T + innerH - (v / yMax) * innerH;
  const yTicks = [...new Set([0, Math.ceil(yMax / 2), yMax])];
  const xTicks = [...new Set([0, Math.floor((days.length - 1) / 2), days.length - 1])];
  return (
    <>
      <svg role="img" aria-labelledby="am-chart-title" focusable="false" width="100%" viewBox={`0 0 ${CHART_W} ${CHART_H}`}>
        <title id="am-chart-title">Daily count of every alert type over the last 6 months, by date</title>
        {yTicks.map((t) => (
          <g key={`y-${t}`}>
            <line x1={PAD_L} x2={CHART_W - PAD_R} y1={yOf(t)} y2={yOf(t)} stroke="#DDE3EA" />
            <text x={PAD_L - 6} y={yOf(t)} textAnchor="end" dominantBaseline="middle" fontSize={11}>
              {t}
            </text>
          </g>
        ))}
        <line x1={PAD_L} x2={PAD_L} y1={PAD_T} y2={PAD_T + innerH} stroke="#9D9D9D" />
        <line x1={PAD_L} x2={CHART_W - PAD_R} y1={PAD_T + innerH} y2={PAD_T + innerH} stroke="#9D9D9D" />
        {xTicks.map((i) => (
          <text
            key={`x-${i}`}
            x={xOf(i)}
            y={CHART_H - PAD_B + 16}
            textAnchor={i === 0 ? 'start' : i === days.length - 1 ? 'end' : 'middle'}
            fontSize={11}
          >
            {days[i]}
          </text>
        ))}
        <text x={PAD_L + innerW / 2} y={CHART_H - 6} textAnchor="middle" fontSize={11}>
          Date
        </text>
        <text transform={`translate(12 ${PAD_T + innerH / 2}) rotate(-90)`} textAnchor="middle" fontSize={11}>
          Daily count
        </text>
        {/* AB#ST-010, criterion 2 (00-shared.md, Charts): each line has round point markers, and hovering a point or a line shows its label and value. */}
        {series.map((s, si) => {
          const color = chartColor(s.label, si, true);
          return (
            <g key={s.label} stroke={color} fill={color}>
              <polyline
                fill="none"
                strokeWidth={2}
                points={s.values.map((v, i) => `${xOf(i)},${yOf(v)}`).join(' ')}
              >
                <title>{s.label}</title>
              </polyline>
              {s.values.map((v, i) => (
                <circle key={`${s.label}-${days[i]}`} cx={xOf(i)} cy={yOf(v)} r={3} stroke="none">
                  <title>{`${s.label}: ${v} (${days[i]})`}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
      <ul className="chart-legend" style={{ listStyle: 'none', paddingLeft: 0, fontSize: 10 }}>
        {series.map((s, si) => (
          <li key={s.label}>
            <span
              aria-hidden="true"
              style={{ display: 'inline-block', width: 10, height: 10, borderRadius: '50%', background: chartColor(s.label, si, true), marginRight: 6 }}
            />
            {s.label}
          </li>
        ))}
      </ul>
    </>
  );
}

// AB#ST-001, FR-MGT-01 (criteria 1-3): the Alert Metrics view. `rows` is the current page of the filtered grid; `total` is the
// number of filtered rows. Read-only; every value is rendered as text. `embedded` renders it as a section (with an h2) inside
// another page, such as Combined Metrics (AB#ST-007), instead of a page of its own.
export function AlertMetricsPage({
  rows,
  total,
  filters,
  options,
  series,
  days,
  paging,
  path,
  embedded = false,
}: {
  rows: AlertMetricRow[];
  total: number;
  filters: AlertMetricFilters;
  options: { categories: string[]; subCategories: string[] };
  series: AlertMetricSeries[];
  days: string[];
  paging: GridPaging;
  path: string;
  embedded?: boolean;
}) {
  const Root = embedded ? 'section' : 'main';
  // AB#ST-001, U-13.1 (AC1, AC5, AC7): one white card titled "Alert Metrics" holds the filter row and the grid (no page title).
  // The filters apply on pick: the shared filter row submits the form when a value changes (no Apply button, no Clear link).
  const shown = new URLSearchParams();
  if (filters.dateFrom) shown.set('dateFrom', filters.dateFrom);
  if (filters.dateTo) shown.set('dateTo', filters.dateTo);
  if (filters.category) shown.set('category', filters.category);
  if (filters.subCategory) shown.set('subCategory', filters.subCategory);
  if (filters.search) shown.set('q', filters.search);
  const query = shown.toString();
  const pageLink = query ? `${path}?${query}` : path;
  // Export, Saved filters and Refresh (the icon row). Refresh and Export keep the current filters.
  const controls: ReportControls = { ...NO_REPORT_CONTROLS, keyword: filters.search, returnTo: pageLink, exportHref: pageLink };
  const categoryOptions = options.categories.map((c) => ({ value: c, label: c }));
  const subCategoryOptions = options.subCategories.map((c) => ({ value: c, label: c }));
  return (
    <Root aria-labelledby="am-page-h">
      <section className="card" aria-labelledby="am-page-h">
        <h2 id="am-page-h">Alert Metrics</h2>
        <ReportFilterForm
          gridKey="alert-metrics"
          gridName="Alert Metrics"
          path={path}
          clearHref={path}
          controls={controls}
          rows={[['date', 'category', 'subCategory']]}
          boxes={{
            date: (
              <FilterDateRange
                label="Date"
                fromId="alert-metrics-date-from"
                fromName="dateFrom"
                from={filters.dateFrom}
                toId="alert-metrics-date-to"
                toName="dateTo"
                to={filters.dateTo}
              />
            ),
            category: (
              <GridFilterSelect id="alert-metrics-category" name="category" label="Category" options={categoryOptions} selected={filters.category} />
            ),
            subCategory: (
              <GridFilterSelect
                id="alert-metrics-sub-category"
                name="subCategory"
                label="Sub-Category"
                search
                options={subCategoryOptions}
                selected={filters.subCategory}
              />
            ),
          }}
        />
      {total === 0 ? (
        <NoItemsMessage />
      ) : (
        <>
          <div className="table-scroll">
            <table>
              <caption>Alert Metrics</caption>
              <thead>
                <tr>
                  {/* AB#ST-001, criterion 4 (U-13.1, AC4): the grid is sorted by Date, descending by default; the arrow is at the right of the header. */}
                  <th scope="col" className="sortable" aria-sort="descending">
                    <span className="sort-button">
                      Date
                      <span className="sort-arrow" aria-hidden="true">&#x2193;</span>
                    </span>
                  </th>
                  <th scope="col">Category</th>
                  <th scope="col">Sub-Category</th>
                  {/* AB#ST-001, criterion 3 (U-13.1, AC3): the Count column is right-aligned. */}
                  <th scope="col" style={{ textAlign: 'right' }}>Count</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={`${r.date}-${r.subCategory}-${i}`}>
                    <td>{dateLabel(r.date)}</td>
                    <td>{r.category}</td>
                    <td>{r.subCategory}</td>
                    <td style={{ textAlign: 'right' }}>{r.count.toLocaleString('en-US')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager idPrefix="am" label="Alert Metrics pages" total={total} {...paging} />
        </>
      )}
      </section>
      <section className="card" aria-labelledby="am-trend-h">
        <h2 id="am-trend-h">6-month trend</h2>
        <AlertMetricTrendChart series={series} days={days} />
        <TrendChartPeriod audience="management" />
      </section>
    </Root>
  );
}
