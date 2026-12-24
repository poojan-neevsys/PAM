import { Fragment } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { EMPTY_VALUE } from './emptyValue';
import { FINANCIAL_FILTERS, financialSummaryRows } from './financialSummary';
import type { FinancialFilter, PmsFinancialLine } from './financialSummary';
import type { GrantStoredFinancials } from './contactStore';

const FILTER_LABELS: Record<FinancialFilter, string> = { active: 'ACTIVE', all: 'ALL' };

// AB#PAM-14, U-15.3 G-GDP-09 (AC1): the selected tab is navy filled with white text; the other is plain navy text (no outline).
const NAVY = '#1f3864';
export const tabStyle = (selected: boolean): CSSProperties => ({
  display: 'inline-block',
  padding: '4px 14px',
  border: selected ? `1px solid ${NAVY}` : '1px solid transparent',
  borderRadius: 4,
  background: selected ? NAVY : 'transparent',
  color: selected ? '#ffffff' : NAVY,
  fontWeight: 600,
  textDecoration: 'none',
});

// AB#PAM-11, criterion 4 (FR-GDP-06): a stored grant amount as US dollars; an en dash when not recorded.
const amountText = (value: number | null): string =>
  value === null ? EMPTY_VALUE : value.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

// BR-MPA-31 (AC3): one PMS status per grant, each on its own line, in grant order.
// AB#R-50, criterion 7 (AC7): PMS status in capitals (OPEN, RE-OPENED), as Appian shows it.
const pmsStatusCell = (statuses: string[]): ReactNode =>
  statuses.map((s, si) => <div key={si}>{s.toUpperCase()}</div>);

export interface FinancialSummaryProps {
  lines: PmsFinancialLine[];
  filter: FinancialFilter;
  // AB#PAM-11, criterion 4 (FR-GDP-06): the grant's stored totals, shown as recorded (nothing is calculated here).
  stored?: GrantStoredFinancials;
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
export function FinancialSummary({ lines, filter, hrefFor, exportHref, saveAction, saved = false, renderAlerts, stored }: FinancialSummaryProps) {
  const rows = financialSummaryRows(lines, filter);
  return (
    // AB#PAM-14, U-15.1 G-GDP-06 (AC4, AC5): a white card, collapsible with a chevron before the title.
    <details className="card card-collapsible" id="financial-summary" open>
      <summary><h2 id="financial-summary-title">Financial Summary</h2></summary>
      {/* AB#R-50, criterion 4 (AC4): a total with no stored value is not shown (no value is calculated). */}
      {stored !== undefined && (() => {
        const totals: [string, number | null][] = [
          ['Total Award Amount', stored.totalAwardAmount],
          ['Total Obligated', stored.totalObligated],
          ['Total Drawn Down', stored.totalDrawnDown],
          ['Available Balance', stored.availableBalance],
        ];
        const shownTotals = totals.filter(([, value]) => value !== null);
        return shownTotals.length === 0 ? null : (
          <dl id="financial-totals" aria-label="Grant totals">
            {shownTotals.map(([label, value]) => (
              <Fragment key={label}>
                <dt>{label}</dt>
                <dd>{amountText(value)}</dd>
              </Fragment>
            ))}
          </dl>
        );
      })()}
      <nav aria-label="Financial Summary filter" style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
        {FINANCIAL_FILTERS.map((f) => (
          <a key={f} href={hrefFor(f)} aria-current={f === filter ? 'true' : undefined} style={tabStyle(f === filter)}>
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
        <p>No items available</p>
      ) : (
        <div style={{ overflowX: 'auto' }}>
          <table>
            <caption>Financial Summary by document number</caption>
            <thead>
              <tr>
                {/* AB#PAM-14, U-15.3 G-GDP-11 (AC2): default sort Document Number descending, shown by a down arrow. */}
                <th scope="col" aria-sort="descending">
                  Document Number <span aria-hidden="true">&#x2193;</span>
                </th>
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
                  <td>{pmsStatusCell(r.pmsStatuses)}</td>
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
          {/* AB#PAM-14, U-15.3 G-GDP-13 (AC4): the item count in bold, bottom right. */}
          <p style={{ textAlign: 'right' }}>
            <strong>{rows.length}</strong> items
          </p>
        </div>
      )}
    </details>
  );
}
