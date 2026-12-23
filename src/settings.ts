// AB#ST-014 (FR-ADM-02): Settings. Administrators view and change the settings of PAM: switches, mailbox addresses, test lists
// and thresholds. Each setting keeps its configuration name (PAM_*, read by the readers of featureFlags.ts, signIn.ts,
// xlsxExport.ts and the mail code). A saved value is stored in PAM_SETTING, applied to the running process at once and again
// at start-up (applySavedSettings). Every change is written to PAM_SETTING_AUDIT (criterion 2, "Changes are audited").

import { DatabaseSync } from 'node:sqlite';
import { htmlPage } from './layout';
import {
  isAssignmentEditEnabled,
  isContactEditEnabled,
  isInactivityEmailsEnabled,
  isMpaProcessingEnabled,
  isTestModeEnabled,
  isUpstreamWritebackEnabled,
  isUsageCaptureEnabled,
} from './featureFlags';
import { readSupportMailbox } from './signIn';
import { readExportMaxRows } from './xlsxExport';
import { readBusinessDaysToDue, readDueHourEt, readExcludeHolidays } from './mpaRouting/dueTime';
import { MAILBOX_POLL_JOB, NIGHTLY_CHAIN_STEPS } from './nightlyChain/steps';
import { DATA_LOAD_MONITOR_PATH } from './dataLoadMonitor';

type Env = Record<string, string | undefined>;

export type SettingKind = 'switch' | 'mailbox' | 'addresses' | 'threshold' | 'text' | 'time';

export interface SettingDef {
  key: string; // the pam.* name shown on the screen
  label: string; // the visible label of the setting
  envName: string; // the configuration variable the setting is read from
  kind: SettingKind;
  required: boolean; // a mailbox that must have an address
  current: (env: Env) => string; // the value the configuration reader gives now (before any saved change)
}

// AB#PAM-14, U-14.5 G-ADM-01 (10-mpa-settings.md section 2): the value a setting has when its configuration name is not set.
function switchOf(raw: string | undefined, fallback: boolean): string {
  const v = (raw ?? '').trim();
  return v === 'true' || v === 'false' ? v : String(fallback);
}

function textOf(raw: string | undefined, fallback: string): string {
  const v = (raw ?? '').trim();
  return v === '' ? fallback : v;
}

function wholeNumberOf(raw: string | undefined, fallback: number): string {
  const v = (raw ?? '').trim();
  return /^\d{1,7}$/.test(v) && Number(v) > 0 ? String(Number(v)) : String(fallback);
}

// AB#PAM-14, U-14.5 G-ADM-01: builders for the settings that have no reader of their own yet (the value is kept in PAM_SETTING and
// applied to the configuration name, as the other settings are).
function thresholdSetting(key: string, label: string, envName: string, fallback: number): SettingDef {
  return { key, label, envName, kind: 'threshold', required: true, current: (env) => wholeNumberOf(env[envName], fallback) };
}

function mailboxSetting(key: string, label: string, envName: string, required: boolean): SettingDef {
  return { key, label, envName, kind: 'mailbox', required, current: (env) => (env[envName] ?? '').trim() };
}

function textSetting(key: string, label: string, envName: string, required: boolean, fallback: string): SettingDef {
  return { key, label, envName, kind: 'text', required, current: (env) => textOf(env[envName], fallback) };
}

function switchSetting(key: string, label: string, envName: string, fallback: boolean): SettingDef {
  return { key, label, envName, kind: 'switch', required: true, current: (env) => switchOf(env[envName], fallback) };
}

// AB#ST-014, criterion 1: the settings the Settings screen lists (switches, mailbox addresses, test lists and thresholds).
export const SETTINGS: readonly SettingDef[] = [
  {
    key: 'pam.feature.contactEdit',
    label: 'Contact editing',
    envName: 'PAM_FEATURE_CONTACTEDIT',
    kind: 'switch',
    required: true,
    current: (env) => String(isContactEditEnabled(env)),
  },
  {
    key: 'pam.feature.assignmentEdit',
    label: 'Grantor assignment editing',
    envName: 'PAM_FEATURE_ASSIGNMENTEDIT',
    kind: 'switch',
    required: true,
    current: (env) => String(isAssignmentEditEnabled(env)),
  },
  {
    key: 'pam.feature.upstreamWriteback',
    label: 'Upstream writeback',
    envName: 'PAM_FEATURE_UPSTREAMWRITEBACK',
    kind: 'switch',
    required: true,
    current: (env) => String(isUpstreamWritebackEnabled(env)),
  },
  {
    key: 'pam.metrics.capture',
    label: 'Daily usage capture',
    envName: 'PAM_FEATURE_USAGECAPTURE',
    kind: 'switch',
    required: true,
    current: (env) => String(isUsageCaptureEnabled(env)),
  },
  {
    key: 'pam.support.mailbox',
    label: 'PAM support mailbox',
    envName: 'PAM_SUPPORT_MAILBOX',
    kind: 'mailbox',
    required: true,
    current: (env) => readSupportMailbox(env),
  },
  {
    key: 'pam.email.bcc',
    label: 'Shared mailbox (BCC of sent email)',
    envName: 'PAM_EMAIL_BCC',
    kind: 'mailbox',
    required: false,
    current: (env) => (env.PAM_EMAIL_BCC ?? '').trim(),
  },
  {
    key: 'pam.mpa.testRecipients',
    label: 'Test recipients (test mode list)',
    envName: 'PAM_EMAIL_ADMINS',
    kind: 'addresses',
    required: false,
    current: (env) => (env.PAM_EMAIL_ADMINS ?? '').trim(),
  },
  {
    key: 'pam.export.maxRows',
    label: 'Maximum rows per export',
    envName: 'PAM_EXPORT_MAX_ROWS',
    kind: 'threshold',
    required: true,
    current: (env) => String(readExportMaxRows(env)),
  },
  // AB#ST-035, criterion 1 (NFR-MNT-04.2): the inactivity emails and MPA processing switches are runtime settings too.
  // Appended after the existing rows so the row ids of the other settings stay the same.
  {
    key: 'pam.feature.inactivityEmails',
    label: 'Inactivity emails',
    envName: 'PAM_FEATURE_INACTIVITYEMAILS',
    kind: 'switch',
    required: true,
    current: (env) => String(isInactivityEmailsEnabled(env)),
  },
  {
    key: 'pam.mpa.processing',
    label: 'MPA processing',
    envName: 'PAM_MPA_PROCESSING',
    kind: 'switch',
    required: true,
    current: (env) => String(isMpaProcessingEnabled(env)),
  },
  // AB#ST-035, criterion 1 (NFR-MNT-04.2): the test mode switch. On: every email goes only to the test list (PAM_EMAIL_ADMINS).
  // Off does not send to real recipients outside production (see isTestModeOn). Read per send, so no deployment is needed.
  {
    key: 'pam.email.testMode',
    label: 'Test mode',
    envName: 'PAM_TEST_MODE',
    kind: 'switch',
    required: true,
    current: (env) => String(isTestModeEnabled(env)),
  },
  // AB#PAM-12, criterion 2 and AB#ST-031 (N-10): the job failure receivers. A saved list is read by the failure email at send time
  // (jobFailureEmail.ts readJobAlertReceivers), so the change applies at once. Not required: an empty list sends nothing.
  {
    key: 'pam.job.alertReceivers',
    label: 'Job failure alert receivers',
    envName: 'JOB_ALERT_RECEIVERS',
    kind: 'addresses',
    required: false,
    current: (env) => (env.JOB_ALERT_RECEIVERS ?? '').trim(),
  },
  // AB#PAM-14, U-07 G-PRD-36 (AC19, AC20; 10-mpa-settings.md:63-65): the due-time settings. Read by mpaRouting/dueTime.ts
  // from their configuration names, so a saved value applies at once. Defaults: 20 (8 PM ET) and 3 business days.
  {
    key: 'pam.mpa.dueHourET',
    label: 'Due time hour (ET)',
    envName: 'PAM_MPA_DUE_HOUR_ET',
    kind: 'threshold',
    required: true,
    current: (env) => String(readDueHourEt(env)),
  },
  {
    key: 'pam.mpa.businessDaysToDue',
    label: 'Business days to due',
    envName: 'PAM_MPA_BUSINESS_DAYS_TO_DUE',
    kind: 'threshold',
    required: true,
    current: (env) => String(readBusinessDaysToDue(env)),
  },
  // AB#PAM-14, U-07 G-PRD-36 (AC20; D-003): the holiday setting is built but off. No holiday calendar exists, so it has no effect yet.
  {
    key: 'pam.mpa.excludeHolidays',
    label: 'Exclude federal holidays from business days',
    envName: 'PAM_MPA_EXCLUDE_HOLIDAYS',
    kind: 'switch',
    required: true,
    current: (env) => String(readExcludeHolidays(env)),
  },
  // AB#PAM-14, U-14.5 G-ADM-01 (AC1; 10-mpa-settings.md section 2): the rest of the settings. Defaults are the values today.
  switchSetting('pam.mpa.acceptingEmails', 'Accept intake emails', 'PAM_MPA_ACCEPTING_EMAILS', true),
  switchSetting('pam.mpa.testMode', 'Send all MPA emails to the test list only', 'PAM_MPA_TEST_MODE', false),
  mailboxSetting('pam.mpa.intakeAddress', 'MPA intake mailbox', 'PAM_MPA_INTAKE_ADDRESS', false),
  mailboxSetting('pam.mpa.decisionAddress', 'Mailbox for email decisions', 'PAM_MPA_DECISION_ADDRESS', false),
  mailboxSetting('pam.mpa.deadLetterMailbox', 'Needs-routing mailbox', 'PAM_MPA_DEAD_LETTER_MAILBOX', false),
  textSetting('pam.mpa.allowedSenderDomains', 'Domains accepted for intake and decisions', 'PAM_MPA_ALLOWED_SENDER_DOMAINS', false, ''),
  textSetting('pam.mpa.inbox.allowedDomain', 'Domain required for Payment Review Inbox emails', 'PAM_MPA_INBOX_ALLOWED_DOMAIN', true, 'acf.hhs.gov'),
  {
    key: 'pam.mpa.reminderTime',
    label: 'Daily notification time (ET, HH:mm)',
    envName: 'PAM_MPA_REMINDER_TIME',
    kind: 'time',
    required: true,
    current: (env) => textOf(env.PAM_MPA_REMINDER_TIME, '08:00'),
  },
  thresholdSetting('pam.mpa.reminderWindowHours', 'Reminder window (hours)', 'PAM_MPA_REMINDER_WINDOW_HOURS', 24),
  thresholdSetting('pam.mpa.queueRefreshSeconds', 'Queue auto-refresh (seconds)', 'PAM_MPA_QUEUE_REFRESH_SECONDS', 30),
  mailboxSetting('pam.email.noReply', 'No-reply system sender address', 'PAM_EMAIL_NO_REPLY', false),
  thresholdSetting('pam.email.batchSize', 'Email batch size', 'PAM_EMAIL_BATCH_SIZE', 4),
  thresholdSetting('pam.email.waitMinutes', 'Wait between email batches (minutes)', 'PAM_EMAIL_WAIT_MINUTES', 2),
  thresholdSetting('pam.email.subjectCharCutoff', 'Email subject character cutoff', 'PAM_EMAIL_SUBJECT_CHAR_CUTOFF', 30),
  thresholdSetting('pam.writeback.retryLimit', 'Retries on upstream writeback failure', 'PAM_WRITEBACK_RETRY_LIMIT', 3),
  thresholdSetting('pam.accounts.warningDays', 'Inactivity warning after (days)', 'PAM_ACCOUNTS_WARNING_DAYS', 30),
  thresholdSetting('pam.accounts.disableDays', 'Account deactivation after (days)', 'PAM_ACCOUNTS_DISABLE_DAYS', 45),
  // AB#PAM-18, criterion 3 (R-44): the total licences. Not in the data, so the setting holds it (default 160).
  thresholdSetting('pam.licenses.total', 'Total licenses', 'PAM_LICENSES_TOTAL', 160),
  thresholdSetting('pam.metrics.trendDays', 'Metric trend comparison (days)', 'PAM_METRICS_TREND_DAYS', 30),
  thresholdSetting('pam.metrics.trendDays.uei', 'UEI metric trend comparison (days)', 'PAM_METRICS_TREND_DAYS_UEI', 80),
  thresholdSetting('pam.reports.trendMonths', 'Reports trend chart (months)', 'PAM_REPORTS_TREND_MONTHS', 3),
  thresholdSetting('pam.grid.maxLoadMore', 'Maximum rows loaded by Load More', 'PAM_GRID_MAX_LOAD_MORE', 500),
  textSetting('pam.history.excludedGrantEvents', 'Event IDs hidden on grant History', 'PAM_HISTORY_EXCLUDED_GRANT_EVENTS', false, '1, 2, 3, 13'),
  textSetting(
    'pam.history.excludedRecipientEvents',
    'Event IDs hidden on recipient History',
    'PAM_HISTORY_EXCLUDED_RECIPIENT_EVENTS',
    false,
    '1, 2, 3, 6, 7, 9'
  ),
  thresholdSetting('pam.sync.batchSize', 'Upstream page size', 'PAM_SYNC_BATCH_SIZE', 750),
  thresholdSetting('pam.sync.retryLimit', 'Upstream retries', 'PAM_SYNC_RETRY_LIMIT', 3),
  thresholdSetting('pam.sync.waitMinutes', 'Wait before an upstream retry (minutes)', 'PAM_SYNC_WAIT_MINUTES', 1),
  textSetting(
    'pam.quickLinks',
    'Quick Links (names of the public links)',
    'PAM_QUICK_LINKS',
    false,
    'GrantSolutions, PMS, Grants.gov, SAM.gov, USASpending.gov'
  ),
];

// AB#PAM-14, U-14.5 G-ADM-01 (FR-JOB-07; 10-mpa-settings.md section 2 pam.job.[name].enabled): one row per scheduled job, the mailbox
// poll included, with its default (on). The on/off choice is kept by the Data load monitor (UPV2_JOB_SWITCH), so these rows link
// there and are not saved on this screen (a second store for the same switch would disagree with the monitor).
export const JOB_ENABLED_SETTINGS: readonly { key: string; name: string }[] = [...NIGHTLY_CHAIN_STEPS, MAILBOX_POLL_JOB].map(
  (job) => ({ key: `pam.job.${job.code}.enabled`, name: job.name })
);

// AB#PAM-14, U-14.5 G-ADM-01 (AC2): the keys renamed to their Appian names. A value saved under an old key is applied to the new key.
export const LEGACY_SETTING_KEYS: Readonly<Record<string, string>> = {
  'pam.feature.usageCapture': 'pam.metrics.capture',
  'pam.email.testAdmins': 'pam.mpa.testRecipients',
  'pam.mode.test': 'pam.email.testMode',
};

// AB#PAM-18, criterion 3 (R-44): the total licences read by the User Metrics page (pam.licenses.total, default 160).
export function readLicensesTotal(env: Env = process.env): number {
  return Number(wholeNumberOf(env.PAM_LICENSES_TOTAL, 160));
}

const EMAIL_PATTERN = /^[^\s@<>"'`,;]+@[^\s@<>"'`,;]+\.[^\s@<>"'`,;]+$/;
// AB#PAM-14, U-14.5 G-ADM-01: a domain name such as acf.hhs.gov (no @, no spaces).
const DOMAIN_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;

// AB#ST-014, criterion 2: checks one submitted value (server side). Returns the value to store or the message to show.
function validate(def: SettingDef, raw: string): { value: string } | { error: string } {
  const v = raw.trim();
  if (def.kind === 'switch') {
    return v === 'true' || v === 'false' ? { value: v } : { error: 'Choose On or Off.' };
  }
  if (def.kind === 'mailbox') {
    if (v === '') return def.required ? { error: 'Enter an email address.' } : { value: '' };
    return v.length <= 254 && EMAIL_PATTERN.test(v) ? { value: v } : { error: 'Enter a valid email address.' };
  }
  if (def.kind === 'addresses') {
    const list = v
      .split(/[,;]/)
      .map((a) => a.trim())
      .filter((a) => a !== '');
    if (list.every((a) => a.length <= 254 && EMAIL_PATTERN.test(a))) return { value: list.join(', ') };
    return { error: 'Enter email addresses separated by commas. Each must be a valid email address.' };
  }
  // AB#PAM-14, U-14.5 G-ADM-01 (AC1, AC3): the text and time settings have their own checks, so an admin can save them (and each save is audited).
  if (def.kind === 'time') {
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
      ? { value: v }
      : { error: 'Enter a time as HH:mm, Eastern time (00:00 to 23:59).' };
  }
  if (def.kind === 'text') {
    if (v === '') return def.required ? { error: 'Enter a value.' } : { value: '' };
    if (v.length > 2000) return { error: 'Enter at most 2000 characters.' };
    // AB#PAM-14, U-14.5 G-ADM-01: domain lists (sender domains, the Payment Review Inbox domain).
    if (def.key === 'pam.mpa.allowedSenderDomains') {
      const list = v
        .split(/[,;]/)
        .map((d) => d.trim())
        .filter((d) => d !== '');
      return list.every((d) => DOMAIN_PATTERN.test(d))
        ? { value: list.join(', ') }
        : { error: 'Enter domains separated by commas, for example agency.gov, contractor.com.' };
    }
    if (def.key === 'pam.mpa.inbox.allowedDomain') {
      return DOMAIN_PATTERN.test(v) ? { value: v } : { error: 'Enter a domain, for example acf.hhs.gov.' };
    }
    // AB#PAM-14, U-14.5 G-ADM-01: the Event ID lists (History) are whole numbers separated by commas.
    if (def.key === 'pam.history.excludedGrantEvents' || def.key === 'pam.history.excludedRecipientEvents') {
      const list = v
        .split(/[,;]/)
        .map((n) => n.trim())
        .filter((n) => n !== '');
      return list.every((n) => /^\d{1,9}$/.test(n))
        ? { value: list.join(', ') }
        : { error: 'Enter event IDs as whole numbers separated by commas.' };
    }
    return { value: v };
  }
  // AB#PAM-14, U-07 G-PRD-36 (AC19, AC20): the due-time settings accept only the values their readers use (mpaRouting/dueTime.ts),
  // so every saved value is the value applied.
  if (def.key === 'pam.mpa.dueHourET') {
    return /^\d{1,2}$/.test(v) && Number(v) <= 23
      ? { value: String(Number(v)) }
      : { error: 'Enter a whole number from 0 to 23 (the hour of the day, ET).' };
  }
  if (def.key === 'pam.mpa.businessDaysToDue') {
    return /^\d{1,2}$/.test(v) && Number(v) > 0
      ? { value: String(Number(v)) }
      : { error: 'Enter a whole number from 1 to 99.' };
  }
  return /^\d{1,7}$/.test(v) && Number(v) > 0
    ? { value: String(Number(v)) }
    : { error: 'Enter a whole number greater than 0, up to 7 digits.' };
}

// AB#PAM-14, U-07 G-PRD-36: the due-time settings. A form that predates them keeps their value in effect now (as a switch does).
const DUE_TIME_SETTING_KEYS: readonly string[] = ['pam.mpa.dueHourET', 'pam.mpa.businessDaysToDue'];

// The value in effect now: the configuration reader's value, normalised the same way a saved value is.
function effectiveValue(def: SettingDef, env: Env): string {
  const raw = def.current(env);
  const r = validate(def, raw);
  return 'value' in r ? r.value : raw;
}

// AB#ST-014, criterion 2: the saved settings and the audit log of changes.
export function ensureSettingsSchema(db: DatabaseSync): void {
  db.exec(`CREATE TABLE IF NOT EXISTS PAM_SETTING (
    setting_key TEXT PRIMARY KEY,
    setting_value TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by TEXT NOT NULL
  )`);
  db.exec(`CREATE TABLE IF NOT EXISTS PAM_SETTING_AUDIT (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    setting_key TEXT NOT NULL,
    old_value TEXT NOT NULL,
    new_value TEXT NOT NULL,
    changed_by TEXT NOT NULL,
    changed_at TEXT NOT NULL
  )`);
}

// AB#ST-014, criteria 1-2: checks every submitted value, then stores all of them and writes an audit row for each value that
// changed. Returns the messages by setting key (empty when saved). Nothing is stored when any value is refused.
// AB#ST-027, criterion 2 (PERM-24): the audit rows are inserted in the same transaction as the saved values, with the actor
// (the signed-in administrator's email, passed by the route). They are committed before this function returns, so a change
// that is saved is always audited, and a failed write rolls back both the value and its audit row.
export function saveSettings(
  dbPath: string,
  submitted: Record<string, string>,
  actor: string,
  now: Date = new Date(),
  env: Env = process.env
): Record<string, string> {
  const errors: Record<string, string> = {};
  const values: Record<string, string> = {};
  const before = new Map(SETTINGS.map((def) => [def.key, effectiveValue(def, env)] as const));
  for (const def of SETTINGS) {
    // AB#ST-035, criterion 1: a switch missing from the submission (a form that predates it) keeps its value in effect now.
    if ((def.kind === 'switch' || DUE_TIME_SETTING_KEYS.includes(def.key)) && !(def.key in submitted)) {
      values[def.key] = before.get(def.key) ?? 'false';
      continue;
    }
    const result = validate(def, submitted[def.key] ?? '');
    if ('error' in result) errors[def.key] = result.error;
    else values[def.key] = result.value;
  }
  if (Object.keys(errors).length > 0) return errors;
  const at = now.toISOString();
  const db = new DatabaseSync(dbPath);
  try {
    ensureSettingsSchema(db);
    db.exec('BEGIN');
    try {
      const upsert = db.prepare(
        `INSERT INTO PAM_SETTING (setting_key, setting_value, updated_at, updated_by) VALUES (?, ?, ?, ?)
         ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value, updated_at = excluded.updated_at, updated_by = excluded.updated_by`
      );
      const audit = db.prepare(
        'INSERT INTO PAM_SETTING_AUDIT (setting_key, old_value, new_value, changed_by, changed_at) VALUES (?, ?, ?, ?, ?)'
      );
      for (const def of SETTINGS) {
        const value = values[def.key] ?? '';
        upsert.run(def.key, value, at, actor);
        const old = before.get(def.key) ?? '';
        if (old !== value) audit.run(def.key, old, value, actor, at);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  } finally {
    db.close();
  }
  // The saved values take effect in this process at once (the readers read the configuration names).
  for (const def of SETTINGS) env[def.envName] = values[def.key] ?? '';
  return {};
}

// AB#ST-014, criterion 2: applies the saved settings to this process. Called at start-up, before the readers are used.
export function applySavedSettings(dbPath: string, env: Env = process.env): void {
  const db = new DatabaseSync(dbPath);
  try {
    ensureSettingsSchema(db);
    const rows = db
      .prepare('SELECT setting_key AS key, setting_value AS value FROM PAM_SETTING')
      .all() as unknown as { key: string; value: string }[];
    for (const row of rows) {
      // AB#PAM-14, U-14.5 G-ADM-01 (AC2): a value saved under a renamed key is applied to the new key.
      const storedKey = String(row.key);
      const key = LEGACY_SETTING_KEYS[storedKey] ?? storedKey;
      const def = SETTINGS.find((s) => s.key === key);
      if (def) env[def.envName] = String(row.value);
    }
  } finally {
    db.close();
  }
}

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export interface SettingsView {
  values?: Record<string, string>; // the submitted values to show again after a refused save
  errors?: Record<string, string>; // messages by setting key
  notice?: string; // 'saved' after a successful save
}

// AB#ST-014, criteria 1-2 (FR-ADM-02): the Settings screen. Every value is escaped; each field has a visible label and its
// message is tied to it. The first field in error gets the focus.
export function settingsPage(view: SettingsView = {}, env: Env = process.env): string {
  const errors = view.errors ?? {};
  const firstError = SETTINGS.find((def) => errors[def.key] !== undefined)?.key;
  const rows = SETTINGS.map((def, i) => {
    const id = `setting-${i}`;
    const errId = `${id}-error`;
    const shown = view.values?.[def.key] ?? effectiveValue(def, env);
    const message = errors[def.key];
    const attrs =
      message !== undefined
        ? ` aria-invalid="true" aria-describedby="${errId}"${def.key === firstError ? ' autofocus' : ''}`
        : '';
    const errorText = message !== undefined ? `<span class="field-error" id="${errId}" role="alert">${esc(message)}</span>` : '';
    const name = esc(def.key);
    let control: string;
    if (def.kind === 'switch') {
      control =
        `<select id="${id}" name="${name}"${attrs}>` +
        `<option value="true"${shown === 'true' ? ' selected' : ''}>On</option>` +
        `<option value="false"${shown === 'false' ? ' selected' : ''}>Off</option></select>`;
    } else if (def.kind === 'threshold') {
      control = `<input id="${id}" name="${name}" type="number" inputmode="numeric" min="1" max="9999999" step="1" value="${esc(shown)}"${attrs}>`;
    } else {
      control = `<input id="${id}" name="${name}" type="text" maxlength="2000" value="${esc(shown)}"${attrs}>`;
    }
    return `<tr><th scope="row"><label for="${id}">${esc(def.label)}</label></th><td>${name}</td><td>${control}${errorText}</td></tr>`;
  }).join('');
  // AB#PAM-14, U-14.5 G-ADM-01 (AC1): the job switches are listed with their default; the Data load monitor holds the choice.
  const jobRows = JOB_ENABLED_SETTINGS.map(
    (job) =>
      `<tr><th scope="row">${esc(job.name)} job (on or off)</th><td>${esc(job.key)}</td><td>Default: on. <a href="${esc(DATA_LOAD_MONITOR_PATH)}">Turn the job on or off on the Data load monitor</a></td></tr>`
  ).join('');
  const alert = Object.keys(errors).length > 0 ? '<p role="alert">Correct the highlighted settings and save again.</p>' : '';
  const notice = view.notice === 'saved' ? '<p role="status">Settings saved.</p>' : '';
  const body = `<main><h1>Settings</h1>${alert}${notice}
<p>Each change is saved and recorded in the audit log.</p>
<form method="post" action="/admin/settings" aria-label="Settings"><table><caption>Settings</caption><thead><tr><th scope="col">Setting</th><th scope="col">Key</th><th scope="col">Value</th></tr></thead><tbody>${rows}${jobRows}</tbody></table><button type="submit">Save settings</button></form></main>`;
  return htmlPage('Settings', body, '/admin/settings');
}
