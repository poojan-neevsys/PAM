import { NoItemsMessage } from './Pager';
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

// AB#PAM-11, criteria 1-2 (FR-MGT-01): the Dashboard Metrics page for super users (OGM Tech, under Management). Read-only: the tiles
// count PAM's grants, contacts, assignments, SF-425 reports and active alerts, and the lists show where they sit across offices.
export function DashboardMetricsPage({ metrics }: { metrics: DashboardMetrics }) {
  return (
    <main aria-labelledby="dm-page-h">
      <h1 id="dm-page-h">Dashboard Metrics</h1>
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
