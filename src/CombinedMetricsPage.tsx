import type { ReactNode } from 'react';

// AB#ST-007, criteria 1-2 (FR-MGT-07, PERM-08): the Combined Metrics page. The Alert Metrics view is shown to every user the
// server lets in (FEATURE_METRICS_ALERTS or FEATURE_METRICS_USERS). The User Metrics view is passed in only for the
// FEATURE_METRICS_USERS group; the server decides that and reads the user data only for that group (see server.ts).
export function CombinedMetricsPage({ alerts, users }: { alerts: ReactNode; users?: ReactNode }) {
  return (
    <main>
      <h1>Combined Metrics</h1>
      {alerts}
      {users === undefined ? null : (
        <section aria-labelledby="cm-users-h">
          <h2 id="cm-users-h">User Metrics</h2>
          {users}
        </section>
      )}
    </main>
  );
}
