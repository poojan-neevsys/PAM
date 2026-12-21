import type { ReactNode } from 'react';
import { MultiFilterSelect } from './ContactsByGrant';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { MetricTrendLine } from './MetricTrend';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref, recipientDetailHref } from './RecordLinks';
import { DRAWDOWN_FILTER_FIELDS } from './drawdownAlerts';
import type { DrawdownAlertFilters, DrawdownAlertRow, DrawdownTab, DrawdownTile } from './drawdownAlerts';
import { ReportFilterForm, ReportSortTh, reportSortFrom, sortReportRows } from './ReportGridControls';
import type { ReportControls, ReportSort } from './ReportGridControls';
import { REPORT_GRIDS } from './reportGrid';
import { AlertBadges } from './PaymentRequestsQueue';
import { formatDisplayPeriod } from './displayFormat';

// AB#PAM-14, G-RPT-10 (AC8, AC9): the value each sortable column sorts by (the text the column shows).
const DRAWDOWN_SORT_VALUES: Record<string, (r: DrawdownAlertRow) => string> = {
  documentNumber: (r) => String(r.documentNumber ?? ''),
  alerts: (r) => r.alerts.join(', '),
  fain: (r) => String(r.fain ?? ''),
  recipient: (r) => String(r.recipient ?? ''),
  obligationPeriod: (r) => formatDisplayPeriod(r.obligationStart, r.obligationEnd),
  GMS: (r) => r.people.GMS.join(', '),
  GMO: (r) => r.people.GMO.join(', '),
  PO: (r) => r.people.PO.join(', '),
  PAO: (r) => r.people.PAO.join(', '),
};

// AB#ST-005, criterion 1 / AB#ST-026, AC1: the two tabs, in order (ACTIVE, ALL).
const TABS: { tab: DrawdownTab; label: string }[] = [
  { tab: 'active', label: 'ACTIVE' },
  { tab: 'all', label: 'ALL' },
];

// AB#PAM-14, G-RPT-34 (AC3, AC4): the filter boxes of the card. Row 1 holds the first five boxes (Portfolio to Recipient) after the
// search box; row 2 holds GMM/MGM to ALERT. The Export, Saved filters and Refresh icons sit at the end of row 1.
const FILTER_ROWS: string[][] = [
  DRAWDOWN_FILTER_FIELDS.slice(0, 5).map((f) => f.key),
  DRAWDOWN_FILTER_FIELDS.slice(5).map((f) => f.key),
];

// AB#ST-005, criterion 1 (BR-MET-03 (AC3)): the wording that says what a tile counts.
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
  // The selected values of each filter box (by filter key).
  filters: DrawdownAlertFilters;
  // The choices of each filter box (by filter key).
  options: Record<string, string[]>;
  paging: GridPaging;
  // The path the report is served on; the filter form submits to it.
  path: string;
  // AB#PAM-10: the shared grid controls (keyword, export, saved filters) of this request.
  controls: ReportControls;
}

// AB#ST-005, FR-RPT-04 (criteria 1-3) / AB#ST-026, FR-UI-12 (AC1) / AB#PAM-14, G-RPT-33 (AC1): the Drawdown report. Two cards: the
// "All Drawdowns" card (about 73%: tabs, filters, grid) and the "Drawdown Alerts" card (about 26%: the first tile full width, then the
// others 2 by 2). Read-only; the values are rendered as React text (escaped).
export function DrawdownAlertsReport({ rows, tiles, tab, tabHref, filters, options, paging, path, controls }: DrawdownAlertsReportProps) {
  // AB#PAM-14, G-RPT-10 (AC8, AC9), G-RPT-36 (AC2): the grid sorts by Document Number, ascending, unless the link names another column.
  const sortBase = controls.returnTo || path;
  const sort: ReportSort = reportSortFrom(sortBase, 'documentNumber', 'asc');
  const shown = sortReportRows(rows, sort, DRAWDOWN_SORT_VALUES).slice(paging.win.start, paging.win.end);
  const boxes: Record<string, ReactNode> = {};
  for (const f of DRAWDOWN_FILTER_FIELDS) {
    boxes[f.key] = (
      <MultiFilterSelect
        key={f.key}
        name={f.key}
        label={f.label}
        selected={filters[f.key] ?? []}
        options={options[f.key] ?? []}
      />
    );
  }
  return (
    <main>
      <h1>Drawdown</h1>
      <div className="report-cols">
      <div className="report-main">
      {/* AB#PAM-14, G-RPT-33 (AC1): the left card "All Drawdowns", about 73% of the width. */}
      <section className="card" aria-labelledby="drawdown-all-heading">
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
        {/* AB#PAM-14, G-RPT-34 (AC3, AC4): the filters are in a form, row 1 then row 2, with the search box and the shared icon buttons. */}
        {/* AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04: the shared grid controls (search, export, saved filters). */}
        <div role="group" aria-label="Drawdown filters">
          <ReportFilterForm
            gridKey={REPORT_GRIDS.drawdown.key}
            gridName={REPORT_GRIDS.drawdown.name}
            path={path}
            hidden={{ tab }}
            clearHref={`${path}?tab=${tab}`}
            controls={controls}
            rows={FILTER_ROWS}
            boxes={boxes}
          />
        </div>
        {/* AB#ST-005, criterion 2: one row per document number, with the listed columns. */}
        <table>
          <caption>{tab === 'all' ? 'All document numbers with drawdown alerts' : 'Active document numbers with drawdown alerts'}</caption>
          <thead>
            <tr>
              <ReportSortTh label="Document Number" sortKey="documentNumber" sort={sort} base={sortBase} />
              <ReportSortTh label="Alerts" sortKey="alerts" sort={sort} base={sortBase} />
              <ReportSortTh label="FAIN" sortKey="fain" sort={sort} base={sortBase} />
              <ReportSortTh label="Recipient" sortKey="recipient" sort={sort} base={sortBase} />
              <ReportSortTh label="Obligation Period" sortKey="obligationPeriod" sort={sort} base={sortBase} />
              <ReportSortTh label="GMS" sortKey="GMS" sort={sort} base={sortBase} />
              <ReportSortTh label="GMO" sortKey="GMO" sort={sort} base={sortBase} />
              <ReportSortTh label="PO" sortKey="PO" sort={sort} base={sortBase} />
              <ReportSortTh label="PAO" sortKey="PAO" sort={sort} base={sortBase} />
            </tr>
          </thead>
          <tbody>
            {shown.map((r, i) => (
              <tr key={`${r.documentNumber}-${paging.win.start + i}`}>
                <td>{orEmptyDash(r.documentNumber)}</td>
                {/* AB#PAM-14, G-RPT-04 (AC6, AC7): one BR-ALR-02 tag per alert, one per line. */}
                <td><AlertBadges alerts={r.alerts} all /></td>
                <td><ValueLink href={grantDetailHref(r.grantId)} value={r.fain} /></td>
                <td><ValueLink href={recipientDetailHref(r.recipient)} value={r.recipient} /></td>
                {/* AB#PAM-14, G-RPT-11 (AC10): the period reads M/D/YYYY-M/D/YYYY. */}
                <td>{formatDisplayPeriod(r.obligationStart, r.obligationEnd)}</td>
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
      </div>
      {/* AB#PAM-14, G-RPT-33 (AC1): the right card "Drawdown Alerts", about 26% of the width. */}
      <div className="report-side">
      <section className="card" aria-labelledby="drawdown-alerts-heading">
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
              <strong className="tile-count">{Number(t.count).toLocaleString('en-US')}</strong>{' '}
              <span className="tile-unit">{UNIT_TEXT[t.unit]}</span>
              {/* AB#ST-009, criterion 1 (00-shared.md, Metric tile): the trend line reads "↓ n (x%) vs. 30 days ago". */}
              {t.trend !== undefined && (
                <MetricTrendLine today={t.trend.today} earlier={t.trend.earlier} days={t.trend.days} />
              )}
              {/* AB#ST-009, criterion 1 (00-shared.md, Metric tile): the share line reads "x% of Active Grants". */}
              {t.percent !== undefined && (
                <p className="tile-detail" style={{ margin: 0 }}>
                  {t.percent === null ? EMPTY_VALUE : `${t.percent}% of Active Grants`}
                </p>
              )}
            </li>
          ))}
        </ul>
      </section>
      </div>
      </div>
    </main>
  );
}
