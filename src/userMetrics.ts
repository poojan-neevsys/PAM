import { DatabaseSync } from 'node:sqlite';
import type * as AlertMetrics from './alertMetrics';
import type * as SignIn from './signIn';
import type * as UserActivity from './userActivity';
import type { AlertMetricRange } from './alertMetrics';
import type { SignInEventRow } from './signIn';

// Loading rule (the same as alertMetrics.ts): the helpers of other modules are required on first use, so this file has no
// relative import at load time. The pure grid functions below can then be loaded and tested on their own.
function alertMetricsModule(): typeof AlertMetrics {
  return require('./alertMetrics');
}
function signInModule(): typeof SignIn {
  return require('./signIn');
}
function userActivityModule(): typeof UserActivity {
  return require('./userActivity');
}

// AB#ST-002, FR-MGT-02 (criteria 1-2): User Metrics, shown to administrators only (route policy in server.ts).
// - User Account Status per license group (BR-MET-02): Active and Inactive accounts; total = all accounts of the group.
//   The accounts are recorded from the trusted SSO identity at each sign-in (recordUserAccount, pam_user_account_group):
//   one row per user and license group (the user's group memberships), with the account status (active or inactive).
// - Logins per day and distinct users per day, from the successful sign-ins in pam_login_event (FR-MGT-06).
// - Page visits, record visits and interactions, from pam_user_activity (FR-MGT-05): page_visit and record_visit rows are
//   written by the request gate (server.ts) and export rows by the export handlers. Interactions = every recorded activity.
// - The 6-month window is the Management trend window (BR-MET-07), as on Alert Metrics.
// - Grids: User Accounts, User Account metrics, User Activity (pam_user_activity) and User Logins (pam_login_event).

export type UserMetricsTab = 'accounts' | 'metrics' | 'activity' | 'logins';

// AB#PAM-14, U-14.1 G-MGT-23 (AC2): the tab order is USER ACCOUNTS, USER LOGINS, USER ACTIVITY, then User Account metrics (last).
export const USER_METRICS_TABS: readonly UserMetricsTab[] = ['accounts', 'logins', 'activity', 'metrics'];

export const USER_METRICS_TAB_LABELS: Record<UserMetricsTab, string> = {
  accounts: 'User Accounts',
  metrics: 'User Account metrics',
  activity: 'User Activity',
  logins: 'User Logins',
};

// AB#PAM-14, U-14.1 G-MGT-23 (AC2): the default tab is USER ACCOUNTS (shown when the page opens).
export function parseUserMetricsTab(raw: string | null): UserMetricsTab {
  return raw === 'metrics' || raw === 'activity' || raw === 'logins' ? raw : 'accounts';
}

export interface AccountStatusBar {
  licenseGroup: string;
  active: number;
  inactive: number;
  total: number; // all accounts of the group (BR-MET-02)
}

// AB#ST-003, criterion 1 (FR-MGT-03): one row per user of the User Accounts grid.
export interface UserAccountRow {
  username: string; // the account's email (the SSO identity)
  status: string; // active or inactive
  portfolioGroups: string[];
  roleGroups: string[];
  allGroups: string[];
}

export type UserAccountStatusFilter = 'active' | 'inactive' | 'all';

// AB#ST-003, criteria 1-2: the Status filter (default Active) and the Username search of the User Accounts grid.
export interface UserAccountFilters {
  status: UserAccountStatusFilter;
  username: string;
}

export interface DailyUsage {
  date: string; // yyyy-mm-dd (UTC)
  logins: number;
  users: number; // distinct users who signed in that day
  interactions: number;
  pageVisits: number;
  recordVisits: number;
}

export interface MonthlyUsage {
  month: string; // yyyy-mm (UTC)
  logins: number;
  // AB#PAM-14, U-13.4 G-MGT-21 (AC6): distinct users who signed in during the month (not the sum of the daily counts).
  users: number;
  interactions: number;
  pageVisits: number;
  recordVisits: number;
}

export interface UserActivityRow {
  at: string;
  email: string;
  activity: string;
  detail: string;
  environment?: string; // AB#ST-005, criterion 1: the Environment stored with the activity
  siteUrlStub?: string; // AB#ST-005, criterion 1: the Site URL Stub stored with the activity
}

export interface UserMetricsData {
  range: AlertMetricRange;
  accountBars: AccountStatusBar[];
  accounts: UserAccountRow[];
  daily: DailyUsage[];
  monthly: MonthlyUsage[];
  // AB#PAM-18, criterion 1-2: the rows of the current page only, and the total row count of the table.
  activity: UserActivityRow[];
  activityTotal?: number;
  logins: SignInEventRow[];
  // AB#ST-006, criterion 1: every user activity event (email and time), used to correlate the User Logins grid's sessions.
  loginActivity?: LoginActivityRef[];
  // Grouped queries (R-38): the last successful sign-in of each user (keyed by the lower-case email) and the User Logins Username
  // choices. Optional so that a caller that builds the data by hand still works (the view then derives them from the logins).
  lastLogins?: ReadonlyMap<string, string>;
  loginUsernames?: string[];
}

// AB#PAM-18, criterion 1 and 2: the User Activity rows are paged in the database query (newest first); only the requested page is
// loaded. The default is the grid's default page size (20).
export interface UserActivityPageRequest {
  page: number;
  size: number;
}
const DEFAULT_ACTIVITY_PAGE: UserActivityPageRequest = { page: 1, size: 20 };

// AB#PAM-18, criterion 4 (R-44): the activity names counted as page visits and as record visits. The imported names are the ones
// stored in the activity table for older months; the PAM names are page_visit and record_visit (see userActivity.ts).
const PAGE_VISIT_NAMES: readonly string[] = [
  'page_visit',
  'record_visit',
  'View Site Record View',
  'View Site Record List',
  'View Site Interface',
];
const RECORD_VISIT_NAMES: readonly string[] = ['record_visit', 'View Record Dashboard'];

// AB#ST-002, criterion 1: the license group of a user who has no trusted group membership.
export const NO_LICENSE_GROUP = '(none)';

// AB#ST-003, criterion 1: the role groups of a user (administrators, OGM technical users and the feature groups); every other
// group of the user is a portfolio group.
const ROLE_GROUP_NAMES: readonly string[] = ['ADMINISTRATORS', 'OGM_TECH_USERS'];
export function isRoleGroup(group: string): boolean {
  return ROLE_GROUP_NAMES.includes(group) || group.startsWith('FEATURE_');
}

// AB#ST-003, criterion 1: one row per user from the (user, license group) rows; the status is the user's account status.
export function userAccountRows(memberships: { email: string; licenseGroup: string; status: string }[]): UserAccountRow[] {
  const byUser = new Map<string, { status: string; groups: string[] }>();
  for (const m of memberships) {
    const entry = byUser.get(m.email) ?? { status: m.status, groups: [] };
    if (m.licenseGroup !== NO_LICENSE_GROUP) entry.groups.push(m.licenseGroup);
    byUser.set(m.email, entry);
  }
  return [...byUser.entries()]
    .map(([username, e]) => ({
      username,
      status: e.status,
      portfolioGroups: e.groups.filter((g) => !isRoleGroup(g)),
      roleGroups: e.groups.filter((g) => isRoleGroup(g)),
      allGroups: [...e.groups],
    }))
    .sort((a, b) => (a.username < b.username ? -1 : a.username > b.username ? 1 : 0));
}

// AB#PAM-14, U-14.1 G-MGT-27 (AC5): the Last Login Date & Time of each user, the latest successful sign-in (keyed by the lower-case
// email, the same key as the User Accounts rows). A user with no successful sign-in has no entry.
export function lastSuccessfulSignInByUser(logins: readonly SignInEventRow[]): Map<string, string> {
  const last = new Map<string, string>();
  for (const r of logins) {
    if (r.event !== 'sign_in' || r.result !== 'success') continue;
    const key = r.userEmail.trim().toLowerCase();
    const prev = last.get(key);
    if (prev === undefined || Date.parse(r.occurredAt) > Date.parse(prev)) last.set(key, r.occurredAt);
  }
  return last;
}

// AB#ST-003, criteria 1-2: the Status filter defaults to Active; the Username search is passed as ?q=.
// AB#PAM-14, U-14.1 G-MGT-26: the shared select sends an empty value for its "All" choice, so an empty status is All.
export function userAccountFiltersFrom(params: URLSearchParams): UserAccountFilters {
  const raw = params.get('status');
  const status: UserAccountStatusFilter = raw === 'inactive' || raw === 'all' || raw === '' ? (raw === 'inactive' ? 'inactive' : 'all') : 'active';
  return { status, username: (params.get('q') ?? '').trim().slice(0, 254) };
}

// AB#ST-003, criteria 1-2: rows with the chosen status whose Username contains the search text (case-insensitive).
export function filterUserAccountRows(rows: UserAccountRow[], filters: UserAccountFilters): UserAccountRow[] {
  const q = filters.username.toLowerCase();
  return rows.filter(
    (r) => (filters.status === 'all' || r.status === filters.status) && (q === '' || r.username.toLowerCase().includes(q))
  );
}

// AB#ST-004, criterion 1 (FR-MGT-04): one row of the User Account metrics grid: the count of one sub-category on one day.
export interface UserAccountMetricRow {
  date: string; // yyyy-mm-dd (UTC)
  category: string;
  subCategory: string;
  count: number;
}

// AB#ST-004, criteria 1-2: the Date, Category and Sub-Category filters of the User Account metrics grid (see filterUserAccountMetricRows).
export interface UserAccountMetricFilters {
  date: string; // yyyy-mm-dd, or '' for every date
  category: string; // '' for every category
  subCategory: string; // '' for every sub-category
}

// AB#ST-004, criterion 1: the grid rows of the 6-month window, newest day first. Each day gives its logins and distinct users
// (Category Logins) and its interactions, page visits and record visits (Category User Activity). A zero count has no row.
export function userAccountMetricRows(daily: readonly DailyUsage[]): UserAccountMetricRow[] {
  const rows: UserAccountMetricRow[] = [];
  for (const d of [...daily].reverse()) {
    const counts: [string, string, number][] = [
      ['Logins', 'Successful sign-ins', d.logins],
      ['Logins', 'Distinct users', d.users],
      ['User Activity', 'Interactions', d.interactions],
      ['User Activity', 'Page visits', d.pageVisits],
      ['User Activity', 'Record visits', d.recordVisits],
    ];
    for (const [category, subCategory, count] of counts) {
      if (count > 0) rows.push({ date: d.date, category, subCategory, count });
    }
  }
  return rows;
}

const METRIC_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// AB#ST-004, criteria 1-2: the filters are read from the query string (date, category, subCategory). A date that is not a
// yyyy-mm-dd day is ignored (no date filter).
export function userAccountMetricFiltersFrom(p: URLSearchParams): UserAccountMetricFilters {
  const date = (p.get('date') ?? '').trim();
  return {
    date: METRIC_DATE_PATTERN.test(date) ? date : '',
    category: (p.get('category') ?? '').trim().slice(0, 200),
    subCategory: (p.get('subCategory') ?? '').trim().slice(0, 200),
  };
}

// AB#ST-004, criterion 2: only the rows that match every filter that is set (exact match on Category and Sub-Category).
export function filterUserAccountMetricRows(rows: readonly UserAccountMetricRow[], f: UserAccountMetricFilters): UserAccountMetricRow[] {
  return rows.filter(
    (r) =>
      (f.date === '' || r.date === f.date) &&
      (f.category === '' || r.category === f.category) &&
      (f.subCategory === '' || r.subCategory === f.subCategory)
  );
}

// AB#ST-004, criterion 2: the choices of the Category and Sub-Category filters.
export function userAccountMetricOptions(rows: readonly UserAccountMetricRow[]): { categories: string[]; subCategories: string[] } {
  const sorted = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));
  return {
    categories: sorted(rows.map((r) => r.category)),
    subCategories: sorted(rows.map((r) => r.subCategory)),
  };
}

// AB#PAM-15, G-MGT-34 (Action Type values) and AC1-AC2: the list pages (their paths have no record id). A page of the list is logged
// as View Record List. Assumption: the list pages are the record list routes of PAM.
const LIST_PAGE_PATHS: ReadonlySet<string> = new Set(['/grants', '/recipients', '/contacts', '/payment-requests', '/sent-emails']);
// AB#PAM-15, G-MGT-34 (Action Type values) and AC2: the dashboard page (Dashboard Metrics).
const DASHBOARD_PAGE_PATH = '/dashboard-metrics';

// AB#PAM-15, G-MGT-34 (AC1): the record detail pages (a grant, recipient, contact, payment request or sent email by its id). Same
// pattern as RECORD_PAGE_PATH in userActivity.ts, kept here so the pure grid functions need no require at load time.
const RECORD_DETAIL_PATH = /^(\/grants\/\d+|\/recipient-detail|\/contact-detail|\/payment-requests\/(\d+|PA-\d{8}-\d{8})|\/sent-emails\/\d+)$/;

// AB#PAM-15, G-MGT-34 (Action Type values), AC1 and AC2: the Action Type of one recorded activity, decided by the stored page path (no
// query string). The dashboard is View Record Dashboard, a list page View Record List, a record detail page View Site Record View.
// Every other page (including exports) is View Site Interface.
export function userActionType(activity: string, path: string): string {
  void activity;
  const pathOnly = path.split(/[?#]/)[0];
  if (pathOnly === DASHBOARD_PAGE_PATH) return 'View Record Dashboard';
  if (LIST_PAGE_PATHS.has(pathOnly)) return 'View Record List';
  if (RECORD_DETAIL_PATH.test(pathOnly)) return 'View Site Record View';
  return 'View Site Interface';
}

// AB#ST-005, criterion 1: the record type of a record page, by its first path segment (the record pages of ST-002).
const RECORD_TYPE_NAMES = new Map<string, string>([
  ['grants', 'Grant'],
  ['recipient-detail', 'Recipient'],
  ['contact-detail', 'Contact'],
  ['payment-requests', 'Payment Request'],
  ['sent-emails', 'Sent Email'],
]);

// AB#ST-005, criterion 1: one row of the User Activity grid, with the ten columns in grid order.
export interface UserActivityGridRow {
  timestamp: string;
  username: string;
  type: string;
  recordTypeName: string;
  recordTypeUrlStub: string;
  identifier: string;
  view: string;
  filter: string;
  environment: string;
  siteUrlStub: string;
}

// AB#ST-005, criterion 1: the record type, URL stub and identifier of a record visit, read from its page path (e.g. /grants/5).
// The path is the page path only (no query string); a record page of the application has its type in the first segment.
function recordPathParts(path: string): { name: string; stub: string; identifier: string } | undefined {
  const pathOnly = path.split(/[?#]/)[0];
  const parts = pathOnly.split('/');
  const seg = parts[1] ?? '';
  const name = RECORD_TYPE_NAMES.get(seg);
  if (name === undefined) return undefined;
  return { name, stub: `/${seg}`, identifier: parts[2] ?? '' };
}

// AB#ST-005, criterion 1: the grid rows of the recorded activity, in the order given (newest first). PAM records the time, the user,
// the type, the page path, the Environment and the Site URL Stub of a visit. A page visit shows its page in View; a record visit
// shows its record type, URL stub and identifier. Filter is not recorded by PAM, so it is empty.
export function userActivityGridRows(rows: readonly UserActivityRow[]): UserActivityGridRow[] {
  return rows.map((r) => {
    const record = r.activity === 'record_visit' ? recordPathParts(r.detail) : undefined;
    return {
      timestamp: r.at,
      username: r.email,
      type: userActionType(r.activity, r.detail),
      recordTypeName: record?.name ?? '',
      recordTypeUrlStub: record?.stub ?? '',
      identifier: record?.identifier ?? '',
      view: r.activity === 'page_visit' ? r.detail : '',
      filter: '',
      environment: r.environment ?? '',
      siteUrlStub: r.siteUrlStub ?? '',
    };
  });
}

// AB#PAM-15, G-MGT-32 (AC1) and G-MGT-35 (AC3): the User Activity filters: the TIMESTAMP range (from and to, yyyy-mm-dd Eastern days,
// inclusive), the USERNAME, ACTION (Action Type) and RECORD TYPE NAME filters, the search text and the sort direction of the Timestamp
// column (newest first by default).
export interface UserActivityFilters {
  from: string; // yyyy-mm-dd, or '' for no start day
  to: string; // yyyy-mm-dd, or '' for no end day
  username: string; // '' for every username
  type: string; // the Action Type label, '' for every action
  recordTypeName: string; // '' for every record type
  search: string; // '' for no search text
  sortDir: 'asc' | 'desc';
}

// AB#PAM-15, G-MGT-32 (AC1) and G-MGT-35 (AC3): the filters are read from the query string. A day that is not a yyyy-mm-dd day is
// ignored; a missing or unknown sort direction is descending (newest first).
export function userActivityFiltersFrom(p: URLSearchParams): UserActivityFilters {
  const text = (k: string, max: number) => (p.get(k) ?? '').trim().slice(0, max);
  const day = (k: string) => {
    const v = (p.get(k) ?? '').trim();
    return METRIC_DATE_PATTERN.test(v) ? v : '';
  };
  const sortDir = (p.get('dir') ?? '').trim();
  return {
    from: day('activityFrom'),
    to: day('activityTo'),
    username: text('activityUsername', 254),
    type: text('activityType', 200),
    recordTypeName: text('activityRecordTypeName', 200),
    search: text('q', 100),
    sortDir: sortDir === 'asc' ? 'asc' : 'desc',
  };
}

// AB#PAM-15, G-MGT-32 (AC1): rows that match every filter that is set (the TIMESTAMP range by the Eastern day of the activity, exact
// matches on Username, Action Type and Record Type Name), and whose Username, Type, Record Type Name, Record Type URL Stub, Identifier,
// View, Environment or Site URL Stub contains the search text (case-insensitive).
export function filterUserActivityRows(rows: readonly UserActivityGridRow[], f: UserActivityFilters): UserActivityGridRow[] {
  // A missing filter value is the same as an empty one (no filter), so each filter applies only when it is set.
  const from = f.from ?? '';
  const to = f.to ?? '';
  const username = f.username ?? '';
  const type = f.type ?? '';
  const recordTypeName = f.recordTypeName ?? '';
  const q = (f.search ?? '').toLowerCase();
  return rows.filter((r) => {
    const day = easternDay(r.timestamp);
    // AB#PAM-15, G-MGT-32 (AC1): when a range bound is set, a row whose timestamp is not a valid day is excluded.
    const inRange = (from === '' && to === '') || (day !== '' && (from === '' || day >= from) && (to === '' || day <= to));
    return (
      inRange &&
      (username === '' || r.username === username) &&
      (type === '' || r.type === type) &&
      (recordTypeName === '' || r.recordTypeName === recordTypeName) &&
      (q === '' ||
        [r.username, r.type, r.recordTypeName, r.recordTypeUrlStub, r.identifier, r.view, r.environment, r.siteUrlStub].some((v) =>
          v.toLowerCase().includes(q)
        ))
    );
  });
}

// AB#PAM-15, G-MGT-35 (AC3): the User Activity grid's sort values, by column key (the Timestamp sorts by its stored instant).
export const USER_ACTIVITY_SORT_VALUES: Record<string, (r: UserActivityGridRow) => string> = {
  timestamp: (r) => r.timestamp,
};

// AB#PAM-15, G-MGT-32 (AC1): the choices of the Username, Action Type and Record Type Name filters (sorted, no blanks).
export function userActivityFilterOptions(rows: readonly UserActivityGridRow[]): {
  usernames: string[];
  types: string[];
  recordTypeNames: string[];
} {
  const sorted = (values: string[]) => [...new Set(values.filter((v) => v !== ''))].sort((a, b) => a.localeCompare(b));
  return {
    usernames: sorted(rows.map((r) => r.username)),
    types: sorted(rows.map((r) => r.type)),
    recordTypeNames: sorted(rows.map((r) => r.recordTypeName)),
  };
}

// AB#ST-006, criteria 1-2 (FR-MGT-06): the Status filter of the User Logins grid. Succeeded is the default.
export type UserLoginStatusFilter = 'succeeded' | 'failed' | 'no_access';
export const USER_LOGIN_STATUS_FILTERS: readonly UserLoginStatusFilter[] = ['succeeded', 'failed', 'no_access'];
export const USER_LOGIN_STATUS_LABELS: Record<UserLoginStatusFilter, string> = {
  succeeded: 'Succeeded',
  failed: 'Failed',
  no_access: 'No access',
};
// The pam_login_event result each Status choice matches.
const LOGIN_RESULT_FOR_STATUS: Record<UserLoginStatusFilter, string> = {
  succeeded: 'success',
  failed: 'failed',
  no_access: 'no_access',
};
// The Status column label of each stored result.
const LOGIN_STATUS_LABELS: Record<string, string> = { success: 'Succeeded', failed: 'Failed', no_access: 'No access' };

// AB#PAM-15, G-MGT-28 (AC1) and AB#ST-006, criteria 1-2: the sort keys of the User Logins grid (the column keys).
export const USER_LOGIN_SORT_KEYS: readonly string[] = [
  'username', 'loginAt', 'lastActivityAt', 'logoutAt', 'userActivityDuration', 'sessionDuration', 'logoutReason', 'status',
  'sourceIp', 'location', 'browserInfo', 'userUuid', 'sessionUuid',
];

// AB#PAM-15, G-MGT-28 (AC1) and AB#ST-006, criteria 1-2: the TIMESTAMP range (from and to, yyyy-mm-dd Eastern days, inclusive), the
// USERNAME and STATUS filters, the search text and the sort (the default is Log In Date & Time, descending).
export interface UserLoginFilters {
  from: string; // yyyy-mm-dd, or '' for no start day
  to: string; // yyyy-mm-dd, or '' for no end day
  username: string; // '' for every username
  status: UserLoginStatusFilter;
  search: string; // '' for no search text
  sortKey: string;
  sortDir: 'asc' | 'desc';
}

// AB#PAM-15, G-MGT-28 (AC1) and AB#ST-006, criteria 1-2: the filters are read from the query string. A day that is not a yyyy-mm-dd
// day is ignored; a missing or unknown status is Succeeded (the default); an unknown sort is the default sort.
export function userLoginFiltersFrom(p: URLSearchParams): UserLoginFilters {
  const day = (k: string) => {
    const v = (p.get(k) ?? '').trim();
    return METRIC_DATE_PATTERN.test(v) ? v : '';
  };
  const status = (p.get('loginStatus') ?? '').trim();
  const sortKey = (p.get('sort') ?? '').trim();
  const sortDir = (p.get('dir') ?? '').trim();
  return {
    from: day('loginFrom'),
    to: day('loginTo'),
    username: (p.get('loginUsername') ?? '').trim().slice(0, 254),
    status: (USER_LOGIN_STATUS_FILTERS as readonly string[]).includes(status) ? (status as UserLoginStatusFilter) : 'succeeded',
    search: (p.get('q') ?? '').trim().slice(0, 100),
    sortKey: USER_LOGIN_SORT_KEYS.includes(sortKey) ? sortKey : 'loginAt',
    sortDir: sortDir === 'asc' || sortDir === 'desc' ? sortDir : 'desc',
  };
}

// AB#PAM-15, G-MGT-30 (AC3): the Eastern calendar day (yyyy-mm-dd) of an instant, '' when it is not a time. The filter and the shown
// date-time use the same zone.
const EASTERN_DAY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
function easternDay(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const parts = EASTERN_DAY.formatToParts(new Date(ms));
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

// AB#ST-006, criterion 1 (FR-MGT-06): one user activity event of pam_user_activity, used to find the last activity of a session.
export interface LoginActivityRef {
  email: string;
  at: string;
}

// AB#ST-006, criterion 1: one row of the User Logins grid, with the thirteen columns in grid order.
export interface UserLoginGridRow {
  username: string;
  loginAt: string;
  lastActivityAt: string;
  logoutAt: string;
  userActivityDuration: string;
  sessionDuration: string;
  logoutReason: string;
  status: string;
  sourceIp: string;
  location: string;
  browserInfo: string;
  userUuid: string;
  sessionUuid: string;
  result: string; // the stored result, used by the Status filter
}

// AB#ST-006, criterion 1: the duration as hh:mm:ss (hours may exceed 24).
function formatLoginDuration(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

// AB#ST-006, criterion 1: one grid row per sign-in event (event sign_in), newest first as given. Sign-out events are not shown as
// rows; each successful sign-in is correlated with the sign-out of the same user that ends its session, and with the user activity
// recorded in the session. The session ends at the user's first sign-out after the sign-in and before the user's next sign-in;
// without a sign-out the session has no logout. Last activity is the latest user activity from the sign-in up to the session end.
// AB#PAM-15, criteria 1-2: Source IP, Location, Browser Info and the User and Session UUIDs are the values stored with the sign-in.
export function userLoginGridRows(rows: readonly SignInEventRow[], activity: readonly LoginActivityRef[] = []): UserLoginGridRow[] {
  const norm = (e: string) => e.trim().toLowerCase();
  const time = (iso: string) => Date.parse(iso);
  // The times of each user, in time order (a text that is not a time is left out), so each session is found by binary search.
  const timesByUser = (list: readonly { email: string; at: string }[]): Map<string, number[]> => {
    const byUser = new Map<string, number[]>();
    for (const x of list) {
      const ms = time(x.at);
      if (Number.isNaN(ms)) continue;
      const times = byUser.get(norm(x.email));
      if (times === undefined) byUser.set(norm(x.email), [ms]);
      else times.push(ms);
    }
    for (const times of byUser.values()) times.sort((a, b) => a - b);
    return byUser;
  };
  const ofEvent = (event: string) => timesByUser(rows.filter((r) => r.event === event).map((r) => ({ email: r.userEmail, at: r.occurredAt })));
  const signInTimes = ofEvent('sign_in');
  const signOutTimes = ofEvent('sign_out');
  const activityTimes = timesByUser(activity);
  // AB#PAM-15, criterion 2: the logout reason stored on each sign-out, keyed by user and instant (a sign-out without one has none).
  const logoutReasonAt = new Map<string, string>();
  for (const r of rows) {
    if (r.event !== 'sign_out' || !r.logoutReason) continue;
    const ms = time(r.occurredAt);
    if (!Number.isNaN(ms)) logoutReasonAt.set(`${norm(r.userEmail)}|${ms}`, r.logoutReason);
  }
  // The position of the first time at or after ms.
  const firstFrom = (times: readonly number[], ms: number): number => {
    let lo = 0;
    let hi = times.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (times[mid] < ms) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };

  return rows
    .filter((r) => r.event === 'sign_in')
    .map((r) => {
      const key = norm(r.userEmail);
      const loginTime = time(r.occurredAt);
      const loginMs = Number.isNaN(loginTime) ? Number.POSITIVE_INFINITY : loginTime;
      const signIns = signInTimes.get(key) ?? [];
      const signOuts = signOutTimes.get(key) ?? [];
      const actions = activityTimes.get(key) ?? [];
      const sessionEnd = signIns[firstFrom(signIns, loginMs + 1)] ?? Number.POSITIVE_INFINITY;
      const logoutMs = signOuts[firstFrom(signOuts, loginMs)] ?? Number.POSITIVE_INFINITY;
      const hasLogout = logoutMs < sessionEnd;
      const windowEnd = hasLogout ? logoutMs : sessionEnd;
      const lastAction = actions[firstFrom(actions, windowEnd + 1) - 1];
      const lastMs = lastAction !== undefined && lastAction >= loginMs ? lastAction : undefined;
      const iso = (ms: number) => new Date(ms).toISOString();
      return {
        username: r.userEmail,
        loginAt: r.occurredAt,
        lastActivityAt: lastMs === undefined ? '' : iso(lastMs),
        logoutAt: hasLogout ? iso(logoutMs) : '',
        userActivityDuration: lastMs === undefined ? '' : formatLoginDuration(lastMs - loginMs),
        sessionDuration: hasLogout ? formatLoginDuration(logoutMs - loginMs) : '',
        // AB#PAM-15, criterion 2: a stored reason (SESSION_EXPIRATION) is shown as stored; otherwise a sign-out is "Sign out".
        logoutReason: hasLogout ? logoutReasonAt.get(`${key}|${logoutMs}`) ?? 'Sign out' : '',
        status: LOGIN_STATUS_LABELS[r.result] ?? r.result,
        // AB#PAM-15, criterion 1: the captured fields of the sign-in (empty for rows stored before they were captured).
        sourceIp: r.sourceIp ?? '',
        location: r.location ?? '',
        browserInfo: r.browserInfo ?? '',
        userUuid: r.userUuid ?? '',
        sessionUuid: r.sessionUuid ?? '',
        result: r.result,
      };
    });
}

// AB#PAM-15, G-MGT-28 (AC1) and AB#ST-006, criterion 2: only the rows that match every filter that is set (the TIMESTAMP range by
// the Eastern day of the login, the exact Username, the Status choice, and the search text in Username, Status or Logout Reason).
export function filterUserLoginRows(rows: readonly UserLoginGridRow[], f: UserLoginFilters): UserLoginGridRow[] {
  const q = f.search.toLowerCase();
  return rows.filter((r) => {
    const day = easternDay(r.loginAt);
    return (
      (f.from === '' || day >= f.from) &&
      (f.to === '' || day <= f.to) &&
      (f.username === '' || r.username === f.username) &&
      r.result === LOGIN_RESULT_FOR_STATUS[f.status] &&
      (q === '' || [r.username, r.status, r.logoutReason].some((v) => v.toLowerCase().includes(q)))
    );
  });
}

// AB#PAM-15, G-MGT-29 (AC2): the User Logins grid's sort values, by column key (the date-times sort by their stored instant).
export const USER_LOGIN_SORT_VALUES: Record<string, (r: UserLoginGridRow) => string> = {
  username: (r) => r.username,
  loginAt: (r) => r.loginAt,
  lastActivityAt: (r) => r.lastActivityAt,
  logoutAt: (r) => r.logoutAt,
  userActivityDuration: (r) => r.userActivityDuration,
  sessionDuration: (r) => r.sessionDuration,
  logoutReason: (r) => r.logoutReason,
  status: (r) => r.status,
  sourceIp: (r) => r.sourceIp,
  location: (r) => r.location,
  browserInfo: (r) => r.browserInfo,
  userUuid: (r) => r.userUuid,
  sessionUuid: (r) => r.sessionUuid,
};

// AB#ST-006, criterion 2: the choices of the Username filter (sorted, no blanks).
export function userLoginUsernames(rows: readonly UserLoginGridRow[]): string[] {
  return [...new Set(rows.map((r) => r.username).filter((u) => u !== ''))].sort((a, b) => a.localeCompare(b));
}

// AB#ST-012: exported so the daily usage capture can read pam_user_account_group and pam_user_management_event.
// pam_user_management_event is the durable log of user-management changes (written by recordUserAccount, read by the capture).
export function ensureUserAccountSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS pam_user_account_group (
    user_email TEXT NOT NULL,
    license_group TEXT NOT NULL,
    status TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (user_email, license_group)
  );
  CREATE TABLE IF NOT EXISTS pam_user_management_event (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_email TEXT NOT NULL,
    license_group TEXT NOT NULL,
    change_type TEXT NOT NULL,
    status TEXT NOT NULL,
    occurred_at TEXT NOT NULL
  )`);
}

// AB#ST-012, criterion 1: the user-management changes of one user's memberships: a license group added, removed, or whose
// account status changed. A group that is unchanged gives no change.
export function membershipChanges(
  before: ReadonlyMap<string, string>,
  after: ReadonlyMap<string, string>
): { group: string; type: 'added' | 'removed' | 'status_changed'; status: string }[] {
  const changes: { group: string; type: 'added' | 'removed' | 'status_changed'; status: string }[] = [];
  for (const [group, status] of after) {
    const previous = before.get(group);
    if (previous === undefined) changes.push({ group, type: 'added', status });
    else if (previous !== status) changes.push({ group, type: 'status_changed', status });
  }
  for (const [group, status] of before) {
    if (!after.has(group)) changes.push({ group, type: 'removed', status });
  }
  return changes;
}

// AB#ST-002, criterion 1 (BR-MET-02): records the account of a user at sign-in, once per license group the user belongs to.
// The groups and the active flag come from the trusted SSO headers (server.ts). The rows of the user are replaced, so a group
// the user no longer belongs to is removed. AB#ST-012, criterion 1: each membership or status change is written to
// pam_user_management_event in the same transaction as the membership rows. Every value is a bound parameter.
export function recordUserAccount(dbPath: string, email: string, groups: string[], active: boolean, now: Date = new Date()): void {
  const userEmail = email.trim().toLowerCase().slice(0, 254);
  if (userEmail === '') return;
  const memberships = [...new Set(groups.map((g) => g.trim().slice(0, 100)).filter((g) => g !== ''))];
  const licenseGroups = memberships.length > 0 ? memberships : [NO_LICENSE_GROUP];
  const status = active ? 'active' : 'inactive';
  const db = new DatabaseSync(dbPath);
  try {
    ensureUserAccountSchema(db);
    db.exec('BEGIN');
    try {
      const before = new Map<string, string>();
      const previousRows = db
        .prepare('SELECT license_group AS licenseGroup, status FROM pam_user_account_group WHERE user_email = ?')
        .all(userEmail) as unknown as { licenseGroup: string; status: string }[];
      for (const r of previousRows) before.set(String(r.licenseGroup), String(r.status));

      db.prepare('DELETE FROM pam_user_account_group WHERE user_email = ?').run(userEmail);
      const insert = db.prepare(
        'INSERT INTO pam_user_account_group (user_email, license_group, status, updated_at) VALUES (?, ?, ?, ?)'
      );
      for (const group of licenseGroups) {
        insert.run(userEmail, group, status, now.toISOString());
      }

      // AB#ST-012, criterion 1: the change log that the daily usage capture copies into NEXUS_USER_MANAGEMENT.
      const after = new Map(licenseGroups.map((g) => [g, status] as const));
      const event = db.prepare(
        'INSERT INTO pam_user_management_event (user_email, license_group, change_type, status, occurred_at) VALUES (?, ?, ?, ?, ?)'
      );
      for (const c of membershipChanges(before, after)) {
        event.run(userEmail, c.group, c.type, c.status, now.toISOString());
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  } finally {
    db.close();
  }
}

// AB#R-38, criterion 2: the indexes behind the User Metrics reads. Created with IF NOT EXISTS, so new and existing databases get them.
// The sign-in indexes cover the grouped sign-in queries (last login, usernames, daily and monthly counts) and the per-user lookups.
function ensureUserMetricsIndexes(db: DatabaseSync): void {
  db.exec('CREATE INDEX IF NOT EXISTS pam_user_activity_user_time ON pam_user_activity (user_email, occurred_at)');
  db.exec('CREATE INDEX IF NOT EXISTS pam_login_event_event_result_time ON pam_login_event (event, result, occurred_at)');
  db.exec('CREATE INDEX IF NOT EXISTS pam_login_event_user_time ON pam_login_event (user_email, occurred_at)');
}

// AB#ST-002, criteria 1-2: every figure of the User Metrics page for the 6-month window ending now. Every value is a bound parameter.
// AB#R-38, criteria 1-2: the tab decides what is read. The sign-in log and the activity rows are read only on the tabs that show
// them (User Logins reads the sign-in log and its activity; User Activity reads the activity rows). Each other figure comes from one
// grouped query, so the page runs a fixed number of queries.
export function readUserMetrics(
  dbPath: string,
  now: Date = new Date(),
  tab: UserMetricsTab = 'logins',
  activityPage: UserActivityPageRequest = DEFAULT_ACTIVITY_PAGE
): UserMetricsData {
  const range = alertMetricsModule().alertMetricRange(now);
  // Opening the sign-in log creates pam_login_event when it is missing; the logins are read through it.
  const logins = tab === 'logins' ? signInModule().readSignInEvents(dbPath) : [];
  const db = new DatabaseSync(dbPath);
  try {
    signInModule().ensureLoginSchema(db);
    userActivityModule().ensureActivitySchema(db);
    ensureUserAccountSchema(db);
    ensureUserMetricsIndexes(db);

    // AB#R-38, criterion 2: the last successful sign-in of each user, one grouped query (same key as the User Accounts rows).
    const lastLogins = new Map(
      (
        db
          .prepare(
            `SELECT LOWER(TRIM(user_email)) AS email, MAX(occurred_at) AS at
             FROM pam_login_event WHERE event = 'sign_in' AND result = 'success'
             GROUP BY LOWER(TRIM(user_email))`
          )
          .all() as unknown as { email: string; at: string }[]
      ).map((r) => [String(r.email), String(r.at)] as const)
    );

    // AB#R-38, criterion 2: the User Logins Username choices, one grouped query (a sign-in user with a non-blank email).
    const loginUsernames = (
      db
        .prepare(`SELECT user_email AS username FROM pam_login_event WHERE event = 'sign_in' AND user_email <> '' GROUP BY user_email`)
        .all() as unknown as { username: string }[]
    )
      .map((r) => String(r.username))
      .sort((a, b) => a.localeCompare(b));

    // BR-MET-02: Active counted per license group; Inactive is the rest of the group, so the total is every account.
    const bars = db
      .prepare(
        `SELECT license_group AS licenseGroup,
                SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
                COUNT(*) AS total
         FROM pam_user_account_group GROUP BY license_group ORDER BY license_group`
      )
      .all() as unknown as { licenseGroup: string; active: number; total: number }[];
    const accountBars: AccountStatusBar[] = bars.map((b) => ({
      licenseGroup: String(b.licenseGroup),
      active: Number(b.active),
      inactive: Number(b.total) - Number(b.active),
      total: Number(b.total),
    }));

    // AB#ST-003, criterion 1: the User Accounts grid, one row per user with the user's groups.
    const accounts = userAccountRows(
      (
        db
          .prepare(
            `SELECT user_email AS email, license_group AS licenseGroup, status
             FROM pam_user_account_group ORDER BY user_email, license_group`
          )
          .all() as unknown as { email: string; licenseGroup: string; status: string }[]
      ).map((a) => ({ email: String(a.email), licenseGroup: String(a.licenseGroup), status: String(a.status) }))
    );

    // AB#ST-002, criterion 2 (FR-MGT-06): a login is a successful sign-in; distinct users are counted by email per day.
    const loginDays = new Map(
      (
        db
          .prepare(
            `SELECT substr(occurred_at, 1, 10) AS day, COUNT(*) AS logins,
                    COUNT(DISTINCT LOWER(TRIM(user_email))) AS users
             FROM pam_login_event
             WHERE event = 'sign_in' AND result = 'success'
               AND substr(occurred_at, 1, 10) >= ? AND substr(occurred_at, 1, 10) <= ?
             GROUP BY day`
          )
          .all(range.start, range.end) as unknown as { day: string; logins: number; users: number }[]
      ).map((r) => [String(r.day), { logins: Number(r.logins), users: Number(r.users) }] as const)
    );

    // AB#PAM-14, U-13.4 G-MGT-21 (AC6): distinct users per month over the window (a user counted once per month, not per day).
    const loginMonths = new Map(
      (
        db
          .prepare(
            `SELECT substr(occurred_at, 1, 7) AS month, COUNT(DISTINCT LOWER(TRIM(user_email))) AS users
             FROM pam_login_event
             WHERE event = 'sign_in' AND result = 'success'
               AND substr(occurred_at, 1, 10) >= ? AND substr(occurred_at, 1, 10) <= ?
             GROUP BY month`
          )
          .all(range.start, range.end) as unknown as { month: string; users: number }[]
      ).map((r) => [String(r.month), Number(r.users)] as const)
    );

    // AB#ST-002, criterion 2 (FR-MGT-05): every user activity event is an interaction; page and record visits are counted
    // from the page_visit and record_visit events written by the request gate.
    // AB#PAM-18, criterion 4: the name lists are bound as parameters (the placeholders come before the range in the statement).
    const pagePlaceholders = PAGE_VISIT_NAMES.map(() => '?').join(', ');
    const recordPlaceholders = RECORD_VISIT_NAMES.map(() => '?').join(', ');
    const activityDays = new Map(
      (
        db
          .prepare(
            `SELECT substr(occurred_at, 1, 10) AS day, COUNT(*) AS n,
                    SUM(CASE WHEN activity IN (${pagePlaceholders}) THEN 1 ELSE 0 END) AS pages,
                    SUM(CASE WHEN activity IN (${recordPlaceholders}) THEN 1 ELSE 0 END) AS records
             FROM pam_user_activity
             WHERE substr(occurred_at, 1, 10) >= ? AND substr(occurred_at, 1, 10) <= ?
             GROUP BY day`
          )
          .all(...PAGE_VISIT_NAMES, ...RECORD_VISIT_NAMES, range.start, range.end) as unknown as {
          day: string;
          n: number;
          pages: number;
          records: number;
        }[]
      ).map(
        (r) =>
          [String(r.day), { interactions: Number(r.n), pageVisits: Number(r.pages), recordVisits: Number(r.records) }] as const
      )
    );

    // AB#ST-005, criterion 1: the Environment and Site URL Stub stored with each activity. Rows recorded before they were stored
    // (empty values) show the deployment's current values.
    // AB#PAM-18, criteria 1-2: the total row count, and only the requested page of rows (LIMIT and OFFSET are bound parameters).
    // AB#PAM-18, criterion 2: the rows are read only on the User Activity tab (the other tabs load no activity rows).
    const activityTotal =
      tab === 'activity'
        ? Number((db.prepare('SELECT COUNT(*) AS n FROM pam_user_activity').get() as unknown as { n: number }).n)
        : 0;
    const activityPages = Math.max(1, Math.ceil(activityTotal / activityPage.size));
    const activityCurrent = Math.min(Math.max(1, activityPage.page), activityPages);
    const context = userActivityModule().userActivityContext();
    const activityRows =
      tab === 'activity'
        ? (db
            .prepare(
              `SELECT occurred_at AS at, user_email AS email, activity, detail, environment, site_url_stub AS siteUrlStub
               FROM pam_user_activity ORDER BY id DESC LIMIT ? OFFSET ?`
            )
            .all(activityPage.size, (activityCurrent - 1) * activityPage.size) as unknown as {
            at: string;
            email: string;
            activity: string;
            detail: string;
            environment: string;
            siteUrlStub: string;
          }[])
        : [];
    const activity = activityRows.map((a) => ({
      at: String(a.at),
      email: String(a.email),
      activity: String(a.activity),
      detail: String(a.detail),
      environment: String(a.environment ?? '') || context.environment,
      siteUrlStub: String(a.siteUrlStub ?? '') || context.siteUrlStub,
    }));

    const daily: DailyUsage[] = range.days.map((date) => {
      const login = loginDays.get(date);
      const act = activityDays.get(date);
      return {
        date,
        logins: login?.logins ?? 0,
        users: login?.users ?? 0,
        interactions: act?.interactions ?? 0,
        pageVisits: act?.pageVisits ?? 0,
        recordVisits: act?.recordVisits ?? 0,
      };
    });

    const monthly: MonthlyUsage[] = [];
    for (const d of daily) {
      const month = d.date.slice(0, 7);
      let row = monthly.find((m) => m.month === month);
      if (row === undefined) {
        row = { month, logins: 0, users: loginMonths.get(month) ?? 0, interactions: 0, pageVisits: 0, recordVisits: 0 };
        monthly.push(row);
      }
      row.logins += d.logins;
      row.interactions += d.interactions;
      row.pageVisits += d.pageVisits;
      row.recordVisits += d.recordVisits;
    }

    // AB#ST-006, criterion 1: the activity times of each user (a fixed query with no user input). AB#R-38, criterion 1: read only on
    // the User Logins tab, which correlates each session with it; the other tabs do not need the whole activity table.
    const loginActivity =
      tab === 'logins'
        ? (
            db.prepare('SELECT user_email AS email, occurred_at AS at FROM pam_user_activity').all() as unknown as {
              email: string;
              at: string;
            }[]
          ).map((a) => ({ email: String(a.email), at: String(a.at) }))
        : [];

    // AB#R-38, criterion 3: the grouped results are returned with the data, so every tab gets the same Last Login values and
    // Username choices as before (the logins are not loaded off the User Logins tab).
    return { range, accountBars, accounts, daily, monthly, activity, activityTotal, logins, loginActivity, lastLogins, loginUsernames };
  } finally {
    db.close();
  }
}
