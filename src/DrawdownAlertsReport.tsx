import { MultiFilterSelect } from './ContactsByGrant';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { MetricTrendLine } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import type { DrawdownAlertFilters, DrawdownAlertRow, DrawdownTab, DrawdownTile } from './drawdownAlerts';
import { ReportFilterForm } from './ReportGridControls';
import type { ReportControls } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';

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
  // The choices of each filter box, from the reference lists and people (see reportChoices).
  options: Record<string, string[]>;
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls: ReportControls;
}

// AB#ST-005, FR-RPT-04 (criteria 1-3) / AB#ST-026, FR-UI-12 (AC1): the Drawdown report. Two cards: "All Drawdowns" (tabs, filters,
// grid) and "Drawdown Alerts" (the first tile full width, then the others 2 by 2). Read-only; the values are rendered as React text (escaped).
export function DrawdownAlertsReport({ rows, tiles, tab, tabHref, filters, options, paging, path, controls }: DrawdownAlertsReportProps) {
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
          {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls (search, export, saved filters). */}
          {/* AB#PAM-10, FR-FLT-01 (AC1): the filter boxes in the order of the screen 17 (Portfolio ... PAO, then Alert). */}
          <ReportFilterForm
            gridKey={REPORT_GRIDS.drawdown.key}
            gridName={REPORT_GRIDS.drawdown.name}
            path={path}
            hidden={{ tab }}
            clearHref={`${path}?tab=${tab}`}
            controls={controls}
          >
            <MultiFilterSelect name="portfolio" label="Portfolio" selected={filters.portfolio ?? []} options={options.portfolio ?? []} />
            <MultiFilterSelect name="region" label="Region" selected={filters.region ?? []} options={options.region ?? []} />
            <MultiFilterSelect name="grantProgram" label="Grant Program" selected={filters.grantProgram ?? []} options={options.grantProgram ?? []} />
            <MultiFilterSelect name="programOffice" label="Program Office" selected={filters.programOffice ?? []} options={options.programOffice ?? []} />
            <MultiFilterSelect name="recipient" label="Recipient" selected={filters.recipient ?? []} options={options.recipient ?? []} />
            <MultiFilterSelect name="gsModule" label="GMM/MGM" selected={filters.gsModule ?? []} options={options.gsModule ?? []} />
            <MultiFilterSelect name="gms" label="GMS" selected={filters.gms ?? []} options={options.gms ?? []} />
            <MultiFilterSelect name="gmo" label="GMO" selected={filters.gmo ?? []} options={options.gmo ?? []} />
            <MultiFilterSelect name="po" label="PO" selected={filters.po} options={options.po ?? []} />
            <MultiFilterSelect name="pao" label="PAO" selected={filters.pao} options={options.pao ?? []} />
            <MultiFilterSelect name="alert" label="Alert" selected={filters.alert ?? []} options={options.alert ?? []} />
          </ReportFilterForm>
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
