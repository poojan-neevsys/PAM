import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AlertMetricsPage } from '../AlertMetricsPage';
import { UserMetricsPage, UserMetricsView } from '../UserMetricsPage';
import { CombinedMetricsPage } from '../CombinedMetricsPage';
import { DashboardMetricsPage, POST_AWARD_CARDS } from '../DashboardMetricsPage';
import { readDashboardMetrics } from '../dashboardMetrics';
import { alertCategories, alertSubCategory } from '../alertCatalogue';
import { parseUserMetricsTab, readUserMetrics, userAccountFiltersFrom, userAccountMetricFiltersFrom, userActivityFiltersFrom, userLoginFiltersFrom } from '../userMetrics';
import { alertMetricFiltersFrom, alertMetricOptions, alertMetricRange, alertMetricSeries, alertMetricTypeNames, filterAlertMetricRows, readAlertMetricRows } from '../alertMetrics';
import { ContactStore } from '../contactStore';
import { USER_METRICS_GROUPS, htmlPage } from '../layout';
import { defaultPageSize, gridPaging, parsePage, parsePageSize } from '../Pager';
import { readLicensesTotal } from '../settings';
import { currentGroups } from './access';
import { NEXT, RouteContext } from './context';

// AB#PAM-18, criteria 1-2 (R-44): the User Activity page and rows per page of this request. Only this page of rows is read.
function userActivityPageFrom(url: URL): { page: number; size: number } {
  return {
    page: parsePage(url.searchParams.get('page')),
    size: parsePageSize(url.searchParams.get('size'), defaultPageSize('other')),
  };
}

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
    // AB#PAM-18, criteria 1-2: the paging of the User Activity rows (the total comes from the data; the page was read from the same request).
    activityPaging: gridPaging(url.searchParams, path, data.activityTotal ?? data.activity.length, defaultPageSize('other')),
    // AB#PAM-18, criterion 3 (R-44): the total licences from the pam.licenses.total setting.
    licenseCapacity: readLicensesTotal(),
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

// AB#PAM-14, U-13.3 AC5-AC7: the monthly value of each Post-Award card line over the 6-month window. The value is the average daily
// count of the line's alert type in the month (the daily counts are the GMPA_METRIC snapshot, as on Alert Metrics), rounded to a whole
// number. AB#PAM-18, criteria 2-3: the average divides only by the days of the month that have a saved count for the line (a day with a
// stored row, 0 included); days with no saved count and future days are left out. A month with no saved count is null (no point).
// Assumption: "Avg" in the card titles means the monthly average of the daily counts.
// AB#R-52, criterion 1: the saved name of each card line's alternative names (lower case) and the Sub-Category name of the line.
const SAVED_NAME_TO_SUB_CATEGORY = new Map<string, string>(
  POST_AWARD_CARDS.flatMap((c) =>
    c.lines.flatMap((l) => (l.savedNames ?? []).map((n) => [n.toLowerCase(), alertSubCategory(l.alert)] as const))
  )
);

// AB#R-52, criterion 1: a saved row whose name is one of a line's saved names (ignoring case) is counted on that line.
function withLineSavedNames(rows: ReturnType<typeof readAlertMetricRows>): ReturnType<typeof readAlertMetricRows> {
  return rows.map((r) => {
    const sub = SAVED_NAME_TO_SUB_CATEGORY.get(r.subCategory.toLowerCase());
    if (sub === undefined) return r;
    return { ...r, subCategory: sub, category: alertCategories(sub)[0] };
  });
}

function postAwardValuesFor(dbPath: string, now: Date): Record<string, (number | null)[]> {
  const range = alertMetricRange(now);
  const rows = withLineSavedNames(readAlertMetricRows(dbPath, range));
  const names = [...new Set(POST_AWARD_CARDS.flatMap((c) => c.lines.map((l) => alertSubCategory(l.alert))))];
  const series = new Map(alertMetricSeries(rows, range.days, names).map((s) => [s.label, s.values] as const));
  // The days with a saved count per Sub-Category, read from the same rows as the series (the Application copy is not counted again).
  const savedDays = new Map<string, Set<string>>();
  for (const r of rows) {
    if (r.category === 'Grants - Application Alerts') continue;
    const days = savedDays.get(r.subCategory) ?? new Set<string>();
    days.add(r.date);
    savedDays.set(r.subCategory, days);
  }
  const monthKeys = [...new Set(range.days.map((d) => d.slice(0, 7)))];
  const out: Record<string, (number | null)[]> = {};
  for (const card of POST_AWARD_CARDS) {
    for (const line of card.lines) {
      const name = alertSubCategory(line.alert);
      const daily = series.get(name) ?? range.days.map(() => 0);
      const saved = savedDays.get(name) ?? new Set<string>();
      out[line.label] = monthKeys.map((month) => {
        const idx = range.days.flatMap((d, i) => (d.startsWith(month) && saved.has(d) ? [i] : []));
        if (idx.length === 0) return null;
        const sum = idx.reduce((s, i) => s + daily[i], 0);
        return Math.round(sum / idx.length);
      });
    }
  }
  return out;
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
    const now = new Date();
    const page = renderToStaticMarkup(
      createElement(DashboardMetricsPage, {
        metrics: readDashboardMetrics(store.path),
        postAwardValues: postAwardValuesFor(store.path, now),
        now,
      })
    );
    return send(200, htmlPage('Metrics Dashboard', page, '/dashboard-metrics'));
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
          ? createElement(
              UserMetricsView,
              userMetricsProps(
                url,
                readUserMetrics(store.path, new Date(), parseUserMetricsTab(url.searchParams.get('tab')), userActivityPageFrom(url)),
                url.pathname
              )
            )
          : undefined,
      })
    );
    return send(200, htmlPage('Combined Metrics', page, '/combined-metrics'));
  }

  // AB#ST-002, criteria 1-2 (FR-MGT-02): User Metrics (read-only; the group check is in allowedGroups, administrators only).
  // The stacked bar per license group, the 6-month trend and the User Accounts, User Account metrics, User Activity and
  // User Logins tabs (?tab=).
  if (req.method === 'GET' && url.pathname === '/user-metrics') {
    // AB#R-38, criterion 1: only the tab's own rows are read (the sign-in log is read for User Logins only).
    const data = readUserMetrics(store.path, new Date(), parseUserMetricsTab(url.searchParams.get('tab')), userActivityPageFrom(url));
    const page = renderToStaticMarkup(
      createElement(UserMetricsPage, userMetricsProps(url, data, url.pathname))
    );
    return send(200, htmlPage('User Metrics', page, '/user-metrics'));
  }

  return NEXT;
}
