import { DatabaseSync } from 'node:sqlite';
import type * as AlertCatalogue from './alertCatalogue';
import type * as AlertMetricsSnapshot from './alertMetricsSnapshot';
import type * as MetricTrends from './metricTrends';
import type * as NightlyAlertRefresh from './nightlyAlertRefresh';

// Loading rule (the same as nightlyAlertRefresh.ts): the helpers of other modules are required on first use, so this file has
// no relative import at load time.
function alertCatalogueModule(): typeof AlertCatalogue {
  return require('./alertCatalogue');
}
function alertMetricsSnapshotModule(): typeof AlertMetricsSnapshot {
  return require('./alertMetricsSnapshot');
}
function metricTrendsModule(): typeof MetricTrends {
  return require('./metricTrends');
}
function nightlyAlertRefreshModule(): typeof NightlyAlertRefresh {
  return require('./nightlyAlertRefresh');
}

// AB#ST-001 (FR-MGT-01): Alert Metrics. The daily count of every alert type comes from the GMPA_METRIC snapshot (ST-014).
// Grid columns: Date, Category, Sub-Category, Count. Category is the alert group (G-MGT-08) and Sub-Category is the display name
// of the alert (G-MGT-09), as the Appian Alert Metrics grid shows them.

export interface AlertMetricRow {
  date: string; // yyyy-mm-dd (Eastern day of the snapshot)
  category: string;
  subCategory: string;
  count: number;
}

export interface AlertMetricRange {
  start: string; // first day of the first month, yyyy-mm-dd
  end: string; // last day of the last month, yyyy-mm-dd
  days: string[]; // every calendar day of the window, in order
}

const DAY_MS = 86400000;

// AB#ST-001, criterion 1 (BR-MET-07): the Management trend window is 6 months, from the first day of the first month to the last
// day of the last month (the same window as the trend charts of Management).
export function alertMetricRange(now: Date = new Date()): AlertMetricRange {
  const { start, months } = metricTrendsModule().trendChartRange('management', now);
  const [year, month] = start.split('-').map(Number);
  const first = Date.UTC(year, month - 1, 1);
  const last = Date.UTC(year, month - 1 + months, 0);
  const days: string[] = [];
  for (let t = first; t <= last; t += DAY_MS) days.push(new Date(t).toISOString().slice(0, 10));
  return { start: days[0], end: days[days.length - 1], days };
}

// AB#ST-001, criterion 1 (G-MGT-08, G-MGT-09, G-MGT-10, AC1-AC5): the stored daily counts of the window. Each alert type is one row
// per group it belongs to (NCC and PAA alerts have an application-level and a grant-level group). The payment request statuses of
// each day (GMPA_MPA_METRIC, STATUS) are rows too, in the group "Payment Requests". Rows are sorted by date (newest day first), then
// Category, then Sub-Category.
// Assumption: the application-level NCC/PAA count is the alerts on an application (SUBJECT_KIND APPLICATION) and the grant-level count
// is the alerts that have a grant (GRANT_FAIN), both stored per day in GMPA_METRIC_LEVEL by the snapshot.
export function readAlertMetricRows(dbPath: string, range: AlertMetricRange): AlertMetricRow[] {
  const db = new DatabaseSync(dbPath);
  try {
    nightlyAlertRefreshModule().ensureAlertSchema(db);
    alertMetricsSnapshotModule().ensureAlertMetricSchema(db);
    const catalogue = alertCatalogueModule();
    const alertRows = db
      .prepare(
        `SELECT m.METRIC_DATE AS date, m.ALERT_TYPE_CODE AS code, COALESCE(t.NAME, m.ALERT_TYPE_CODE) AS name, m.METRIC_COUNT AS count
         FROM GMPA_METRIC m LEFT JOIN GMPA_ALERT_TYPE t ON t.CODE = m.ALERT_TYPE_CODE
         WHERE m.METRIC_DATE >= ? AND m.METRIC_DATE <= ? AND m.ALERT_TYPE_CODE <> '${catalogue.RETIRED_ALERT_CODE}'`
      )
      .all(range.start, range.end) as unknown as { date: string; code: string; name: string; count: number }[];
    // AB#ST-001, criterion 2 (AC2): the per-level counts of each day (APPLICATION and GRANT), keyed by day, code and level.
    const levelRows = db
      .prepare(
        `SELECT METRIC_DATE AS date, ALERT_TYPE_CODE AS code, GROUP_LEVEL AS level, METRIC_COUNT AS count
         FROM GMPA_METRIC_LEVEL WHERE METRIC_DATE >= ? AND METRIC_DATE <= ?`
      )
      .all(range.start, range.end) as unknown as { date: string; code: string; level: string; count: number }[];
    const levelCount = new Map<string, number>(
      levelRows.map((r) => [`${r.date}\u0000${r.code}\u0000${r.level}`, Number(r.count)] as const)
    );
    const statusRows = db
      .prepare(
        `SELECT METRIC_DATE AS date, STATUS AS status, METRIC_COUNT AS count
         FROM GMPA_MPA_METRIC
         WHERE MPA_METRIC_CODE = ? AND STATUS <> '' AND METRIC_DATE >= ? AND METRIC_DATE <= ?`
      )
      .all(alertMetricsSnapshotModule().MPA_METRIC_STATUS, range.start, range.end) as unknown as {
        date: string;
        status: string;
        count: number;
      }[];

    const out: AlertMetricRow[] = [];
    for (const r of alertRows) {
      const name = String(r.name);
      const categories = catalogue.alertCategories(name);
      for (const category of categories) {
        // AB#ST-001, criterion 2 (AC2): NCC and PAA have an application-level row and a grant-level row, each with its own count.
        // A day without a per-level snapshot keeps the alert's total count.
        const level = category.startsWith('Grants - ') ? 'GRANT' : 'APPLICATION';
        const count =
          categories.length > 1
            ? levelCount.get(`${String(r.date)}\u0000${String(r.code)}\u0000${level}`) ?? Number(r.count)
            : Number(r.count);
        out.push({ date: String(r.date), category, subCategory: catalogue.alertSubCategory(name), count });
      }
    }
    // AB#ST-001, criterion 5 (BR-MET-06): payment request statuses as rows. "Due in 1 Day" is shown as "Due Soon".
    for (const r of statusRows) {
      const status = String(r.status);
      out.push({
        date: String(r.date),
        category: PAYMENT_REQUEST_CATEGORY,
        subCategory: status === 'Due in 1 Day' ? 'Due Soon' : status,
        count: Number(r.count),
      });
    }
    // AB#ST-001, criterion 3: within one date, Category ascending, then Sub-Category ascending; newest date first.
    return out.sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        a.category.localeCompare(b.category) ||
        a.subCategory.localeCompare(b.subCategory)
    );
  } finally {
    db.close();
  }
}

const PAYMENT_REQUEST_CATEGORY = 'Payment Requests';

export interface AlertMetricFilters {
  dateFrom: string; // yyyy-mm-dd (first day of the range, inclusive), or '' for no start
  dateTo: string; // yyyy-mm-dd (last day of the range, inclusive), or '' for no end
  category: string; // '' for every category
  subCategory: string; // '' for every sub-category
  search: string; // text searched in Category and Sub-Category, '' for none
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// AB#ST-001, criteria 2-3 (U-13.1, AC5, AC7): the Filters and the search of the grid, read from the query string. The date range
// is "dateFrom" and "dateTo"; a date that is not a yyyy-mm-dd day is ignored (no bound). A range given back to front is swapped.
export function alertMetricFiltersFrom(p: URLSearchParams): AlertMetricFilters {
  const pick = (key: string): string => {
    const v = (p.get(key) ?? '').trim();
    return DATE_PATTERN.test(v) ? v : '';
  };
  let dateFrom = pick('dateFrom');
  let dateTo = pick('dateTo');
  if (dateFrom !== '' && dateTo !== '' && dateFrom > dateTo) [dateFrom, dateTo] = [dateTo, dateFrom];
  return {
    dateFrom,
    dateTo,
    category: (p.get('category') ?? '').trim().slice(0, 200),
    subCategory: (p.get('subCategory') ?? '').trim().slice(0, 200),
    search: (p.get('q') ?? '').trim().slice(0, 100),
  };
}

// AB#ST-001, criteria 2-3: the rows that match every filter. The search (case-insensitive) matches Category or Sub-Category.
export function filterAlertMetricRows(rows: readonly AlertMetricRow[], f: AlertMetricFilters): AlertMetricRow[] {
  const q = f.search.toLowerCase();
  return rows.filter(
    (r) =>
      (f.dateFrom === '' || r.date >= f.dateFrom) &&
      (f.dateTo === '' || r.date <= f.dateTo) &&
      (f.category === '' || r.category === f.category) &&
      (f.subCategory === '' || r.subCategory === f.subCategory) &&
      (q === '' || r.category.toLowerCase().includes(q) || r.subCategory.toLowerCase().includes(q))
  );
}

// AB#ST-001, criteria 2-3: the choices of the Category and Sub-Category filters.
export function alertMetricOptions(rows: readonly AlertMetricRow[]): { categories: string[]; subCategories: string[] } {
  const sorted = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));
  return {
    categories: sorted(rows.map((r) => r.category)),
    subCategories: sorted(rows.map((r) => r.subCategory)),
  };
}

export interface AlertMetricSeries {
  label: string; // the alert type name
  values: number[]; // the daily count, one per day of the window (0 when no row)
}

// AB#ST-001, criterion 4: every alert type of the catalogue (catalogue types and the alerts PAM calculates), by its Sub-Category
// display name (the label the metric rows use).
export function alertMetricTypeNames(): string[] {
  const catalogue = alertCatalogueModule();
  return [
    ...catalogue.ALERT_TYPE_CATALOGUE.map((t) => catalogue.alertSubCategory(t.name)),
    ...catalogue.CALCULATED_ALERT_TYPES.map((t) => catalogue.alertSubCategory(t.name)),
  ];
}

// AB#ST-001, criterion 1: the 6-month trend, one daily series per alert type. Every name in `typeNames` gets a series, even with no
// rows in the window (its daily values are 0); alert types that appear only in `rows` get a series too. The chart is built from the
// unfiltered rows, so the filters of the grid do not change it.
export function alertMetricSeries(
  rows: readonly AlertMetricRow[],
  days: readonly string[],
  typeNames: readonly string[] = []
): AlertMetricSeries[] {
  const dayIndex = new Map(days.map((d, i) => [d, i] as const));
  const byType = new Map<string, number[]>();
  const seriesFor = (label: string): number[] => {
    let values = byType.get(label);
    if (values === undefined) {
      values = days.map(() => 0);
      byType.set(label, values);
    }
    return values;
  };
  for (const name of typeNames) seriesFor(name);
  for (const r of rows) {
    // AB#ST-001, AC2: the grant-level copy of NCC and PAA is not added again, so each alert is counted once in the trend.
    if (r.category === 'Grants - Application Alerts') continue;
    const i = dayIndex.get(r.date);
    if (i === undefined) continue;
    seriesFor(r.subCategory)[i] += r.count;
  }
  return [...byType.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, values]) => ({ label, values }));
}
