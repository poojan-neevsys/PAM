import type { ReactNode } from 'react';
import { EMPTY_VALUE } from './emptyValue';
import type { GrantFinancialData } from './GrantDetailRightRail';
import { FINANCIAL_FILTERS, financialSummaryRows, formatUsd } from './financialSummary';
import type { FinancialFilter, PmsFinancialLine } from './financialSummary';

const FILTER_LABELS: Record<FinancialFilter, string> = { active: 'Active', all: 'All' };

export interface FinancialSummaryProps {
  lines: PmsFinancialLine[];
  filter: FinancialFilter;
  // AB#PAM-11, criterion 4 (FR-GDP-06): the grant's stored totals (total award, obligated, drawn down and available balance), shown
  // as recorded above the PMS lines; not calculated. Not shown when not given.
  totals?: GrantFinancialData;
  // The link of each toggle value (the page keeps its own query).
  hrefFor: (filter: FinancialFilter) => string;
  // AB#ST-017, criterion 7 (FR-EXP-01): the .xlsx export of the rows shown (its link is shown when given).
  exportHref?: string;
  // AB#ST-017, criterion 7 (FR-FLT-05): the form that saves the current toggle value (POST), shown when given.
  saveAction?: string;
  // AB#ST-017, criterion 7: the toggle value was just saved.
  saved?: boolean;
  // Draws the Alerts cell (alert badges); the alert names as text when not given.
  renderAlerts?: (alerts: string[]) => ReactNode;
}

// AB#ST-017, criteria 1-7 (FR-GDP-06): the Financial Summary section of Grant Information. One row per PMS document number
// line. The Active / All toggle is a pair of links (the query value is kept by the page); `hrefFor` builds each link.
export function FinancialSummary({ lines, filter, totals, hrefFor, exportHref, saveAction, saved = false, renderAlerts }: FinancialSummaryProps) {
  const rows = financialSummaryRows(lines, filter);
  return (
    <section aria-labelledby="financial-summary-title" id="financial-summary">
      <h2 id="financial-summary-title">Financial Summary</h2>
      {/* AB#PAM-11, criterion 4 (FR-GDP-06): the stored grant totals; an amount not recorded shows an en dash. */}
      {totals !== undefined && (
        <dl id="financial-totals" aria-label="Grant financial totals">
          <dt>Total Award Amount</dt>
          <dd>{formatUsd(totals.totalAwardAmount)}</dd>
          <dt>Total Obligated</dt>
          <dd>{formatUsd(totals.totalObligated)}</dd>
          <dt>Total Drawn Down</dt>
          <dd>{formatUsd(totals.totalDrawnDown)}</dd>
          <dt>Available Balance</dt>
          <dd>{formatUsd(totals.availableBalance)}</dd>
        </dl>
      )}
      <nav aria-label="Financial Summary filter">
        {FINANCIAL_FILTERS.map((f) => (
          <a key={f} href={hrefFor(f)} aria-current={f === filter ? 'true' : undefined}>
            {FILTER_LABELS[f]}
          </a>
        ))}
      </nav>
      {saved && <p role="status">Financial Summary filter saved.</p>}
      {(exportHref !== undefined || saveAction !== undefined) && (
        <p>
          {saveAction !== undefined && (
            <form method="post" action={saveAction} style={{ display: 'inline' }}>
              <input type="hidden" name="fin" value={filter} />
              <button type="submit">Save filter</button>
            </form>
          )}
          {saveAction !== undefined && exportHref !== undefined && ' '}
          {exportHref !== undefined && (
            <a
              id="financial-export"
              href={exportHref}
              aria-label="Export Financial Summary to Excel"
              title="Export to Excel"
            >
              <span aria-hidden="true">&#x2B07;</span> Export
            </a>
          )}
        </p>
      )}
      {rows.length === 0 ? (
        <p>No document numbers to show.</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <caption>Financial Summary by document number</caption>
            <thead>
              <tr>
                <th scope="col">Document Number</th>
                <th scope="col">Alerts</th>
                <th scope="col">FY</th>
                <th scope="col">CAN</th>
                <th scope="col">PMS Status</th>
                <th scope="col">Obligation Period</th>
                <th scope="col" style={{ textAlign: 'right' }}>Authorized Amount</th>
                <th scope="col" style={{ textAlign: 'right' }}>Charged Amount</th>
                <th scope="col" style={{ textAlign: 'right' }}>Disbursed Amount</th>
                <th scope="col" style={{ textAlign: 'right' }}>Expired Amount</th>
                <th scope="col" style={{ textAlign: 'right' }}>Remaining Amount</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.documentNumber}-${i}`}>
                  <td>{r.documentNumber}</td>
                  <td>
                    {r.alerts.length === 0
                      ? EMPTY_VALUE
                      : renderAlerts
                        ? renderAlerts(r.alerts)
                        : r.alerts.join(', ')}
                  </td>
                  <td>{r.fy}</td>
                  <td>{r.can}</td>
                  {/* BR-MPA-31 (AC3): one PMS status per grant, each on its own line, in grant order. */}
                  <td>
                    {r.pmsStatuses.map((s, si) => (
                      <div key={si}>{s}</div>
                    ))}
                  </td>
                  <td>{r.obligationPeriod}</td>
                  <td style={{ textAlign: 'right' }}>{r.authorized}</td>
                  <td style={{ textAlign: 'right' }}>{r.charged}</td>
                  <td style={{ textAlign: 'right' }}>{r.disbursed}</td>
                  <td style={{ textAlign: 'right' }}>{r.expired}</td>
                  <td style={{ textAlign: 'right' }}>{r.remaining}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
