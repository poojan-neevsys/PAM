import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AlertMetricsPage } from '../AlertMetricsPage';
import { UserMetricsPage, UserMetricsView } from '../UserMetricsPage';
import { CombinedMetricsPage } from '../CombinedMetricsPage';
import { DashboardMetricsPage } from '../DashboardMetricsPage';
import { readDashboardMetrics } from '../dashboardMetrics';
import { parseUserMetricsTab, readUserMetrics, userAccountFiltersFrom, userAccountMetricFiltersFrom, userActivityFiltersFrom, userLoginFiltersFrom } from '../userMetrics';
import { alertMetricFiltersFrom, alertMetricOptions, alertMetricRange, alertMetricSeries, alertMetricTypeNames, filterAlertMetricRows, readAlertMetricRows } from '../alertMetrics';
import { ContactStore } from '../contactStore';
import { USER_METRICS_GROUPS, htmlPage } from '../layout';
import { defaultPageSize, gridPaging } from '../Pager';
import { currentGroups } from './access';
import { NEXT, RouteContext } from './context';

// AB#ST-001, FR-MGT-01 (criteria 1-3) and AB#ST-007 (FR-MGT-07): the Alert Metrics view for a request (its filters, paging and
// 6-month series). Shared by /alert-metrics and the Alert part of /combined-metrics.
function alertMetricsProps(store: ContactStore, url: URL) {
  const range = alertMetricRange();
  const filters = alertMetricFiltersFrom(url.searchParams);
  const allRows = readAlertMetricRows(store.path, range);
  const rows = filterAlertMetricRows(allRows, filters);
  const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
  return {
    rows: rows.slice(paging.win.start, paging.win.end),
    total: rows.length,
    filters,
    options: alertMetricOptions(allRows),
    // AB#ST-001, criterion 1: the chart has a line for every alert type, including those with no rows in the window.
    series: alertMetricSeries(allRows, range.days, alertMetricTypeNames()),
    days: range.days,
    paging,
    path: url.pathname,
  };
}

// AB#ST-002, criteria 1-2 and AB#ST-007, criterion 1 (FR-MGT-07): the User Metrics view for a request (its tab and filters). Shared
// by /user-metrics and the User part of /combined-metrics; the links and forms of the view keep the page path.
function userMetricsProps(url: URL, data: ReturnType<typeof readUserMetrics>, path: string) {
  return {
    data,
    tab: parseUserMetricsTab(url.searchParams.get('tab')),
    path,
    // AB#ST-003, criteria 1-2: the User Accounts grid's Status filter (default Active) and Username search.
    accountFilters: userAccountFiltersFrom(url.searchParams),
    // AB#ST-004, criteria 1-2: the User Account metrics grid's Date, Category and Sub-Category filters.
    metricFilters: userAccountMetricFiltersFrom(url.searchParams),
    // AB#ST-005, criteria 2-3: the User Activity grid's filters and search.
    activityFilters: userActivityFiltersFrom(url.searchParams),
    // AB#ST-006, criteria 1-2 (FR-MGT-06): the User Logins grid's Timestamp, Username and Status filters (default Succeeded).
    loginFilters: userLoginFiltersFrom(url.searchParams),
  };
}

export async function managementRoutes({ req, url, send, store }: RouteContext): Promise<unknown> {
  // AB#ST-001 (FR-MGT-01, criteria 1-3, PERM-06): Alert Metrics (read-only, OGM_TECH_USERS only; the group check is in allowedGroups,
  // and onRequest answers 403 to every other user, even when the page is requested directly). The daily count of every
  // alert type over the 6-month window, with a grid filtered by Date, Category and Sub-Category and searched by Category or Sub-Category.
  if (req.method === 'GET' && url.pathname === '/alert-metrics') {
    const page = renderToStaticMarkup(createElement(AlertMetricsPage, alertMetricsProps(store, url)));
    return send(200, htmlPage('Alert Metrics', page, '/alert-metrics'));
  }

  // AB#PAM-11, criteria 1-2 (FR-MGT-01): Dashboard Metrics (read-only; the group check is in allowedGroups, OGM Tech users only, and
  // onRequest answers 403 to every other user even when the page is requested directly). The totals and the grouped lists are
  // aggregated in SQL (dashboardMetrics.ts).
  if (req.method === 'GET' && url.pathname === '/dashboard-metrics') {
    const page = renderToStaticMarkup(createElement(DashboardMetricsPage, { metrics: readDashboardMetrics(store.path) }));
    return send(200, htmlPage('Dashboard Metrics', page, '/dashboard-metrics'));
  }

  // AB#ST-007, criteria 1-3 (FR-MGT-07, PERM-08): Combined Metrics (the group check is in allowedGroups: the metrics feature
  // groups). The Alert Metrics view is shown to every allowed user. The User Metrics view is shown only to administrators
  // (AB#ST-023, criteria 1-2: the User Metrics grids are for ADMINISTRATORS), and its data is read only for that group.
  if (req.method === 'GET' && url.pathname === '/combined-metrics') {
    // AB#ST-007, criterion 1 (FR-MGT-07): the complete User Metrics view (same props as /user-metrics) for the user-metrics group.
    const showUsers = USER_METRICS_GROUPS.some((g) => currentGroups(req).has(g));
    const page = renderToStaticMarkup(
      createElement(CombinedMetricsPage, {
        alerts: createElement(AlertMetricsPage, { ...alertMetricsProps(store, url), embedded: true }),
        users: showUsers
          ? createElement(UserMetricsView, userMetricsProps(url, readUserMetrics(store.path, new Date()), url.pathname))
          : undefined,
      })
    );
    return send(200, htmlPage('Combined Metrics', page, '/combined-metrics'));
  }

  // AB#ST-002, criteria 1-2 (FR-MGT-02): User Metrics (read-only; the group check is in allowedGroups, administrators only).
  // The stacked bar per license group, the 6-month trend and the User Accounts, User Account metrics, User Activity and
  // User Logins tabs (?tab=).
  if (req.method === 'GET' && url.pathname === '/user-metrics') {
    const data = readUserMetrics(store.path, new Date());
    const page = renderToStaticMarkup(
      createElement(UserMetricsPage, userMetricsProps(url, data, url.pathname))
    );
    return send(200, htmlPage('User Metrics', page, '/user-metrics'));
  }

  return NEXT;
}
