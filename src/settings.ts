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

type Env = Record<string, string | undefined>;

export type SettingKind = 'switch' | 'mailbox' | 'addresses' | 'threshold';

export interface SettingDef {
  key: string; // the pam.* name shown on the screen
  label: string; // the visible label of the setting
  envName: string; // the configuration variable the setting is read from
  kind: SettingKind;
  required: boolean; // a mailbox that must have an address
  current: (env: Env) => string; // the value the configuration reader gives now (before any saved change)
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
    key: 'pam.feature.usageCapture',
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
    key: 'pam.email.testAdmins',
    label: 'Test mode recipients (system administrators)',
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
    key: 'pam.mode.test',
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
];

const EMAIL_PATTERN = /^[^\s@<>"'`,;]+@[^\s@<>"'`,;]+\.[^\s@<>"'`,;]+$/;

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
  return /^\d{1,7}$/.test(v) && Number(v) > 0
    ? { value: String(Number(v)) }
    : { error: 'Enter a whole number greater than 0, up to 7 digits.' };
}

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
    if (def.kind === 'switch' && !(def.key in submitted)) {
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
      const def = SETTINGS.find((s) => s.key === String(row.key));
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
  const alert = Object.keys(errors).length > 0 ? '<p role="alert">Correct the highlighted settings and save again.</p>' : '';
  const notice = view.notice === 'saved' ? '<p role="status">Settings saved.</p>' : '';
  const body = `<main><h1>Settings</h1>${alert}${notice}
<p>Each change is saved and recorded in the audit log.</p>
<form method="post" action="/admin/settings" aria-label="Settings"><table><caption>Settings</caption><thead><tr><th scope="col">Setting</th><th scope="col">Key</th><th scope="col">Value</th></tr></thead><tbody>${rows}</tbody></table><button type="submit">Save settings</button></form></main>`;
  return htmlPage('Settings', body, '/admin/settings');
}
