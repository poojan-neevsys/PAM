// AB#ST-013 (FR-ADM-01): User Administration. Administrators create users, deactivate and reactivate them, and set their groups.
// The authoritative PAM user store is PAM_APP_USER (one row per user: name, type, status, sign-in method), PAM_APP_GROUP
// (the groups) and PAM_APP_USER_GROUP (the groups of each user). server.ts reads these rows for every signed-in user that has one
// (savedAccessFor), so a saved status or group change decides sign-in and page access. Every create, status change and group
// change is written to pam_user_management_event (FR-MET-01, criterion 5). PIV-only: no password is stored; the user signs in
// through SSO (PIV).

import { DatabaseSync } from 'node:sqlite';
import { FEATURE_MPA_ROUTING_GROUP, USER_MANAGEMENT_GROUP, htmlPage } from './layout';
import { EMPTY_VALUE } from './emptyValue';
import { NO_LICENSE_GROUP, ensureUserAccountSchema, membershipChanges } from './userMetrics';

// AB#ST-013, criteria 3-4: the role groups and feature groups an administrator can choose.
export const ROLE_GROUP_CHOICES: readonly string[] = [
  'ADMINISTRATORS',
  'OGM_TECH_USERS',
  'ROLE_GMS',
  'ROLE_GMO',
  'ROLE_PORTFOLIO_DIRECTOR',
  'ROLE_GRANT_STAFF',
];
export const FEATURE_GROUP_CHOICES: readonly string[] = ['FEATURE_MPA', 'FEATURE_METRICS_ALERTS', 'FEATURE_METRICS_USERS'];

const ALL_USERS_GROUP = 'ALL_USERS';
// AB#ST-013, criterion 1: the only sign-in method of a PAM user (no password).
const PIV_SIGN_IN = 'piv';
// AB#FIX-08: the sign-in method of a user provisioned at the first Microsoft sign-in (no password is stored).
const AZURE_SIGN_IN_METHOD = 'azure';
const USER_TYPE_LABELS: Record<string, string> = { basic: 'Basic', administrator: 'Administrator' };
const NOTICE_TEXT: Record<string, string> = {
  created: 'User created.',
  deactivated: 'User deactivated.',
  reactivated: 'User reactivated.',
  groups: 'Groups saved.',
};

// A rule the user can fix (shown on the page). httpStatus is the response code of the refused request.
// field is the form field the rule is about ('' when it concerns the whole page); the page shows the message next to that field.
export class UserAdminError extends Error {
  readonly httpStatus: number;
  readonly field: string;
  constructor(message: string, httpStatus = 400, field = '') {
    super(message);
    this.httpStatus = httpStatus;
    this.field = field;
  }
}

export interface NewUserValues {
  email: string;
  firstName: string;
  lastName: string;
  userType: string; // basic or administrator
}

export interface GroupValues {
  role: string;
  portfolio: string;
  features: string[];
}

export interface AdminUser {
  username: string;
  firstName: string;
  lastName: string;
  userType: string;
  status: string; // active or inactive
  roleGroup: string; // '' when none
  portfolioGroups: string[];
  featureGroups: string[];
}

const EMAIL_PATTERN = /^[a-z0-9._%+-]+@[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}$/;
const NAME_PATTERN = /^[A-Za-zÀ-ɏ][A-Za-zÀ-ɏ .'-]{0,98}$/;
const PORTFOLIO_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _./-]{0,98}$/;

// AB#ST-013, criterion 1: the username is the lowercase email. Returns '' when the text is not an email address.
export function normalizeEmail(raw: string): string {
  const email = raw.trim().toLowerCase();
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? email : '';
}

// AB#ST-013, criterion 1: first and last names in proper case (each word starts with a capital letter).
export function properCase(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/(^|[\s'-])([a-zà-ɏ])/g, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

// AB#ST-013, criterion 1: checks the values of a new user (server side) and returns them normalised.
export function newUserFrom(v: NewUserValues): { email: string; firstName: string; lastName: string; userType: string } {
  const email = normalizeEmail(v.email);
  if (email === '') throw new UserAdminError('Enter a valid email address. It becomes the username.', 400, 'email');
  const firstName = properCase(v.firstName);
  if (!NAME_PATTERN.test(firstName)) {
    throw new UserAdminError('Enter a first name using letters, spaces, hyphens, apostrophes or periods.', 400, 'firstName');
  }
  const lastName = properCase(v.lastName);
  if (!NAME_PATTERN.test(lastName)) {
    throw new UserAdminError('Enter a last name using letters, spaces, hyphens, apostrophes or periods.', 400, 'lastName');
  }
  // AB#ST-028, criterion 2 (BR-ACC-02): a new user is Basic unless Administrator is chosen; no selection gives Basic.
  const userType = v.userType === '' || v.userType === undefined ? 'basic' : v.userType;
  if (userType !== 'basic' && userType !== 'administrator') {
    throw new UserAdminError('Choose the user type: Basic or Administrator.', 400, 'userType');
  }
  return { email, firstName, lastName, userType };
}

function isReservedGroup(group: string): boolean {
  const upper = group.toUpperCase();
  return (
    ROLE_GROUP_CHOICES.includes(upper) ||
    upper.startsWith('FEATURE_') ||
    upper === ALL_USERS_GROUP ||
    upper === NO_LICENSE_GROUP.toUpperCase()
  );
}

// AB#ST-013, criteria 3-4: one role group, one portfolio group and any number of feature groups.
function groupsFrom(v: GroupValues): GroupValues {
  if (!ROLE_GROUP_CHOICES.includes(v.role)) throw new UserAdminError('Choose one role group.', 400, 'role');
  const portfolio = v.portfolio.trim();
  if (!PORTFOLIO_PATTERN.test(portfolio) || isReservedGroup(portfolio)) {
    throw new UserAdminError(
      'Enter one portfolio group using letters, numbers, spaces, hyphens, underscores, periods or slashes.',
      400,
      'portfolio'
    );
  }
  const features = [...new Set(v.features)];
  if (features.some((f) => !FEATURE_GROUP_CHOICES.includes(f))) {
    throw new UserAdminError('Choose only the listed feature groups.', 400, 'feature');
  }
  return { role: v.role, portfolio, features };
}

// The group type stored in PAM_APP_GROUP.
function groupTypeOf(group: string): string {
  const upper = group.toUpperCase();
  if (upper === ALL_USERS_GROUP) return 'all_users';
  if (ROLE_GROUP_CHOICES.includes(upper)) return 'role';
  if (upper.startsWith('FEATURE_')) return 'feature';
  return 'portfolio';
}

export function ensureUserAdminSchema(db: DatabaseSync): void {
  ensureUserAccountSchema(db);
  // AB#ST-013 (FR-ADM-01): the PAM user store.
  db.exec(`CREATE TABLE IF NOT EXISTS PAM_APP_USER (
    user_email TEXT PRIMARY KEY,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    user_type TEXT NOT NULL,
    status TEXT NOT NULL,
    sign_in_method TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`);
  // AB#PAM-11, criterion 1: the last login time and the login count of a user, added for existing databases (the rows
  // are kept). Empty and 0 until a sign-in is recorded.
  const userColumns = new Set(
    (db.prepare('PRAGMA table_info(PAM_APP_USER)').all() as unknown as { name: string }[]).map((c) => String(c.name))
  );
  if (!userColumns.has('last_login_at')) {
    db.exec("ALTER TABLE PAM_APP_USER ADD COLUMN last_login_at TEXT NOT NULL DEFAULT ''");
  }
  if (!userColumns.has('login_count')) {
    db.exec('ALTER TABLE PAM_APP_USER ADD COLUMN login_count INTEGER NOT NULL DEFAULT 0');
  }
  db.exec(`CREATE TABLE IF NOT EXISTS PAM_APP_GROUP (
    group_name TEXT PRIMARY KEY,
    group_type TEXT NOT NULL
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS PAM_APP_USER_GROUP (
    user_email TEXT NOT NULL,
    group_name TEXT NOT NULL,
    PRIMARY KEY (user_email, group_name)
  )`);
}

// Runs the work in one transaction (rolled back on any error). Every value is a bound parameter.
function withTransaction<T>(dbPath: string, work: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(dbPath);
  try {
    ensureUserAdminSchema(db);
    db.exec('BEGIN');
    try {
      const result = work(db);
      db.exec('COMMIT');
      return result;
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  } finally {
    db.close();
  }
}

interface StoredUser {
  firstName: string;
  lastName: string;
  userType: string;
  status: string;
  groups: string[];
}

// The saved user and its groups; undefined when PAM_APP_USER has no row for the email.
function loadUser(db: DatabaseSync, email: string): StoredUser | undefined {
  const row = db
    .prepare('SELECT first_name AS firstName, last_name AS lastName, user_type AS userType, status FROM PAM_APP_USER WHERE user_email = ?')
    .get(email) as unknown as { firstName: string; lastName: string; userType: string; status: string } | undefined;
  if (row === undefined) return undefined;
  const groups = db
    .prepare('SELECT group_name AS groupName FROM PAM_APP_USER_GROUP WHERE user_email = ? ORDER BY group_name')
    .all(email) as unknown as { groupName: string }[];
  return {
    firstName: String(row.firstName),
    lastName: String(row.lastName),
    userType: String(row.userType),
    status: String(row.status),
    groups: groups.map((g) => String(g.groupName)),
  };
}

// Every group of a user with the user's status (the form of membershipChanges).
// AB#ST-026, criterion 2: a user with no group rows is logged against NO_LICENSE_GROUP, so a status change is still recorded.
function membershipOf(groups: string[], status: string): Map<string, string> {
  const logged = groups.length > 0 ? groups : [NO_LICENSE_GROUP];
  return new Map<string, string>(logged.map((g) => [g, status] as const));
}

// Replaces the user's group rows (PAM_APP_USER_GROUP) and registers each group in PAM_APP_GROUP.
function writeGroups(db: DatabaseSync, email: string, groups: string[]): void {
  db.prepare('DELETE FROM PAM_APP_USER_GROUP WHERE user_email = ?').run(email);
  const register = db.prepare('INSERT OR IGNORE INTO PAM_APP_GROUP (group_name, group_type) VALUES (?, ?)');
  const link = db.prepare('INSERT INTO PAM_APP_USER_GROUP (user_email, group_name) VALUES (?, ?)');
  for (const g of groups) {
    register.run(g, groupTypeOf(g));
    link.run(email, g);
  }
}

// AB#ST-013, criterion 5 (FR-MET-01): one change row per added, removed or status-changed group.
function recordChanges(db: DatabaseSync, email: string, before: Map<string, string>, after: Map<string, string>, now: Date): void {
  const at = now.toISOString();
  const event = db.prepare(
    'INSERT INTO pam_user_management_event (user_email, license_group, change_type, status, occurred_at) VALUES (?, ?, ?, ?, ?)'
  );
  for (const c of membershipChanges(before, after)) event.run(email, c.group, c.type, c.status, at);
}

// AB#ST-013, criteria 1 and 5: creates a PIV-only user (no password) with its name and type, active, in ALL_USERS, and records the
// creation. Returns the username (the lowercase email).
export function createUser(dbPath: string, values: NewUserValues, now: Date = new Date()): string {
  const v = newUserFrom(values);
  withTransaction(dbPath, (db) => {
    if (loadUser(db, v.email) !== undefined) throw new UserAdminError('A user with this email already exists.', 400, 'email');
    const at = now.toISOString();
    db.prepare(
      'INSERT INTO PAM_APP_USER (user_email, first_name, last_name, user_type, status, sign_in_method, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(v.email, v.firstName, v.lastName, v.userType, 'active', PIV_SIGN_IN, at, at);
    writeGroups(db, v.email, [ALL_USERS_GROUP]);
    recordChanges(db, v.email, new Map<string, string>(), membershipOf([ALL_USERS_GROUP], 'active'), now);
  });
  return v.email;
}

// AB#FIX-08, criterion 3: every role, feature and admin group the code defines, given to the emails in PAM_ADMIN_EMAILS.
export const ADMIN_USER_GROUPS: readonly string[] = [
  ALL_USERS_GROUP,
  ...ROLE_GROUP_CHOICES,
  ...FEATURE_GROUP_CHOICES,
  FEATURE_MPA_ROUTING_GROUP,
  USER_MANAGEMENT_GROUP,
];

// AB#FIX-08, criteria 3-4: the first sign-in of an allowed Microsoft account creates its PAM user (active, no password) with
// the first and last name from the display name and the given groups; the same rows and events as createUser. An existing user
// (active or deactivated) is left as it is, so a deactivated user stays blocked and keeps its groups.
export function provisionSignedInUser(
  dbPath: string,
  values: { email: string; displayName: string; groups: string[]; administrator: boolean },
  now: Date = new Date()
): void {
  const email = normalizeEmail(values.email);
  if (email === '') throw new UserAdminError('Enter a valid email address. It becomes the username.', 400, 'email');
  const groups = [...new Set(values.groups.map((g) => g.trim()).filter((g) => g !== ''))];
  if (groups.length === 0) throw new UserAdminError('No default group is configured for new users.', 400, 'groups');
  const parts = values.displayName.trim().replace(/\s+/g, ' ').split(' ').filter((p) => p !== '');
  const firstName = properCase(parts[0] ?? '');
  const lastName = properCase(parts.slice(1).join(' '));
  withTransaction(dbPath, (db) => {
    if (loadUser(db, email) !== undefined) return;
    const at = now.toISOString();
    db.prepare(
      'INSERT INTO PAM_APP_USER (user_email, first_name, last_name, user_type, status, sign_in_method, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).run(email, firstName, lastName, values.administrator ? 'administrator' : 'basic', 'active', AZURE_SIGN_IN_METHOD, at, at);
    writeGroups(db, email, groups);
    recordChanges(db, email, new Map<string, string>(), membershipOf(groups, 'active'), now);
  });
}

// AB#ST-013, criteria 2 and 5: deactivates or reactivates a user. The saved status decides its sign-in (savedAccessFor).
export function setUserStatus(dbPath: string, email: string, status: 'active' | 'inactive', now: Date = new Date()): void {
  const user = normalizeEmail(email);
  if (user === '') throw new UserAdminError('User not found.', 404);
  withTransaction(dbPath, (db) => {
    const found = loadUser(db, user);
    if (found === undefined) throw new UserAdminError('User not found.', 404);
    db.prepare('UPDATE PAM_APP_USER SET status = ?, updated_at = ? WHERE user_email = ?').run(status, now.toISOString(), user);
    recordChanges(db, user, membershipOf(found.groups, found.status), membershipOf(found.groups, status), now);
  });
}

// AB#ST-013, criteria 3-5: sets the user's role group, portfolio group and feature groups. ALL_USERS is kept; the old role, portfolio
// and feature groups are replaced. The saved groups decide the user's page and action access (savedAccessFor). The change is recorded.
export function setUserGroups(dbPath: string, email: string, values: GroupValues, now: Date = new Date()): void {
  const user = normalizeEmail(email);
  if (user === '') throw new UserAdminError('User not found.', 404);
  const g = groupsFrom(values);
  withTransaction(dbPath, (db) => {
    const found = loadUser(db, user);
    if (found === undefined) throw new UserAdminError('User not found.', 404);
    const groups = [ALL_USERS_GROUP, g.role, g.portfolio, ...g.features];
    recordChanges(db, user, membershipOf(found.groups, found.status), membershipOf(groups, found.status), now);
    writeGroups(db, user, groups);
  });
}

// AB#PAM-11, criterion 1: records a successful sign-in on the user's row: the last login time (UTC) and one more login. A user
// with no PAM_APP_USER row (an identity that is not in the user store) is left as it is.
export function recordUserLogin(dbPath: string, email: string, now: Date = new Date()): void {
  const user = normalizeEmail(email);
  if (user === '') return;
  withTransaction(dbPath, (db) => {
    db.prepare('UPDATE PAM_APP_USER SET last_login_at = ?, login_count = login_count + 1 WHERE user_email = ?').run(
      now.toISOString(),
      user
    );
  });
}

// AB#ST-013, criteria 2-4 (FR-ADM-01): the status and groups saved for a user in PAM_APP_USER / PAM_APP_USER_GROUP.
// Returns undefined when the user has no saved record. AB#ST-055, criterion 1: the signed-in SSO email is mapped here to its PAM
// user and groups; the caller (server.ts resolveAccess) refuses an identity that returns undefined.
export interface SavedAccess {
  active: boolean;
  groups: string[];
}
export function savedAccessFor(dbPath: string, email: string): SavedAccess | undefined {
  const user = normalizeEmail(email);
  if (user === '') return undefined;
  const db = new DatabaseSync(dbPath);
  try {
    ensureUserAdminSchema(db);
    const found = loadUser(db, user);
    return found === undefined ? undefined : { active: found.status === 'active', groups: found.groups };
  } finally {
    db.close();
  }
}

function isFeatureGroup(group: string): boolean {
  return group.toUpperCase().startsWith('FEATURE_');
}

// AB#ST-013, criteria 1-5: every user of the screen, with the status, role group, portfolio groups and feature groups.
export function readAdminUsers(dbPath: string): AdminUser[] {
  const db = new DatabaseSync(dbPath);
  try {
    ensureUserAdminSchema(db);
    const rows = db
      .prepare(
        `SELECT u.user_email AS email, u.first_name AS firstName, u.last_name AS lastName, u.user_type AS userType, u.status AS status,
                g.group_name AS groupName
         FROM PAM_APP_USER u LEFT JOIN PAM_APP_USER_GROUP g ON g.user_email = u.user_email
         ORDER BY u.user_email, g.group_name`
      )
      .all() as unknown as {
      email: string;
      firstName: string;
      lastName: string;
      userType: string;
      status: string;
      groupName: string | null;
    }[];
    const byUser = new Map<string, AdminUser>();
    for (const r of rows) {
      const email = String(r.email);
      let u = byUser.get(email);
      if (u === undefined) {
        u = {
          username: email,
          firstName: String(r.firstName),
          lastName: String(r.lastName),
          userType: String(r.userType),
          status: String(r.status),
          roleGroup: '',
          portfolioGroups: [],
          featureGroups: [],
        };
        byUser.set(email, u);
      }
      if (r.groupName === null) continue; // a user with no group row yet
      const group = String(r.groupName);
      if (ROLE_GROUP_CHOICES.includes(group)) u.roleGroup = group;
      else if (isFeatureGroup(group)) u.featureGroups.push(group);
      else if (group.toUpperCase() !== ALL_USERS_GROUP) u.portfolioGroups.push(group);
    }
    return [...byUser.values()];
  } finally {
    db.close();
  }
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export interface UserAdminView {
  selected?: string; // username whose status and groups are shown
  notice?: string; // key of NOTICE_TEXT
  error?: string; // message of a refused change
  errorField?: string; // the form field the error belongs to ('' or undefined: the whole page)
  values?: Partial<NewUserValues>; // the Create user values to show again after an error
}

function statusLabel(status: string): string {
  return status === 'active' ? 'Active' : 'Inactive';
}

// AB#ST-013, criteria 1-5: the User Administration page (the screen of FR-ADM-01). All values are escaped.
export function userAdminPage(dbPath: string, view: UserAdminView): string {
  const users = readAdminUsers(dbPath);
  const chosen = users.find((u) => u.username === view.selected);
  const v = view.values ?? {};
  const noticeText = NOTICE_TEXT[view.notice ?? ''] ?? '';
  const fieldError = view.error && view.errorField ? view.errorField : '';
  // Page-level messages are announced at the top; a field message is shown next to its field.
  const alert = view.error && fieldError === '' ? `<p role="alert">${esc(view.error)}</p>` : '';
  const notice = noticeText !== '' ? `<p role="status">${esc(noticeText)}</p>` : '';

  // Field message (with a stable id) and the aria attributes that tie the input to it. The first field in error gets the focus.
  const messageFor = (field: string, id: string) =>
    fieldError === field && view.error ? `<span class="field-error" id="${id}" role="alert">${esc(view.error)}</span>` : '';
  const linkAttrs = (field: string, id: string) =>
    fieldError === field && view.error ? ` aria-invalid="true" aria-describedby="${id}" autofocus` : '';

  const typeRadios = Object.entries(USER_TYPE_LABELS)
    .map(
      ([value, label]) =>
        `<label><input type="radio" name="userType" value="${value}"${(v.userType || 'basic') === value ? ' checked' : ''}> ${label}</label>`
    )
    .join(' ');

  const rows = users
    .map((u) => {
      const name = `${u.firstName} ${u.lastName}`.trim();
      return `<tr><th scope="row">${esc(u.username)}</th><td>${esc(name || EMPTY_VALUE)}</td><td>${esc(USER_TYPE_LABELS[u.userType] ?? EMPTY_VALUE)}</td><td>${esc(statusLabel(u.status))}</td><td>${esc(u.roleGroup || EMPTY_VALUE)}</td><td>${esc(u.portfolioGroups.join(', ') || EMPTY_VALUE)}</td><td>${esc(u.featureGroups.join(', ') || EMPTY_VALUE)}</td><td><a href="/admin/users?user=${encodeURIComponent(u.username)}">Manage<span class="visually-hidden"> ${esc(u.username)}</span></a></td></tr>`;
    })
    .join('');

  let manage = '';
  if (chosen !== undefined) {
    const roleOptions = [
      `<option value=""${chosen.roleGroup === '' ? ' selected' : ''}>Choose a role group</option>`,
      ...ROLE_GROUP_CHOICES.map((g) => `<option value="${esc(g)}"${chosen.roleGroup === g ? ' selected' : ''}>${esc(g)}</option>`),
    ].join('');
    const featureBoxes = FEATURE_GROUP_CHOICES.map(
      (f, i) =>
        `<label><input type="checkbox" name="feature" value="${esc(f)}" id="feature-${i}"${chosen.featureGroups.includes(f) ? ' checked' : ''}> ${esc(f)}</label>`
    ).join(' ');
    const statusButton =
      chosen.status === 'active'
        ? '<button type="submit" name="action" value="deactivate">Deactivate user</button>'
        : '<button type="submit" name="action" value="reactivate">Reactivate user</button>';
    const featureAttrs = fieldError === 'feature' && view.error ? ' aria-invalid="true" aria-describedby="feature-error"' : '';
    manage = `<section aria-labelledby="manage-heading"><h2 id="manage-heading">Manage ${esc(chosen.username)}</h2>
<p>Status: ${esc(statusLabel(chosen.status))}</p>
<form method="post" action="/admin/users/status" aria-label="Status"><input type="hidden" name="email" value="${esc(chosen.username)}">${statusButton}</form>
<form method="post" action="/admin/users/groups" aria-label="Groups"><input type="hidden" name="email" value="${esc(chosen.username)}">
<p><label for="role-group">Role group</label><select id="role-group" name="role" required${linkAttrs('role', 'role-group-error')}>${roleOptions}</select>${messageFor('role', 'role-group-error')}</p>
<p><label for="portfolio-group">Portfolio group</label><input id="portfolio-group" name="portfolio" required maxlength="99" value="${esc(chosen.portfolioGroups[0] ?? '')}"${linkAttrs('portfolio', 'portfolio-group-error')}>${messageFor('portfolio', 'portfolio-group-error')}</p>
<fieldset${featureAttrs}><legend>Feature groups</legend>${featureBoxes}${messageFor('feature', 'feature-error')}</fieldset>
<button type="submit">Save groups</button></form></section>`;
  }

  const body = `<main><h1>User Administration</h1>${alert}${notice}
<section aria-labelledby="create-heading"><h2 id="create-heading">Create user</h2>
<form method="post" action="/admin/users" aria-label="Create user">
<p><label for="new-email">Email (username)</label><input id="new-email" name="email" type="email" required maxlength="254" autocomplete="off" value="${esc(v.email ?? '')}"${linkAttrs('email', 'new-email-error')}>${messageFor('email', 'new-email-error')}</p>
<p><label for="new-first-name">First name</label><input id="new-first-name" name="firstName" required maxlength="99" value="${esc(v.firstName ?? '')}"${linkAttrs('firstName', 'new-first-name-error')}>${messageFor('firstName', 'new-first-name-error')}</p>
<p><label for="new-last-name">Last name</label><input id="new-last-name" name="lastName" required maxlength="99" value="${esc(v.lastName ?? '')}"${linkAttrs('lastName', 'new-last-name-error')}>${messageFor('lastName', 'new-last-name-error')}</p>
<fieldset${fieldError === 'userType' && view.error ? ' aria-invalid="true" aria-describedby="new-user-type-error"' : ''}><legend>User type</legend>${typeRadios}${messageFor('userType', 'new-user-type-error')}</fieldset>
<p>Sign-in is by PIV only. No password is set.</p>
<button type="submit">Create user</button></form></section>
<section aria-labelledby="users-heading"><h2 id="users-heading">Users</h2>
<table><caption>Users, their status and groups</caption><thead><tr><th scope="col">Username</th><th scope="col">Name</th><th scope="col">Type</th><th scope="col">Status</th><th scope="col">Role group</th><th scope="col">Portfolio group</th><th scope="col">Feature groups</th><th scope="col">Action</th></tr></thead><tbody>${rows}</tbody></table>
</section>${manage}</main>`;
  return htmlPage('User Administration', body, '/admin/users');
}
