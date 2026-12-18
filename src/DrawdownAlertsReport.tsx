import { MultiFilterSelect } from './ContactsByGrant';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { FilterIconButtons, FilterSearchBox } from './gridControls';
import { MetricTrendLine } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { DRAWDOWN_ALERTS } from './drawdownAlerts';
import type { DrawdownAlertFilters, DrawdownAlertRow, DrawdownTab, DrawdownTile } from './drawdownAlerts';

// AB#P-10, criterion 3 (screen 17): the filter boxes in the order of the screen. Row 1 holds the Search box and the first five boxes,
// row 2 the rest; the ALERT box is last (its choices are the drawdown alerts).
type DrawdownFilterName = 'portfolio' | 'region' | 'grantProgram' | 'programOffice' | 'recipient' | 'gsModule' | 'gms' | 'gmo' | 'po' | 'pao';
const FILTER_ROW_1: { name: DrawdownFilterName; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'recipient', label: 'Recipient' },
];
const FILTER_ROW_2: { name: DrawdownFilterName; label: string }[] = [
  { name: 'gsModule', label: 'GMM/MGM' },
  { name: 'gms', label: 'GMS' },
  { name: 'gmo', label: 'GMO' },
  { name: 'po', label: 'PO' },
  { name: 'pao', label: 'PAO' },
];

// AB#ST-005, criterion 1 / AB#ST-026, AC1: the two tabs, in order (ACTIVE, ALL).
const TABS: { tab: DrawdownTab; label: string }[] = [
  { tab: 'active', label: 'ACTIVE' },
  { tab: 'all', label: 'ALL' },
];

// AB#ST-005, criterion 1 / BR-MET-03 (AC3): the wording that says what a tile counts.
const UNIT_TEXT: Record<DrawdownTile['unit'], string> = {
  grants: 'Counts grants',
  'document numbers': 'Counts document numbers',
};

export interface DrawdownAlertsReportProps {
  rows: DrawdownAlertRow[];
  tiles: DrawdownTile[];
  tab: DrawdownTab;
  // The link of each tab (keeps the filters).
  tabHref: (tab: DrawdownTab) => string;
  filters: DrawdownAlertFilters;
  // The choices of each filter box (by filter name).
  options: Record<string, string[]>;
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // AB#P-10, criterion 1 (FR-EXP-01): the Excel export link (keeps the tab, search and filters).
  exportHref?: string;
}

// AB#ST-005, FR-RPT-04 (criteria 1-3) / AB#ST-026, FR-UI-12 (AC1): the Drawdown report. Two cards: "All Drawdowns" (tabs, filters,
// grid) and "Drawdown Alerts" (the first tile full width, then the others 2 by 2). Read-only; the values are rendered as React text (escaped).
export function DrawdownAlertsReport({ rows, tiles, tab, tabHref, filters, options, paging, path, exportHref }: DrawdownAlertsReportProps) {
  const renderFilter = (f: { name: DrawdownFilterName; label: string }) => (
    <MultiFilterSelect key={f.name} name={f.name} label={f.label} selected={filters[f.name] ?? []} options={options[f.name] ?? []} />
  );
  const shown = rows.slice(paging.win.start, paging.win.end);
  return (
    <main>
      <h1>Drawdown</h1>
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 3fr) minmax(0, 1fr)', gap: 16, alignItems: 'start' }}>
        <section aria-labelledby="drawdown-all-heading">
          <h2 id="drawdown-all-heading">All Drawdowns</h2>
          <nav className="view-tabs" aria-label="All Drawdowns tabs">
            {TABS.map((t) => (
              <a
                key={t.tab}
                href={tabHref(t.tab)}
                className={t.tab === tab ? 'active' : undefined}
                aria-current={t.tab === tab ? 'page' : undefined}
              >
                {t.label}
              </a>
            ))}
          </nav>
          {/* AB#ST-005, criterion 2: the filters include PO and PAO. */}
          {/* AB#P-10, criteria 2-3 (FR-GRID-01, FR-FLT-01): the Search box, the filter boxes in two rows and the ALERT box, then the icons. */}
          <form method="get" action={path} aria-label="Filters">
            <input type="hidden" name="tab" value={tab} />
            <div className="filter-row">
              <FilterSearchBox id="drawdown-alerts-q" name="q" value={filters.q ?? ''} />
              {FILTER_ROW_1.map((f) => renderFilter(f))}
              <FilterIconButtons
                idPrefix="drawdown-alerts"
                exportHref={exportHref}
                exportLabel="Export drawdown alerts to Excel"
                savedFiltersHref="/saved-filters"
                refreshHref={`${path}?tab=${tab}`}
              />
            </div>
            <div className="filter-row">
              {FILTER_ROW_2.map((f) => renderFilter(f))}
              <MultiFilterSelect
                name="alert"
                label="Alert"
                selected={filters.alert ?? []}
                options={options.alert ?? [...DRAWDOWN_ALERTS]}
              />
            </div>
            <button type="submit">Apply filters</button>{' '}
            <a id="drawdown-alerts-clear" href={`${path}?tab=${tab}`}>Clear Filters</a>
          </form>
          {/* AB#ST-005, criterion 2: one row per document number, with the listed columns. */}
          <table>
            <caption>{tab === 'all' ? 'All document numbers with drawdown alerts' : 'Active document numbers with drawdown alerts'}</caption>
            <thead>
              <tr>
                <th scope="col">Document Number</th>
                <th scope="col">Alerts</th>
                <th scope="col">FAIN</th>
                <th scope="col">Recipient</th>
                <th scope="col">Obligation Period</th>
                <th scope="col">GMS</th>
                <th scope="col">GMO</th>
                <th scope="col">PO</th>
                <th scope="col">PAO</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r, i) => (
                <tr key={`${r.documentNumber}-${paging.win.start + i}`}>
                  <td>{orEmptyDash(r.documentNumber)}</td>
                  <td>{orEmptyDash(r.alerts.join(', '))}</td>
                  <td><ValueLink href={grantDetailHref(r.grantId)} value={r.fain} /></td>
                  <td><ValueLink href={recipientDetailHref(r.recipient)} value={r.recipient} /></td>
                  <td>
                    {r.obligationStart.trim() === '' && r.obligationEnd.trim() === ''
                      ? EMPTY_VALUE
                      : `${orEmptyDash(r.obligationStart)} to ${orEmptyDash(r.obligationEnd)}`}
                  </td>
                  <td>{orEmptyDash(r.people.GMS.join(', '))}</td>
                  <td>{orEmptyDash(r.people.GMO.join(', '))}</td>
                  <td>{orEmptyDash(r.people.PO.join(', '))}</td>
                  <td>{orEmptyDash(r.people.PAO.join(', '))}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {/* MSG-07 / ST-009, criterion 1: a grid with no rows shows "No items available". */}
          {shown.length === 0 && <NoItemsMessage />}
          {/* AB#ST-013, FR-GRID-03: paging controls and the count of the rows. */}
          <Pager idPrefix="drawdown-alerts" label="Drawdown Alerts pages" total={rows.length} {...paging} />
        </section>
        <section aria-labelledby="drawdown-alerts-heading">
          <h2 id="drawdown-alerts-heading">Drawdown Alerts</h2>
          {/* AB#ST-026, FR-UI-12 / AC1: the first tile spans the full width; the rest follow in a 2 by 2 arrangement. */}
          <ul
            className="report-tiles"
            aria-label="Drawdown alert totals"
            style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}
          >
            {tiles.map((t, i) => (
              <li key={t.key} style={i === 0 ? { gridColumn: '1 / -1' } : undefined}>
                <span className="tile-label">{t.label}</span>{' '}
                <strong className="tile-count">{t.count}</strong>{' '}
                <span className="tile-unit">{UNIT_TEXT[t.unit]}</span>
                {/* AB#ST-009, criterion 1 (00-shared.md, Metric tile): the trend line reads "↓ n (x%) vs. 30 days ago". */}
                {t.trend !== undefined && (
                  <MetricTrendLine today={t.trend.today} earlier={t.trend.earlier} days={t.trend.days} />
                )}
                {/* AB#ST-009, criterion 1 (00-shared.md, Metric tile): the share line reads "x% of Active Grants". */}
                {t.percent !== undefined && (
                  <p className="tile-percent" style={{ margin: 0, fontSize: 9, fontStyle: 'italic', color: '#9B9C9B' }}>
                    {t.percent === null ? EMPTY_VALUE : `${t.percent}% of Active Grants`}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  );
}
