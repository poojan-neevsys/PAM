import { TrendChartPeriod } from './MetricTrend';
import { EMPTY_VALUE } from './emptyValue';
import {
  USER_LOGIN_STATUS_FILTERS,
  USER_LOGIN_STATUS_LABELS,
  USER_METRICS_TABS,
  USER_METRICS_TAB_LABELS,
  filterUserAccountMetricRows,
  filterUserAccountRows,
  filterUserActivityRows,
  filterUserLoginRows,
  userAccountMetricOptions,
  userAccountMetricRows,
  userActivityFilterOptions,
  userActivityGridRows,
  userLoginGridRows,
  userLoginUsernames,
} from './userMetrics';
import type {
  AccountStatusBar,
  DailyUsage,
  UserAccountFilters,
  UserAccountMetricFilters,
  UserActivityFilters,
  UserLoginFilters,
  UserMetricsData,
  UserMetricsTab,
} from './userMetrics';

const LOGIN_COLOR = '#1f6feb';
const USER_COLOR = '#2da44e';
const ACTIVE_COLOR = '#2da44e';
const INACTIVE_COLOR = '#9D9D9D';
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
                <title>{`${b.licenseGroup} Inactive: ${b.inactive}`}</title>
              </rect>
              <rect x={x} y={baseY - inactiveH - activeH} width={barW} height={activeH} fill={ACTIVE_COLOR}>
                <title>{`${b.licenseGroup} Active: ${b.active}`}</title>
              </rect>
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
          Active (top segment)
        </li>
        <li>
          <span aria-hidden="true" style={{ display: 'inline-block', width: 12, height: 12, background: INACTIVE_COLOR, marginRight: 6 }} />
          Inactive (bottom segment)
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
// AB#ST-005, criteria 2-3: one filter of the User Activity grid as a select; the first choice shows every value.
function ActivityFilterSelect({
  id,
  name,
  label,
  allLabel,
  values,
  value,
}: {
  id: string;
  name: string;
  label: string;
  allLabel: string;
  values: string[];
  value: string;
}) {
  return (
    <div>
      <label htmlFor={id}>{label}</label>{' '}
      <select id={id} name={name} defaultValue={value}>
        <option value="">{allLabel}</option>
        {values.map((v) => (
          <option key={v} value={v}>{v}</option>
        ))}
      </select>
    </div>
  );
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
  activityFilters = { timestamp: '', username: '', environment: '', siteUrlStub: '', recordTypeName: '', search: '' },
  loginFilters = { timestamp: '', username: '', status: 'succeeded' },
}: {
  data: UserMetricsData;
  tab: UserMetricsTab;
  path: string;
  accountFilters?: UserAccountFilters;
  metricFilters?: UserAccountMetricFilters;
  activityFilters?: UserActivityFilters;
  loginFilters?: UserLoginFilters;
}) {
  // AB#ST-005, criteria 1-3: the User Activity grid rows, the filter choices and the rows that match the filters.
  const activityRows = userActivityGridRows(data.activity);
  const activityOptions = userActivityFilterOptions(activityRows);
  const shownActivityRows = filterUserActivityRows(activityRows, activityFilters);
  // AB#ST-004, criteria 1-2: the User Account metrics grid rows, the filter choices and the rows that match the filters.
  const metricRows = userAccountMetricRows(data.daily);
  const metricOptions = userAccountMetricOptions(metricRows);
  const shownMetricRows = filterUserAccountMetricRows(metricRows, metricFilters);
  // AB#ST-006, criteria 1-2 (FR-MGT-06): the User Logins grid rows, the Username choices and the rows that match the filters.
  const loginRows = userLoginGridRows(data.logins, data.loginActivity ?? []);
  const loginUsernames = userLoginUsernames(loginRows);
  const shownLoginRows = filterUserLoginRows(loginRows, loginFilters);
  return (
    <>
      <UserMetricsSummary data={data} />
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
      {tab === 'accounts' ? (
        <section aria-labelledby="um-accounts-h">
          <h2 id="um-accounts-h">User Accounts</h2>
          {/* AB#ST-003, criteria 1-2 (FR-MGT-03): Status filter (default Active) and Username search; a GET form keeps the tab. */}
          <form method="get" action={path} role="search" aria-label="Filter User Accounts">
            <input type="hidden" name="tab" value="accounts" />
            <div>
              <label htmlFor="ua-status">Status</label>{' '}
              <select id="ua-status" name="status" defaultValue={accountFilters.status}>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="all">All</option>
              </select>
            </div>
            <div>
              <label htmlFor="ua-q">Search by Username</label>{' '}
              <input id="ua-q" type="search" name="q" defaultValue={accountFilters.username} />
            </div>
            <button type="submit">Apply</button>
          </form>
          {/* AB#ST-003, criterion 1: the grid and its five column headers always render; empty states are shown in the body. */}
          {(() => {
            const rows = filterUserAccountRows(data.accounts, accountFilters);
            return (
              <div className="table-scroll">
                <table>
                  <caption>User Accounts</caption>
                  <thead>
                    <tr>
                      <th scope="col">Username</th>
                      <th scope="col">Status</th>
                      <th scope="col">Portfolio Groups</th>
                      <th scope="col">Role Groups</th>
                      <th scope="col">All Groups</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.accounts.length === 0 ? (
                      <tr>
                        <td colSpan={5} role="status">No user accounts have been recorded.</td>
                      </tr>
                    ) : rows.length === 0 ? (
                      <tr>
                        <td colSpan={5} role="status">No user accounts match the filters.</td>
                      </tr>
                    ) : (
                      rows.map((a) => (
                        <tr key={a.username}>
                          <td>{a.username}</td>
                          <td>{a.status === 'active' ? 'Active' : 'Inactive'}</td>
                          <td>{a.portfolioGroups.join(', ')}</td>
                          <td>{a.roleGroups.join(', ')}</td>
                          <td>{a.allGroups.join(', ')}</td>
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
          <h2 id="um-metrics-h">User Account Status by license group</h2>
          <AccountStatusChart bars={data.accountBars} />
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
        <section aria-labelledby="um-activity-h">
          <h2 id="um-activity-h">User Activity</h2>
          {/* AB#ST-005, criteria 2-3 (FR-MGT-05): Timestamp, Username, Environment, Site URL Stub and Record Type Name filters and
              a search; a GET form keeps the tab. */}
          <form method="get" action={path} role="search" aria-label="Filter and search User Activity">
            <input type="hidden" name="tab" value="activity" />
            <div>
              <label htmlFor="ua-activity-ts">Timestamp</label>{' '}
              <input id="ua-activity-ts" type="date" name="activityTimestamp" defaultValue={activityFilters.timestamp} />
            </div>
            <ActivityFilterSelect
              id="ua-activity-username"
              name="activityUsername"
              label="Username"
              allLabel="All usernames"
              values={activityOptions.usernames}
              value={activityFilters.username}
            />
            <ActivityFilterSelect
              id="ua-activity-environment"
              name="activityEnvironment"
              label="Environment"
              allLabel="All environments"
              values={activityOptions.environments}
              value={activityFilters.environment}
            />
            <ActivityFilterSelect
              id="ua-activity-site"
              name="activitySiteUrlStub"
              label="Site URL Stub"
              allLabel="All site URL stubs"
              values={activityOptions.siteUrlStubs}
              value={activityFilters.siteUrlStub}
            />
            <ActivityFilterSelect
              id="ua-activity-record-type"
              name="activityRecordTypeName"
              label="Record Type Name"
              allLabel="All record types"
              values={activityOptions.recordTypeNames}
              value={activityFilters.recordTypeName}
            />
            <div>
              <label htmlFor="ua-activity-q">Search User Activity</label>{' '}
              <input id="ua-activity-q" type="search" name="activitySearch" defaultValue={activityFilters.search} />
            </div>
            <p>
              <button type="submit">Apply</button>{' '}
              <a href={`${path}?tab=activity`}>Clear filters</a>
            </p>
          </form>
          <div className="table-scroll">
            <table>
              <caption>User Activity, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">Timestamp</th>
                  <th scope="col">Username</th>
                  <th scope="col">Type</th>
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
                      <td>{a.timestamp}</td>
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
        </section>
      ) : null}
      {tab === 'logins' ? (
        <section aria-labelledby="um-logins-h">
          <h2 id="um-logins-h">User Logins</h2>
          {/* AB#ST-006, criteria 1-2 (FR-MGT-06): Timestamp, Username and Status filters (default Succeeded); a GET form keeps the tab. */}
          <form method="get" action={path} role="search" aria-label="Filter User Logins">
            <input type="hidden" name="tab" value="logins" />
            <div>
              <label htmlFor="ul-timestamp">Timestamp</label>{' '}
              <input id="ul-timestamp" type="date" name="loginTimestamp" defaultValue={loginFilters.timestamp} />
            </div>
            <ActivityFilterSelect
              id="ul-username"
              name="loginUsername"
              label="Username"
              allLabel="All usernames"
              values={loginUsernames}
              value={loginFilters.username}
            />
            <div>
              <label htmlFor="ul-status">Status</label>{' '}
              <select id="ul-status" name="loginStatus" defaultValue={loginFilters.status}>
                {USER_LOGIN_STATUS_FILTERS.map((s) => (
                  <option key={s} value={s}>{USER_LOGIN_STATUS_LABELS[s]}</option>
                ))}
              </select>
            </div>
            <p>
              <button type="submit">Apply</button>{' '}
              <a href={`${path}?tab=logins`}>Clear filters</a>
            </p>
          </form>
          {/* AB#ST-006, criterion 1: the grid and its thirteen column headers always render; empty states are shown in the body. */}
          <div className="table-scroll">
            <table>
              <caption>User Logins, newest first</caption>
              <thead>
                <tr>
                  <th scope="col">Username</th>
                  <th scope="col">Login Date &amp; Time</th>
                  <th scope="col">Last Activity Date Time</th>
                  <th scope="col">Logout Date &amp; Time</th>
                  <th scope="col">User Activity Duration</th>
                  <th scope="col">Session Duration</th>
                  <th scope="col">Logout Reason</th>
                  <th scope="col">Status</th>
                  <th scope="col">Source IP</th>
                  <th scope="col">Location</th>
                  <th scope="col">Browser Info</th>
                  <th scope="col">User UUID</th>
                  <th scope="col">Session UUID</th>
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
                      <td>{r.loginAt || EMPTY_VALUE}</td>
                      <td>{r.lastActivityAt || EMPTY_VALUE}</td>
                      <td>{r.logoutAt || EMPTY_VALUE}</td>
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

// AB#ST-002, criteria 1-2: the User Metrics page (its heading and the view).
export function UserMetricsPage(props: Parameters<typeof UserMetricsView>[0]) {
  return (
    <main>
      <h1>User Metrics</h1>
      <UserMetricsView {...props} />
    </main>
  );
}
