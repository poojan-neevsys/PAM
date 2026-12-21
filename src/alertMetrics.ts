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
// Grid columns: Date, Category, Sub-Category, Count. Category is the alert's display label (the catalogue label), and
// Sub-Category is the alert type name, as in the Management alert grids.
// Assumption: the category of an alert is its catalogue display label and its sub-category is its alert type name.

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

// AB#ST-001, criterion 1: the stored daily counts of the window (every alert type that has a snapshot row), newest day first.
export function readAlertMetricRows(dbPath: string, range: AlertMetricRange): AlertMetricRow[] {
  const db = new DatabaseSync(dbPath);
  try {
    nightlyAlertRefreshModule().ensureAlertSchema(db);
    alertMetricsSnapshotModule().ensureAlertMetricSchema(db);
    const rows = db
      .prepare(
        `SELECT m.METRIC_DATE AS date, COALESCE(t.NAME, m.ALERT_TYPE_CODE) AS name, m.METRIC_COUNT AS count
         FROM GMPA_METRIC m LEFT JOIN GMPA_ALERT_TYPE t ON t.CODE = m.ALERT_TYPE_CODE
         WHERE m.METRIC_DATE >= ? AND m.METRIC_DATE <= ?
         ORDER BY m.METRIC_DATE DESC, name ASC`
      )
      .all(range.start, range.end) as unknown as { date: string; name: string; count: number }[];
    const catalogue = alertCatalogueModule();
    return rows.map((r) => ({
      date: String(r.date),
      category: catalogue.alertDisplayLabel(String(r.name)),
      subCategory: String(r.name),
      count: Number(r.count),
    }));
  } finally {
    db.close();
  }
}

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

// AB#ST-001, criterion 1: every alert type of the catalogue (catalogue types and the alerts PAM calculates), by name.
export function alertMetricTypeNames(): string[] {
  const catalogue = alertCatalogueModule();
  return [
    ...catalogue.ALERT_TYPE_CATALOGUE.map((t) => t.name),
    ...catalogue.CALCULATED_ALERT_TYPES.map((t) => t.name),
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
    const i = dayIndex.get(r.date);
    if (i === undefined) continue;
    seriesFor(r.subCategory)[i] += r.count;
  }
  return [...byType.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([label, values]) => ({ label, values }));
}
