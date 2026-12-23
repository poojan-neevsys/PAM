import type { ReactNode } from 'react';
import { TrendChartPeriod } from './MetricTrend';
import { EMPTY_VALUE } from './emptyValue';
import { formatDisplayDateTime } from './displayFormat';
import { FilterDateRange, FilterIconButtons, GridFilterSelect } from './gridControls';
import { Pager } from './Pager';
import type { GridPaging } from './Pager';
import { NO_REPORT_CONTROLS, ReportFilterForm, ReportSortTh, sortReportRows } from './ReportGridControls';
import {
  NO_LICENSE_GROUP,
  lastSuccessfulSignInByUser,
  USER_LOGIN_SORT_VALUES,
  USER_LOGIN_STATUS_FILTERS,
  USER_LOGIN_STATUS_LABELS,
  USER_METRICS_TABS,
  USER_METRICS_TAB_LABELS,
  filterUserAccountMetricRows,
  filterUserAccountRows,
  USER_ACTIVITY_SORT_VALUES,
  filterUserActivityRows,
  filterUserLoginRows,
  userAccountMetricOptions,
  userAccountMetricRows,
  userActivityFilterOptions,
  userActivityGridRows,
  userLoginGridRows,
  userLoginUsernames,
} from './userMetrics';
import type { UserActivityGridRow } from './userMetrics';
import type {
  AccountStatusBar,
  DailyUsage,
  UserAccountFilters,
  UserAccountMetricFilters,
  UserAccountRow,
  UserActivityFilters,
  UserLoginFilters,
  UserLoginGridRow,
  UserMetricsData,
  UserMetricsTab,
} from './userMetrics';

const LOGIN_COLOR = '#1f6feb';
const USER_COLOR = '#2da44e';
// AB#PAM-14, U-13.4 G-MGT-18 and G-MGT-19 (AC3, AC4): teal Active User Account, yellow Inactive User Account, blue licence bars.
const ACTIVE_COLOR = '#00A3A3';
const INACTIVE_COLOR = '#F5C518';
const LICENSE_COLOR = '#1F6FEB';
const GREY_TEXT = '#6B6B6B';
const GRID_LINE = '#DDE3EA';
const AXIS_COLOR = '#9D9D9D';
const CHART_W = 720;
const CHART_H = 260;
const PAD_L = 56; // room for the count scale and its labels
const PAD_R = 16;
const PAD_T = 16;
const PAD_B = 44; // room for the labels under the chart

// AB#ST-002, criterion 1 (BR-MET-02): one stacked bar per license group, Active stacked over Inactive. The bar total is all accounts
// of the group. Values are numbers and labels are rendered as text (React escapes them).
function AccountStatusChart({ bars }: { bars: AccountStatusBar[] }) {
  if (bars.length === 0) {
    return <p role="status">No user accounts have been recorded.</p>;
  }
  const yMax = Math.max(1, ...bars.map((b) => b.total));
  const innerW = CHART_W - PAD_L - PAD_R;
  const innerH = CHART_H - PAD_T - PAD_B;
  const slot = innerW / bars.length;
  const barW = Math.min(80, slot * 0.6);
  const baseY = PAD_T + innerH;
  const yOf = (v: number): number => PAD_T + innerH - (v / yMax) * innerH;
  const yTicks = [...new Set([0, Math.ceil(yMax / 2), yMax])];
  return (
    <>
      <svg role="img" aria-labelledby="um-bar-title" focusable="false" width="100%" viewBox={`0 0 ${CHART_W} ${CHART_H}`}>
        <title id="um-bar-title">User account status by license group: Active over Inactive, total is all accounts of the group</title>
        {yTicks.map((t) => (
          <g key={`y-${t}`}>
            <line x1={PAD_L} x2={CHART_W - PAD_R} y1={yOf(t)} y2={yOf(t)} stroke="#DDE3EA" />
            <text x={PAD_L - 6} y={yOf(t)} textAnchor="end" dominantBaseline="middle" fontSize={11}>
              {t}
            </text>
          </g>
        ))}
        <line x1={PAD_L} x2={PAD_L} y1={PAD_T} y2={baseY} stroke="#9D9D9D" />
        <line x1={PAD_L} x2={CHART_W - PAD_R} y1={baseY} y2={baseY} stroke="#9D9D9D" />
        {bars.map((b, i) => {
          const x = PAD_L + i * slot + (slot - barW) / 2;
          const inactiveH = (b.inactive / yMax) * innerH;
          const activeH = (b.active / yMax) * innerH;
          return (
            <g key={b.licenseGroup}>
              <rect x={x} y={baseY - inactiveH} width={barW} height={inactiveH} fill={INACTIVE_COLOR}>
                <title>{`${b.licenseGroup} Inactive User Account: ${b.inactive}`}</title>
              </rect>
              <rect x={x} y={baseY - inactiveH - activeH} width={barW} height={activeH} fill={ACTIVE_COLOR}>
                <title>{`${b.licenseGroup} Active User Account: ${b.active}`}</title>
              </rect>
              {/* AB#PAM-14, U-13.4 G-MGT-19 (AC4): value labels in the segments (a segment with no accounts has no label). */}
              {b.inactive > 0 ? (
                <text x={x + barW / 2} y={baseY - inactiveH / 2} textAnchor="middle" dominantBaseline="middle" fontSize={11}>
                  {b.inactive}
                </text>
              ) : null}
              {b.active > 0 ? (
                <text x={x + barW / 2} y={baseY - inactiveH - activeH / 2} textAnchor="middle" dominantBaseline="middle" fontSize={11}>
                  {b.active}
                </text>
              ) : null}
              <text x={x + barW / 2} y={yOf(b.total) - 4} textAnchor="middle" fontSize={11}>
                {b.total}
              </text>
              <text x={x + barW / 2} y={baseY + 16} textAnchor="middle" fontSize={11}>
                {b.licenseGroup}
              </text>
            </g>
          );
        })}
      </svg>
      <ul className="chart-legend" style={{ listStyle: 'none', paddingLeft: 0 }}>
        <li>
          <span aria-hidden="true" style={{ display: 'inline-block', width: 12, height: 12, background: ACTIVE_COLOR, marginRight: 6 }} />
          Active User Account
        </li>
        <li>
          <span aria-hidden="true" style={{ display: 'inline-block', width: 12, height: 12, background: INACTIVE_COLOR, marginRight: 6 }} />
          Inactive User Account
        </li>
      </ul>
    </>
  );
}

// AB#PAM-14, U-13.4 G-MGT-18 and G-MGT-19: a white card with a bold title and a grey subtitle, as on the Metrics Dashboard.
function UserMetricCard({ id, title, subtitle, children }: { id: string; title: string; subtitle: string; children: ReactNode }) {
  return (
    <section className="card" aria-labelledby={id} style={{ margin: 0, background: '#FFFFFF' }}>
      <h2 id={id} style={{ fontSize: 13, fontWeight: 'bold', margin: 0 }}>
        {title}
      </h2>
      <p style={{ fontSize: 12, color: GREY_TEXT, margin: '2px 0 8px' }}>{subtitle}</p>
      {children}
    </section>
  );
}

// AB#PAM-14, U-13.4 G-MGT-18 (AC3): one blue bar per licence group, with its count above the bar and the group name under it.
function LicenseDistributionChart({ bars }: { bars: { licenseGroup: string; count: number }[] }) {
  if (bars.length === 0) {
    return <p role="status">No licences have been assigned.</p>;
  }
  const yMax = Math.max(1, ...bars.map((b) => b.count));
  const innerW = CHART_W - PAD_L - PAD_R;
  const innerH = CHART_H - PAD_T - PAD_B;
  const slot = innerW / bars.length;
  const barW = Math.min(80, slot * 0.6);
  const baseY = PAD_T + innerH;
  const yOf = (v: number): number => PAD_T + innerH - (v / yMax) * innerH;
  const yTicks = [...new Set([0, Math.ceil(yMax / 2), yMax])];
  return (
    <>
      <svg role="img" aria-labelledby="um-license-title" focusable="false" width="100%" viewBox={`0 0 ${CHART_W} ${CHART_H}`}>
        <title id="um-license-title">Licences assigned per licence group</title>
        {yTicks.map((t) => (
          <g key={`y-${t}`}>
            <line x1={PAD_L} x2={CHART_W - PAD_R} y1={yOf(t)} y2={yOf(t)} stroke={GRID_LINE} />
            <text x={PAD_L - 6} y={yOf(t)} textAnchor="end" dominantBaseline="middle" fontSize={11}>
              {t}
            </text>
          </g>
        ))}
        <line x1={PAD_L} x2={PAD_L} y1={PAD_T} y2={baseY} stroke={AXIS_COLOR} />
        <line x1={PAD_L} x2={CHART_W - PAD_R} y1={baseY} y2={baseY} stroke={AXIS_COLOR} />
        {bars.map((b, i) => {
          const x = PAD_L + i * slot + (slot - barW) / 2;
          return (
            <g key={b.licenseGroup}>
              <rect x={x} y={yOf(b.count)} width={barW} height={baseY - yOf(b.count)} fill={LICENSE_COLOR}>
                <title>{`${b.licenseGroup}: ${b.count}`}</title>
              </rect>
              <text x={x + barW / 2} y={yOf(b.count) - 4} textAnchor="middle" fontSize={11}>
                {b.count}
              </text>
              <text x={x + barW / 2} y={baseY + 16} textAnchor="middle" fontSize={11}>
                {b.licenseGroup}
              </text>
            </g>
          );
        })}
      </svg>
      <ul className="chart-legend" style={{ listStyle: 'none', paddingLeft: 0 }}>
        <li>
          <span aria-hidden="true" style={{ display: 'inline-block', width: 12, height: 12, background: LICENSE_COLOR, marginRight: 6 }} />
          # Licenses Assigned per Group
        </li>
      </ul>
    </>
  );
}

// AB#PAM-14, U-13.4 G-MGT-20 and G-MGT-21 (AC5, AC6): one line over the months of the window, a data label on every point, and the
// legend at the bottom. The values are numbers and are rendered as text (React escapes them).
function MonthlyLineChart({
  id,
  title,
  points,
  color,
  legend,
}: {
  id: string;
  title: string;
  points: { month: string; value: number }[];
  color: string;
  legend: string;
}) {
  if (points.length === 0) {
    return <p role="status">No months have been recorded.</p>;
  }
  const yMax = Math.max(1, ...points.map((p) => p.value));
  const innerW = CHART_W - PAD_L - PAD_R;
  const innerH = CHART_H - PAD_T - PAD_B;
  const xOf = (i: number): number => (points.length <= 1 ? PAD_L + innerW / 2 : PAD_L + (i / (points.length - 1)) * innerW);
  const yOf = (v: number): number => PAD_T + innerH - (v / yMax) * innerH;
  const yTicks = [...new Set([0, Math.ceil(yMax / 2), yMax])];
  return (
    <>
      <svg role="img" aria-labelledby={`${id}-title`} focusable="false" width="100%" viewBox={`0 0 ${CHART_W} ${CHART_H}`}>
        <title id={`${id}-title`}>{title}</title>
        {yTicks.map((t) => (
          <g key={`y-${t}`}>
            <line x1={PAD_L} x2={CHART_W - PAD_R} y1={yOf(t)} y2={yOf(t)} stroke={GRID_LINE} />
            <text x={PAD_L - 6} y={yOf(t)} textAnchor="end" dominantBaseline="middle" fontSize={11}>
              {t}
            </text>
          </g>
        ))}
        <line x1={PAD_L} x2={PAD_L} y1={PAD_T} y2={PAD_T + innerH} stroke={AXIS_COLOR} />
        <line x1={PAD_L} x2={CHART_W - PAD_R} y1={PAD_T + innerH} y2={PAD_T + innerH} stroke={AXIS_COLOR} />
        {points.map((p, i) => (
          <text key={`x-${p.month}`} x={xOf(i)} y={CHART_H - PAD_B + 16} textAnchor="middle" fontSize={11}>
            {p.month}
          </text>
        ))}
        {points.length > 1 ? (
          <polyline fill="none" stroke={color} strokeWidth={2} points={points.map((p, i) => `${xOf(i)},${yOf(p.value)}`).join(' ')} />
        ) : null}
        {points.map((p, i) => (
          <g key={`pt-${p.month}`}>
            <circle cx={xOf(i)} cy={yOf(p.value)} r={3} fill={color} />
            <text x={xOf(i)} y={yOf(p.value) - 8} textAnchor="middle" fontSize={11}>
              {p.value}
            </text>
          </g>
        ))}
      </svg>
      <ul className="chart-legend" style={{ listStyle: 'none', paddingLeft: 0 }}>
        <li>
          <span aria-hidden="true" style={{ display: 'inline-block', width: 12, height: 12, background: color, marginRight: 6 }} />
          {legend}
        </li>
      </ul>
    </>
  );
}

// AB#ST-002, criterion 2 (FR-MGT-06): logins per day and distinct users per day over the 6-month window, as two lines.
function DailyUsageChart({ daily }: { daily: DailyUsage[] }) {
  const max = daily.reduce((m, d) => Math.max(m, d.logins, d.users), 0);
  const yMax = max > 0 ? max : 1;
  const innerW = CHART_W - PAD_L - PAD_R;
  const innerH = CHART_H - PAD_T - PAD_B;
  const xOf = (i: number): number => (daily.length <= 1 ? PAD_L + innerW / 2 : PAD_L + (i / (daily.length - 1)) * innerW);
  const yOf = (v: number): number => PAD_T + innerH - (v / yMax) * innerH;
  const yTicks = [...new Set([0, Math.ceil(yMax / 2), yMax])];
  const xTicks = [...new Set([0, Math.floor((daily.length - 1) / 2), daily.length - 1])].filter((i) => i >= 0 && i < daily.length);
  return (
    <>
      {max === 0 ? <p role="status">No sign-ins have been recorded for the last 6 months.</p> : null}
      <svg role="img" aria-labelledby="um-daily-title" focusable="false" width="100%" viewBox={`0 0 ${CHART_W} ${CHART_H}`}>
        <title id="um-daily-title">Logins and distinct users per day over the last 6 months, by date</title>
        {yTicks.map((t) => (
          <g key={`y-${t}`}>
            <line x1={PAD_L} x2={CHART_W - PAD_R} y1={yOf(t)} y2={yOf(t)} stroke="#DDE3EA" />
            <text x={PAD_L - 6} y={yOf(t)} textAnchor="end" dominantBaseline="middle" fontSize={11}>
              {t}
            </text>
          </g>
        ))}
        <line x1={PAD_L} x2={PAD_L} y1={PAD_T} y2={PAD_T + innerH} stroke="#9D9D9D" />
        <line x1={PAD_L} x2={CHART_W - PAD_R} y1={PAD_T + innerH} y2={PAD_T + innerH} stroke="#9D9D9D" />
        {xTicks.map((i) => (
          <text
            key={`x-${i}`}
            x={xOf(i)}
            y={CHART_H - PAD_B + 16}
            textAnchor={i === 0 ? 'start' : i === daily.length - 1 ? 'end' : 'middle'}
            fontSize={11}
          >
            {daily[i]?.date}
          </text>
        ))}
        <text x={PAD_L + innerW / 2} y={CHART_H - 6} textAnchor="middle" fontSize={11}>
          Date
        </text>
        <polyline
          fill="none"
          stroke={LOGIN_COLOR}
          strokeWidth={2}
          points={daily.map((d, i) => `${xOf(i)},${yOf(d.logins)}`).join(' ')}
        >
          <title>Logins per day</title>
        </polyline>
        <polyline
          fill="none"
          stroke={USER_COLOR}
          strokeWidth={2}
          points={daily.map((d, i) => `${xOf(i)},${yOf(d.users)}`).join(' ')}
        >
          <title>Distinct users per day</title>
        </polyline>
      </svg>
      <ul className="chart-legend" style={{ listStyle: 'none', paddingLeft: 0 }}>
        <li>
          <span aria-hidden="true" style={{ display: 'inline-block', width: 12, height: 12, background: LOGIN_COLOR, marginRight: 6 }} />
          Logins per day
        </li>
        <li>
          <span aria-hidden="true" style={{ display: 'inline-block', width: 12, height: 12, background: USER_COLOR, marginRight: 6 }} />
          Distinct users per day
        </li>
      </ul>
    </>
  );
}

// AB#ST-007, criterion 1 (FR-MGT-07): the 6-month trend of the User Metrics view (logins and distinct users per day, and the
// monthly counts). Read-only; used by User Metrics and by the user part of Combined Metrics.
export function UserMetricsSummary({ data }: { data: UserMetricsData }) {
  return (
    <section className="card" aria-labelledby="um-trend-h">
      <h2 id="um-trend-h">6-month trend</h2>
      <DailyUsageChart daily={data.daily} />
      <TrendChartPeriod audience="management" />
      <table>
        <caption>Logins, interactions, page visits and record visits per month</caption>
        <thead>
          <tr>
            <th scope="col">Month</th>
            <th scope="col">Logins</th>
            <th scope="col">Interactions</th>
            <th scope="col">Page visits</th>
            <th scope="col">Record visits</th>
          </tr>
        </thead>
        <tbody>
          {data.monthly.map((m) => (
            <tr key={m.month}>
              <th scope="row">{m.month}</th>
              <td>{m.logins}</td>
              <td>{m.interactions}</td>
              <td>{m.pageVisits}</td>
              <td>{m.recordVisits}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

// AB#ST-002, criteria 1-2: the User Metrics page. Read-only; administrators only (route policy in server.ts).
// AB#PAM-14, U-14.1 G-MGT-27 (AC6): a group list, one group per line in uppercase; the dash when the list is empty.
function GroupLines({ groups }: { groups: string[] }) {
  if (groups.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <>
      {groups.map((g) => (
        <span key={g} style={{ display: 'block' }}>
          {g.toUpperCase()}
        </span>
      ))}
    </>
  );
}

// AB#PAM-14, U-14.1 G-MGT-27 (AC5): the Last Login Date & Time as "M/D/YYYY h:mm AM/PM EST" (or EDT in summer); the dash when none.
function formatLastLogin(iso: string | undefined): string {
  const shown = formatDisplayDateTime(iso);
  const ms = iso === undefined ? Number.NaN : Date.parse(iso);
  if (Number.isNaN(ms)) return shown;
  const zone = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'short' })
    .formatToParts(new Date(ms))
    .find((p) => p.type === 'timeZoneName')?.value ?? '';
  return zone === '' ? shown : `${shown} ${zone}`;
}

// AB#PAM-14, U-14.1 G-MGT-26 (AC4): the User Accounts rows the filters keep, as CSV for the Export link (groups separated by "; ").
function userAccountsCsv(rows: UserAccountRow[], lastLogins: ReadonlyMap<string, string>): string {
  const cell = (v: string): string => {
    // A value a spreadsheet could read as a formula is prefixed with an apostrophe.
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const upper = (groups: string[]) => groups.map((g) => g.toUpperCase()).join('; ');
  const lines = [['Username', 'Status', 'Last Login Date & Time', 'Portfolio Groups', 'Role Groups', 'All Groups'].map(cell).join(',')];
  for (const a of rows) {
    lines.push(
      [
        a.username,
        a.status === 'active' ? 'Active' : 'Inactive',
        formatLastLogin(lastLogins.get(a.username.trim().toLowerCase())),
        upper(a.portfolioGroups),
        upper(a.roleGroups),
        upper(a.allGroups),
      ]
        .map(cell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

// AB#PAM-15, G-MGT-28 (AC1) and G-MGT-30 (AC3): the User Logins rows the filters keep, as CSV for the Export link (the date-times as
// the grid shows them).
function userLoginsCsv(rows: UserLoginGridRow[]): string {
  const cell = (v: string): string => {
    // A value a spreadsheet could read as a formula is prefixed with an apostrophe.
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const shownAt = (iso: string): string => (iso === '' ? '' : formatLastLogin(iso));
  const header = [
    'Username', 'Log In Date & Time', 'Last Activity Date & Time', 'Log Out Date & Time', 'User Activity Duration', 'Session Duration',
    'Logout Reason', 'Status', 'Source IP', 'Location', 'Browser Info', 'User UUID', 'Session UUID',
  ];
  const lines = [header.map(cell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.username, shownAt(r.loginAt), shownAt(r.lastActivityAt), shownAt(r.logoutAt), r.userActivityDuration, r.sessionDuration,
        r.logoutReason, r.status, r.sourceIp, r.location, r.browserInfo, r.userUuid, r.sessionUuid,
      ]
        .map(cell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

// AB#PAM-15, G-MGT-32 (AC1): the User Activity rows the filters keep, as CSV for the Export link (the Timestamp as the grid shows it).
function userActivityCsv(rows: UserActivityGridRow[]): string {
  const cell = (v: string): string => {
    // A value a spreadsheet could read as a formula is prefixed with an apostrophe.
    const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const header = [
    'Timestamp', 'Username', 'Action Type', 'Record Type Name', 'Record Type URL Stub', 'Identifier', 'View', 'Filter', 'Environment',
    'Site URL Stub',
  ];
  const lines = [header.map(cell).join(',')];
  for (const r of rows) {
    lines.push(
      [
        r.timestamp === '' ? '' : formatLastLogin(r.timestamp), r.username, r.type, r.recordTypeName, r.recordTypeUrlStub, r.identifier,
        r.view, r.filter, r.environment, r.siteUrlStub,
      ]
        .map(cell)
        .join(',')
    );
  }
  return lines.join('\r\n');
}

// AB#ST-002, criteria 1-2: the page's props. accountFilters are the User Accounts grid's Status and Username filters.
// AB#ST-005, criteria 2-3: activityFilters are the User Activity grid's filters and search.
// AB#ST-007, criterion 1 (FR-MGT-07): the complete User Metrics view without the page wrapper, so Combined Metrics can embed it.
export function UserMetricsView({
  data,
  tab,
  path,
  accountFilters = { status: 'active', username: '' },
  metricFilters = { date: '', category: '', subCategory: '' },
  activityFilters = { from: '', to: '', username: '', type: '', recordTypeName: '', search: '', sortDir: 'desc' },
  loginFilters = { from: '', to: '', username: '', status: 'succeeded', search: '', sortKey: 'loginAt', sortDir: 'desc' },
  licenseCapacity,
  activityPaging,
}: {
  data: UserMetricsData;
  tab: UserMetricsTab;
  path: string;
  accountFilters?: UserAccountFilters;
  metricFilters?: UserAccountMetricFilters;
  activityFilters?: UserActivityFilters;
  loginFilters?: UserLoginFilters;
  // AB#PAM-18, criteria 1-2: the paging of the User Activity rows (the current page and the links to the others).
  activityPaging?: GridPaging;
  // AB#PAM-14, U-13.4 G-MGT-18 (AC3): the total licences (M) of the licence-distribution subtitle. Not stored in the data; when the
  // caller does not supply it, M is the number of licences assigned (so nothing is shown as remaining).
  licenseCapacity?: number;
}) {
  // AB#ST-005, criteria 1-3: the User Activity grid rows, the filter choices and the rows that match the filters.
  const activityRows = userActivityGridRows(data.activity);
  const activityOptions = userActivityFilterOptions(activityRows);
  // AB#PAM-15, G-MGT-35 (AC3): the shown rows are sorted by the Timestamp, newest first by default.
  const activitySort = { key: 'timestamp', dir: activityFilters.sortDir };
  const shownActivityRows = sortReportRows(filterUserActivityRows(activityRows, activityFilters), activitySort, USER_ACTIVITY_SORT_VALUES);
  // The User Activity link with its filters and sort: the Timestamp header, Refresh and Export keep them.
  const activityQuery = new URLSearchParams({ tab: 'activity', sort: 'timestamp', dir: activityFilters.sortDir });
  if (activityFilters.search !== '') activityQuery.set('q', activityFilters.search);
  if (activityFilters.from !== '') activityQuery.set('activityFrom', activityFilters.from);
  if (activityFilters.to !== '') activityQuery.set('activityTo', activityFilters.to);
  if (activityFilters.username !== '') activityQuery.set('activityUsername', activityFilters.username);
  if (activityFilters.type !== '') activityQuery.set('activityType', activityFilters.type);
  if (activityFilters.recordTypeName !== '') activityQuery.set('activityRecordTypeName', activityFilters.recordTypeName);
  const activityLink = `${path}?${activityQuery.toString()}`;
  // AB#PAM-15, G-MGT-32 (AC1): Export downloads the shown User Activity rows as CSV (only on the User Activity tab).
  const activityCsvHref = tab === 'activity' ? `data:text/csv;charset=utf-8,${encodeURIComponent(userActivityCsv(shownActivityRows))}` : undefined;
  // AB#ST-004, criteria 1-2: the User Account metrics grid rows, the filter choices and the rows that match the filters.
  const metricRows = userAccountMetricRows(data.daily);
  const metricOptions = userAccountMetricOptions(metricRows);
  const shownMetricRows = filterUserAccountMetricRows(metricRows, metricFilters);
  // AB#ST-006, criteria 1-2 (FR-MGT-06): the User Logins grid rows, the Username choices and the rows that match the filters.
  const loginRows = userLoginGridRows(data.logins, data.loginActivity ?? []);
  // AB#R-38, criterion 3: the Username choices come from the grouped query when the data carries them.
  const loginUsernames = data.loginUsernames ?? userLoginUsernames(loginRows);
  // AB#PAM-15, G-MGT-28 (AC1) and G-MGT-29 (AC2): the shown rows are sorted by the chosen column (Log In Date & Time, newest first, by default).
  const loginSort = { key: loginFilters.sortKey, dir: loginFilters.sortDir };
  const shownLoginRows = sortReportRows(filterUserLoginRows(loginRows, loginFilters), loginSort, USER_LOGIN_SORT_VALUES);
  // The User Logins link with its filters and sort: the sort headers, Refresh and Export keep them.
  const loginQuery = new URLSearchParams({ tab: 'logins', sort: loginFilters.sortKey, dir: loginFilters.sortDir });
  if (loginFilters.search !== '') loginQuery.set('q', loginFilters.search);
  if (loginFilters.from !== '') loginQuery.set('loginFrom', loginFilters.from);
  if (loginFilters.to !== '') loginQuery.set('loginTo', loginFilters.to);
  if (loginFilters.username !== '') loginQuery.set('loginUsername', loginFilters.username);
  loginQuery.set('loginStatus', loginFilters.status);
  const loginLink = `${path}?${loginQuery.toString()}`;
  // AB#PAM-15, G-MGT-28 (AC1): Export downloads the shown User Logins rows as CSV (only on the User Logins tab).
  const loginsCsvHref = tab === 'logins' ? `data:text/csv;charset=utf-8,${encodeURIComponent(userLoginsCsv(shownLoginRows))}` : undefined;
  // AB#PAM-14, U-13.4 G-MGT-18 (AC3): licences assigned per group and the figures of the card subtitle: N assigned, M total,
  // K remaining. AB#PAM-18, criterion 3 (R-44): assigned means active accounts only; the total is the pam.licenses.total setting;
  // remaining is the total minus assigned, never below 0.
  const licenseBars = data.accountBars
    .filter((b) => b.licenseGroup !== NO_LICENSE_GROUP)
    .map((b) => ({ licenseGroup: b.licenseGroup, count: b.active }));
  const licensesAssigned = data.accountBars
    .filter((b) => b.licenseGroup !== NO_LICENSE_GROUP)
    .reduce((sum, b) => sum + b.active, 0);
  const licensesTotal = licenseCapacity ?? licensesAssigned;
  const licensesRemaining = Math.max(0, licensesTotal - licensesAssigned);
  // AB#PAM-14, U-14.1 G-MGT-26 (AC4): the User Accounts rows the filters keep; Export downloads those rows as CSV.
  const accountsCsvHref = `data:text/csv;charset=utf-8,${encodeURIComponent(
    userAccountsCsv(filterUserAccountRows(data.accounts, accountFilters), data.lastLogins ?? lastSuccessfulSignInByUser(data.logins))
  )}`;
  return (
    <>
      {/* AB#PAM-14, U-14.1 G-MGT-22 and G-MGT-23 (AC1, AC2): the pill tab row is the first thing under the top bar. */}
      <nav aria-label="User Metrics views" className="view-tabs">
        {USER_METRICS_TABS.map((t) => (
          <a
            key={t}
            href={`${path}?tab=${t}`}
            aria-current={t === tab ? 'page' : undefined}
            className={t === tab ? 'active' : undefined}
          >
            {USER_METRICS_TAB_LABELS[t]}
          </a>
        ))}
      </nav>
      {/* AB#PAM-14, U-14.1 G-MGT-25 (AC3): the 6-month trend card belongs to the User Account metrics tab only. */}
      {tab === 'metrics' ? <UserMetricsSummary data={data} /> : null}
      {/* AB#PAM-14, U-14.1 G-MGT-25 (AC3): one white card titled User Accounts. */}
      {tab === 'accounts' ? (
        <section className="card" aria-labelledby="um-accounts-h">
          <h2 id="um-accounts-h">User Accounts</h2>
          {/* AB#ST-003, criteria 1-2 (FR-MGT-03) and AB#PAM-14, U-14.1 G-MGT-26 (AC4): Status filter (default Active) and Username
              search; Export, Saved filters and Refresh sit at the far right. A GET form keeps the tab. */}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, justifyContent: 'space-between' }}>
            <form method="get" action={path} role="search" aria-label="Filter User Accounts" style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
              <input type="hidden" name="tab" value="accounts" />
              <div>
                <label htmlFor="ua-status">Status</label>{' '}
                <select id="ua-status" name="status" defaultValue={accountFilters.status} style={{ fontWeight: 'bold' }}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="all">All</option>
                </select>
              </div>
              <div>
                <label htmlFor="ua-q">Search</label>{' '}
                <input id="ua-q" type="search" name="q" defaultValue={accountFilters.username} />
              </div>
              <button type="submit">SEARCH</button>
            </form>
            {/* AB#PAM-14, U-14.1 G-MGT-26 (AC4): Export (CSV of the shown rows), Saved filters (Clear Filters) and Refresh sit at the
                far right, as the shared icon buttons. */}
            <FilterIconButtons
              idPrefix="ua"
              exportHref={accountsCsvHref}
              exportLabel="Export user accounts to CSV"
              clearHref={`${path}?tab=accounts`}
              refreshHref={`${path}?tab=accounts&status=${accountFilters.status}&q=${encodeURIComponent(accountFilters.username)}`}
            />
          </div>
          {/* AB#ST-003, criterion 1 and AB#PAM-14, U-14.1 G-MGT-27 (AC5, AC6): the grid and its six column headers always render; empty
              states are shown in the body. */}
          {(() => {
            const rows = filterUserAccountRows(data.accounts, accountFilters);
            // AB#R-38, criterion 3: the Last Login values come from the grouped query when the data carries them.
            const lastLogins = data.lastLogins ?? lastSuccessfulSignInByUser(data.logins);
            return (
              <div className="table-scroll">
                <table>
                  <caption>User Accounts</caption>
                  <thead>
                    <tr>
                      <th scope="col">Username</th>
                      <th scope="col">Status</th>
                      <th scope="col">Last Login Date &amp; Time</th>
                      <th scope="col">Portfolio Groups</th>
                      <th scope="col">Role Groups</th>
                      <th scope="col">All Groups</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.accounts.length === 0 ? (
                      <tr>
                        <td colSpan={6} role="status">No user accounts have been recorded.</td>
                      </tr>
                    ) : rows.length === 0 ? (
                      <tr>
                        <td colSpan={6} role="status">No user accounts match the filters.</td>
                      </tr>
                    ) : (
                      rows.map((a) => (
                        <tr key={a.username}>
                          <td>
                            <a
                              href={`${path}?tab=accounts&status=${accountFilters.status}&q=${encodeURIComponent(a.username)}`}
                              style={{ textDecoration: 'underline dotted' }}
                            >
                              {a.username}
                            </a>
                          </td>
                          <td>{a.status === 'active' ? 'Active' : 'Inactive'}</td>
                          <td>{formatLastLogin(lastLogins.get(a.username.trim().toLowerCase()))}</td>
                          <td><GroupLines groups={a.portfolioGroups} /></td>
                          <td><GroupLines groups={a.roleGroups} /></td>
                          <td><GroupLines groups={a.allGroups} /></td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            );
          })()}
        </section>
      ) : null}
      {tab === 'metrics' ? (
        <section aria-labelledby="um-metrics-h" className="card">
          <h2 id="um-metrics-h">User Metrics</h2>
          {/* AB#PAM-14, U-13.4 G-MGT-18 to G-MGT-21 (AC3 to AC6): the four User Metrics cards, in Appian order. */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 16, marginBottom: 16 }}>
            <UserMetricCard
              id="um-license-h"
              title="User License Distribution"
              subtitle={`By assigned licence group (Currently ${licensesAssigned} of ${licensesTotal} total licenses assigned; ${licensesRemaining} remaining)`}
            >
              <LicenseDistributionChart bars={licenseBars} />
            </UserMetricCard>
            <UserMetricCard id="um-status-h" title="User Account Status" subtitle="By assigned licence group, Active vs. Inactive Users">
              <AccountStatusChart bars={data.accountBars} />
            </UserMetricCard>
            <UserMetricCard id="um-logins-month-h" title="User Logins per Month" subtitle="Summary of login counts to PAM">
              <MonthlyLineChart
                id="um-logins-month"
                title="User logins per month"
                points={data.monthly.map((m) => ({ month: m.month, value: m.logins }))}
                color={LOGIN_COLOR}
                legend="User Logins per Month"
              />
            </UserMetricCard>
            <UserMetricCard
              id="um-distinct-month-h"
              title="Distinct User Logins per Month"
              subtitle="Summary of login counts to PAM by distinct users"
            >
              <MonthlyLineChart
                id="um-distinct-month"
                title="Distinct user logins per month"
                points={data.monthly.map((m) => ({ month: m.month, value: m.users }))}
                color={USER_COLOR}
                legend="Distinct User Logins per Month"
              />
            </UserMetricCard>
          </div>
          {data.accountBars.length === 0 ? null : (
            <div className="table-scroll">
              <table>
                <caption>User Account Status by license group</caption>
                <thead>
                  <tr>
                    <th scope="col">License group</th>
                    <th scope="col">Active</th>
                    <th scope="col">Inactive</th>
                    <th scope="col">Total</th>
                  </tr>
                </thead>
                <tbody>
                  {data.accountBars.map((b) => (
                    <tr key={b.licenseGroup}>
                      <th scope="row">{b.licenseGroup}</th>
                      <td>{b.active}</td>
                      <td>{b.inactive}</td>
                      <td>{b.total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {/* AB#ST-004, criteria 1-2 (FR-MGT-04): the User Account metrics grid (Date, Category, Sub-Category, Count) with its
              Date, Category and Sub-Category filters; a GET form keeps the tab. */}
          <h2 id="um-metric-grid-h">User Account metrics grid</h2>
          <form method="get" action={path} aria-label="Filters for the User Account metrics grid">
            <input type="hidden" name="tab" value="metrics" />
            <p>
              <label htmlFor="uam-date">Date</label>{' '}
              <input id="uam-date" type="date" name="date" defaultValue={metricFilters.date} />
            </p>
            <p>
              <label htmlFor="uam-category">Category</label>{' '}
              <select id="uam-category" name="category" defaultValue={metricFilters.category}>
                <option value="">All categories</option>
                {metricOptions.categories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </p>
            <p>
              <label htmlFor="uam-sub-category">Sub-Category</label>{' '}
              <select id="uam-sub-category" name="subCategory" defaultValue={metricFilters.subCategory}>
                <option value="">All sub-categories</option>
                {metricOptions.subCategories.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </p>
            <p>
              <button type="submit">Apply filters</button>{' '}
              <a href={`${path}?tab=metrics`}>Clear filters</a>
            </p>
          </form>
          <div className="table-scroll">
            <table>
              <caption>User Account metrics</caption>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Category</th>
                  <th scope="col">Sub-Category</th>
                  <th scope="col">Count</th>
                </tr>
              </thead>
              <tbody>
                {metricRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} role="status">No user account metrics have been recorded for the last 6 months.</td>
                  </tr>
                ) : shownMetricRows.length === 0 ? (
                  <tr>
                    <td colSpan={4} role="status">No user account metrics match the filters.</td>
                  </tr>
                ) : (
                  shownMetricRows.map((r, i) => (
                    <tr key={`${r.date}-${r.category}-${r.subCategory}-${i}`}>
                      <td>{r.date}</td>
                      <td>{r.category}</td>
                      <td>{r.subCategory}</td>
                      <td>{r.count}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
      {tab === 'activity' ? (
        // AB#PAM-14, U-14.1 G-MGT-25 (AC3): one white card titled User Activity.
        <section className="card" aria-labelledby="um-activity-h">
          <h2 id="um-activity-h">User Activity</h2>
          {/* AB#PAM-15, G-MGT-32 (AC1): the shared filter bar: search, TIMESTAMP range (Any - Any), USERNAME, ACTION and RECORD TYPE NAME,
              with the Export, Saved filters and Refresh icons. The filters submit at once, as on the other grids. */}
          <ReportFilterForm
            gridKey="ua"
            gridName="User Activity"
            path={path}
            hidden={{ tab: 'activity', sort: 'timestamp', dir: activityFilters.sortDir }}
            clearHref={`${path}?tab=activity`}
            controls={{ ...NO_REPORT_CONTROLS, keyword: activityFilters.search, exportHref: activityCsvHref, returnTo: activityLink }}
            rows={[['timestamp', 'username', 'type', 'recordTypeName']]}
            boxes={{
              timestamp: (
                <FilterDateRange
                  label="Timestamp"
                  fromId="ua-from"
                  fromName="activityFrom"
                  from={activityFilters.from}
                  toId="ua-to"
                  toName="activityTo"
                  to={activityFilters.to}
                />
              ),
              username: (
                <GridFilterSelect
                  id="ua-username"
                  name="activityUsername"
                  label="Username"
                  options={activityOptions.usernames.map((u) => ({ value: u, label: u }))}
                  selected={activityFilters.username}
                />
              ),
              type: (
                <GridFilterSelect
                  id="ua-type"
                  name="activityType"
                  label="Action"
                  options={activityOptions.types.map((t) => ({ value: t, label: t }))}
                  selected={activityFilters.type}
                />
              ),
              recordTypeName: (
                <GridFilterSelect
                  id="ua-record-type"
                  name="activityRecordTypeName"
                  label="Record Type Name"
                  options={activityOptions.recordTypeNames.map((t) => ({ value: t, label: t }))}
                  selected={activityFilters.recordTypeName}
                />
              ),
            }}
          />
          <div className="table-scroll">
            <table>
              <caption>User Activity, newest first</caption>
              <thead>
                {/* AB#PAM-15, G-MGT-35 (AC3): the Timestamp header is sortable; the arrow shows newest first (down) by default. */}
                <tr>
                  <ReportSortTh label="Timestamp" sortKey="timestamp" sort={activitySort} base={activityLink} />
                  <th scope="col">Username</th>
                  {/* AB#PAM-15, G-MGT-33 (AC2): the header reads "Action Type". */}
                  <th scope="col">Action Type</th>
                  <th scope="col">Record Type Name</th>
                  <th scope="col">Record Type URL Stub</th>
                  <th scope="col">Identifier</th>
                  <th scope="col">View</th>
                  <th scope="col">Filter</th>
                  <th scope="col">Environment</th>
                  <th scope="col">Site URL Stub</th>
                </tr>
              </thead>
              <tbody>
                {activityRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} role="status">No user activity has been recorded.</td>
                  </tr>
                ) : shownActivityRows.length === 0 ? (
                  <tr>
                    <td colSpan={10} role="status">No user activity matches the filters.</td>
                  </tr>
                ) : (
                  shownActivityRows.map((a, i) => (
                    <tr key={`${a.timestamp}-${i}`}>
                      {/* AB#PAM-15, G-MGT-35 (AC3): the Timestamp as "M/D/YYYY h:mm AM/PM EST" (Eastern). */}
                      <td>{a.timestamp ? formatLastLogin(a.timestamp) : EMPTY_VALUE}</td>
                      <td>{a.username}</td>
                      <td>{a.type}</td>
                      <td>{a.recordTypeName || EMPTY_VALUE}</td>
                      <td>{a.recordTypeUrlStub || EMPTY_VALUE}</td>
                      <td>{a.identifier || EMPTY_VALUE}</td>
                      <td>{a.view || EMPTY_VALUE}</td>
                      <td>{a.filter || EMPTY_VALUE}</td>
                      <td>{a.environment || EMPTY_VALUE}</td>
                      <td>{a.siteUrlStub || EMPTY_VALUE}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {/* AB#PAM-18, criteria 1-2 (R-44): the pager shows the full row count and moves between the pages of the query. */}
          {activityPaging ? (
            <Pager
              idPrefix="ua-activity"
              label="User Activity pages"
              total={data.activityTotal ?? data.activity.length}
              win={activityPaging.win}
              pageSize={activityPaging.pageSize}
              formAction={activityPaging.formAction}
              hrefFor={activityPaging.hrefFor}
              keep={activityPaging.keep}
            />
          ) : null}
        </section>
      ) : null}
      {tab === 'logins' ? (
        // AB#PAM-14, U-14.1 G-MGT-25 (AC3): one white card titled User Logins.
        <section className="card" aria-labelledby="um-logins-h">
          <h2 id="um-logins-h">User Logins</h2>
          {/* AB#PAM-15, G-MGT-28 (AC1): the shared filter bar: search, TIMESTAMP range (Any - Any), USERNAME and STATUS (default
              Succeeded), with the Export, Saved filters and Refresh icons. The filters submit at once, as on the other grids. */}
          <ReportFilterForm
            gridKey="ul"
            gridName="User Logins"
            path={path}
            hidden={{ tab: 'logins', sort: loginFilters.sortKey, dir: loginFilters.sortDir }}
            clearHref={`${path}?tab=logins`}
            controls={{ ...NO_REPORT_CONTROLS, keyword: loginFilters.search, exportHref: loginsCsvHref, returnTo: loginLink }}
            rows={[['timestamp', 'username', 'status']]}
            boxes={{
              timestamp: (
                <FilterDateRange
                  label="Timestamp"
                  fromId="ul-from"
                  fromName="loginFrom"
                  from={loginFilters.from}
                  toId="ul-to"
                  toName="loginTo"
                  to={loginFilters.to}
                />
              ),
              username: (
                <GridFilterSelect
                  id="ul-username"
                  name="loginUsername"
                  label="Username"
                  options={loginUsernames.map((u) => ({ value: u, label: u }))}
                  selected={loginFilters.username}
                />
              ),
              status: (
                <GridFilterSelect
                  id="ul-status"
                  name="loginStatus"
                  label="Status"
                  noAll
                  options={USER_LOGIN_STATUS_FILTERS.map((s) => ({ value: s, label: USER_LOGIN_STATUS_LABELS[s] }))}
                  selected={loginFilters.status}
                />
              ),
            }}
          />
          {/* AB#ST-006, criterion 1: the grid and its thirteen column headers always render; empty states are shown in the body. */}
          <div className="table-scroll">
            <table>
              <caption>User Logins</caption>
              <thead>
                {/* AB#PAM-15, G-MGT-29 (AC2): the sortable headers; the sorted column shows its arrow (Log In Date & Time, down, by default). */}
                <tr>
                  <ReportSortTh label="Username" sortKey="username" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="Log In Date & Time" sortKey="loginAt" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="Last Activity Date & Time" sortKey="lastActivityAt" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="Log Out Date & Time" sortKey="logoutAt" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="User Activity Duration" sortKey="userActivityDuration" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="Session Duration" sortKey="sessionDuration" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="Logout Reason" sortKey="logoutReason" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="Status" sortKey="status" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="Source IP" sortKey="sourceIp" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="Location" sortKey="location" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="Browser Info" sortKey="browserInfo" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="User UUID" sortKey="userUuid" sort={loginSort} base={loginLink} />
                  <ReportSortTh label="Session UUID" sortKey="sessionUuid" sort={loginSort} base={loginLink} />
                </tr>
              </thead>
              <tbody>
                {loginRows.length === 0 ? (
                  <tr>
                    <td colSpan={13} role="status">No user logins have been recorded.</td>
                  </tr>
                ) : shownLoginRows.length === 0 ? (
                  <tr>
                    <td colSpan={13} role="status">No user logins match the filters.</td>
                  </tr>
                ) : (
                  shownLoginRows.map((r, i) => (
                    <tr key={`${r.loginAt}-${i}`}>
                      <td>{r.username || EMPTY_VALUE}</td>
                      {/* AB#PAM-15, G-MGT-30 (AC3): the date-times as "M/D/YYYY h:mm AM/PM EST" (Eastern). */}
                      <td>{r.loginAt ? formatLastLogin(r.loginAt) : EMPTY_VALUE}</td>
                      <td>{r.lastActivityAt ? formatLastLogin(r.lastActivityAt) : EMPTY_VALUE}</td>
                      <td>{r.logoutAt ? formatLastLogin(r.logoutAt) : EMPTY_VALUE}</td>
                      <td>{r.userActivityDuration || EMPTY_VALUE}</td>
                      <td>{r.sessionDuration || EMPTY_VALUE}</td>
                      <td>{r.logoutReason || EMPTY_VALUE}</td>
                      <td>{r.status || EMPTY_VALUE}</td>
                      <td>{r.sourceIp || EMPTY_VALUE}</td>
                      <td>{r.location || EMPTY_VALUE}</td>
                      <td>{r.browserInfo || EMPTY_VALUE}</td>
                      <td>{r.userUuid || EMPTY_VALUE}</td>
                      <td>{r.sessionUuid || EMPTY_VALUE}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}

// AB#ST-002, criteria 1-2: the User Metrics page (the view). AB#PAM-14, U-14.1 G-MGT-22 (AC1): no page h1; the tab row comes first.
export function UserMetricsPage(props: Parameters<typeof UserMetricsView>[0]) {
  return (
    <main>
      <UserMetricsView {...props} />
    </main>
  );
}
