import { MultiFilterSelect } from './ContactsByGrant';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { MetricTrendLine } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import type { DrawdownAlertFilters, DrawdownAlertRow, DrawdownTab, DrawdownTile } from './drawdownAlerts';

// AB#ST-005, criterion 1: the two tabs, in order.
const TABS: { tab: DrawdownTab; label: string }[] = [
  { tab: 'active', label: 'Active' },
  { tab: 'all', label: 'All' },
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
  // The choices of each filter (PO and PAO).
  options: { po: string[]; pao: string[] };
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
}

// AB#ST-005, FR-RPT-04 (criteria 1-3): the Drawdown Alerts report. Read-only; the values are rendered as React text (escaped).
export function DrawdownAlertsReport({ rows, tiles, tab, tabHref, filters, options, paging, path }: DrawdownAlertsReportProps) {
  const shown = rows.slice(paging.win.start, paging.win.end);
  return (
    <main>
      <h1>Drawdown Alerts</h1>
      {/* AB#ST-005, criterion 1 and AC3: each tile with its count and what it counts. */}
      <ul className="report-tiles" aria-label="Drawdown alert totals">
        {tiles.map((t) => (
          <li key={t.key}>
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
      <nav className="view-tabs" aria-label="Drawdown Alerts tabs">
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
      <form method="get" action={path} aria-label="Filters">
        <input type="hidden" name="tab" value={tab} />
        <MultiFilterSelect name="po" label="PO" selected={filters.po} options={options.po} />
        <MultiFilterSelect name="pao" label="PAO" selected={filters.pao} options={options.pao} />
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
    </main>
  );
}
