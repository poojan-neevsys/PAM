// Used by prepare-pam-data.ps1: node prepare-pam-data.cjs <original.db> <clean.db> <appian.db>
// Writes a clean copy of the PAM database. The original is opened read-only. In the copy, links, email addresses, phone
// numbers and signatures are removed from the stored email bodies. The contacts get their stored type from the Appian copy
// (opened read-only), and the alerts are recalculated with the app's own refresh. No email is sent.
const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');

const BODIES = [
  ['pam_email_sent', 'body'], ['pam_email_sent', 'body_html'],
  ['PAM_EMAIL_RECEIVED', 'BODY_TEXT'], ['PAM_EMAIL_RECEIVED', 'BODY_HTML'],
];
const BRACKET_LINK = /<(?:mailto|https?|ftp|tel|file|cid):[^>\n]*>/gi;
const URL_TEXT = /(?:\b(?:https?|ftp|mailto|tel|file|cid):|\bwww\.)[^\s<>"')\]]*/gi;
const EMAIL = /[^\s<>"'()[\];:,|]+@[^\s<>"'()[\];:,|]+/g;
const PHONE = /(?<![\w.$,-])(?:\+\d{1,3}[-. ]*)?(?:\(\d{3}\)|\d{3})[-. ]*\d{3}[-. ]\d{4}(?![\w,]|\.\d)(?:\s*(?:x|ext\.?)\s*\d+)?|\+\d{10,14}\b/gi;
const HTML = /<\/?(?:html|head|body|div|p|br|span|strong|b|a|table|td)\b[^>]*>/i;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: "'", lsquo: "'", ldquo: '"', rdquo: '"', bull: '*' };

const decodeOnce = (s) => s
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
// Some messages hold HTML that was escaped more than once.
const decode = (s) => { for (let i = 0; i < 3; i++) s = decodeOnce(s); return s; };
const toText = (html) => decodeOnce(html
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<(style|script|head|title)\b[\s\S]*?<\/\1>/gi, '')
  .replace(/\s*\r?\n\s*/g, ' ')
  .replace(/<br\b[^>]*>|<\/(?:p|div|tr|li|h\d|table)>/gi, '\n')
  .replace(/<\/?[a-z!][^>]*>/gi, ''));

// Lines that are never part of a signature: quoted message headers, message fields and rulers.
const KEEP = /^(?:from|to|cc|bcc|sent|date|subject|importance|decision|document|hhs-reg)\b[^:]{0,20}:|^[_*=-]{3,}|^\*|\$\d|forwarded message|original message/i;
const CLOSING = /^(?:many thanks|thanks|thank you|(?:best|kind|warm|warmest)?\s*regards|best|sincerely|respectfully|cheers|v\/r)(?: (?:again|so much|very much|in advance))?\s*[,.!]*$/i;
const CLOSING_INLINE = /\s*\b(?:thank you|thanks|regards|sincerely),\s*\S[^.?!]{0,400}$/i;
const CONTACT_LINE = /^(?:phone|ph|mobile|cell|office|tel|fax|email|e-mail|m|o|c|p|t)\s*:/i;
const isSentence = (l) => l.split(/\s+/).length >= 7 && /[.?!]$/.test(l);
const isGreeting = (l) => /^(?:hi|hello|good|dear)\b/i.test(l);
const isShort = (l) => l.length <= 90 && !KEEP.test(l) && !isSentence(l) && !isGreeting(l) && !CLOSING.test(l);
const scrub = (l) => l.replace(BRACKET_LINK, '').replace(URL_TEXT, '').replace(EMAIL, '').replace(PHONE, '').replace(/@/g, '').replace(/<[\s<>;,]*>|<\s*$/g, '').replace(/\(\s*\)|\[\s*\]/g, '');

function cleanText(text, names) {
  const lines = text.split(/\r?\n/).map((l) => l.replace(/[\u00a0\u200b\ufeff\t ]+/g, ' ').trim())
    .filter((l) => !/^\[(?:cid:|image|logo)[^\]]*\]$|^get outlook for/i.test(l));
  const drop = new Set();
  // Drops the short lines after line i, up to the next real text.
  const dropAfter = (i) => {
    let taken = 0;
    for (let j = i + 1; j < lines.length && taken < 14; j++) {
      if (lines[j] === '') continue;
      if (!isShort(lines[j])) break;
      drop.add(j); taken++;
    }
  };
  lines.forEach((line, i) => {
    const bare = line.replace(EMAIL, '').replace(/[|,+\d\s-]+$/, '').trim().toLowerCase();
    if (CLOSING.test(line)) { drop.add(i); dropAfter(i); }
    else if (names.has(bare)) { drop.add(i); dropAfter(i); }
    else if (!KEEP.test(line) && (CONTACT_LINE.test(line) || line.replace(PHONE, '') !== line) && !isSentence(line)) {
      drop.add(i);
      for (let j = i - 1, taken = 0; j >= 0 && taken < 5; j--) {
        if (lines[j] === '') continue;
        if (!isShort(lines[j]) || /\d{3}/.test(lines[j].replace(PHONE, ''))) break;
        drop.add(j); taken++;
      }
      dropAfter(i);
    }
  });
  return lines.filter((_, i) => !drop.has(i))
    .map((l) => (KEEP.test(l) ? scrub(l) : scrub(l).replace(CLOSING_INLINE, '')).replace(/ {2,}/g, ' ').trim())
    .join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function cleanBody(value, names) {
  const raw = String(value ?? '');
  if (raw.trim() === '') return raw;
  let text = HTML.test(raw) ? toText(raw) : raw;
  if (HTML.test(decode(text))) text = toText(decode(text).replace(/\n/g, '<br>'));
  if (!HTML.test(raw)) return cleanText(decode(text), names);
  return cleanText(decode(text), names).split(/\n+/).filter((l) => l !== '').map((l) => `<p>${escapeHtml(l)}</p>`).join('\n');
}

// The contact type, source, phone, job title and active flag of each contact, and the contacts that are on no grant. They come from
// UPV2_CRMDB_GRANTCONTACT, the list the Appian By Contact screen counts, then from UPV2_CONTACT. A contact with no usable type gets
// it from its roles: GMS, GMO, PO and PAO are Grantor, everything else is Recipient.
function addContacts(db, appian) {
  const type = (column) => `CASE WHEN ${column} IN ('Grantor', 'Recipient') THEN ${column} END`;
  db.prepare('ATTACH ? AS a').run(`${pathToFileURL(appian).href}?mode=ro`);
  db.exec(`BEGIN;
    CREATE TEMP TABLE grantor AS SELECT DISTINCT name, email FROM grant_assignment WHERE role IN ('GMS', 'GMO', 'PO', 'PAO');
    CREATE INDEX temp.grantor_key ON grantor (name, email);
    CREATE TEMP TABLE known AS SELECT CONTACT_PK, coalesce(FULL_NAME, '') AS name, coalesce(EMAIL_ADDRESS, '') AS email, CONTACT_TYPE, SOURCE, PHONE_NUMBER, TITLE, IS_ACTIVE
      FROM a.UPV2_CONTACT;
    CREATE INDEX temp.known_key ON known (name, email);
    CREATE TEMP TABLE crm AS SELECT CONTACT_PK, CONTACT_TYPE, SOURCE, PHONE_NUMBER, TITLE, IS_ACTIVE FROM a.UPV2_CRMDB_GRANTCONTACT;
    CREATE INDEX temp.crm_key ON crm (CONTACT_PK);
    CREATE TEMP TABLE found AS
      SELECT k.id, coalesce(${type('c.CONTACT_TYPE')}, ${type('u.CONTACT_TYPE')},
               CASE WHEN EXISTS (SELECT 1 FROM grantor g WHERE g.name = k.name AND g.email = k.email) THEN 'Grantor' ELSE 'Recipient' END) AS type,
             coalesce(c.SOURCE, u.SOURCE, '') AS source, coalesce(c.PHONE_NUMBER, u.PHONE_NUMBER, '') AS phone,
             coalesce(c.TITLE, u.TITLE, '') AS title, coalesce(c.IS_ACTIVE, u.IS_ACTIVE, 1) AS active
        FROM contact k JOIN known u ON u.name = k.name AND u.email = k.email
        LEFT JOIN crm c ON c.CONTACT_PK = u.CONTACT_PK;
    CREATE UNIQUE INDEX temp.found_key ON found (id);
    UPDATE contact SET contact_type = f.type, source = f.source, phone = f.phone, job_title = f.title, is_active = f.active
      FROM found f WHERE f.id = contact.id;
    CREATE TEMP TABLE org AS
      SELECT u.uei, coalesce(d.RECIPIENT_NAME, r.LEGAL_BUSINESS_NAME) AS name
        FROM (SELECT UEI AS uei FROM a.UPV2_RECIPIENT_DETAIL UNION SELECT UEI FROM a.UPV2_RECIPIENT_REGISTRATION) u
        LEFT JOIN a.UPV2_RECIPIENT_DETAIL d ON d.UEI = u.uei LEFT JOIN a.UPV2_RECIPIENT_REGISTRATION r ON r.UEI = u.uei;
    CREATE INDEX temp.org_key ON org (uei);
    -- First and last name as the app splits them; left empty, the app would fill them one by one at every start.
    INSERT INTO contact (name, first_name, last_name, email, organization, contact_type, source, phone, job_title, is_active)
      SELECT coalesce(c.FULL_NAME, ''), substr(trim(coalesce(c.FULL_NAME, '')), 1, instr(trim(coalesce(c.FULL_NAME, '')) || ' ', ' ') - 1),
             trim(substr(trim(coalesce(c.FULL_NAME, '')), instr(trim(coalesce(c.FULL_NAME, '')) || ' ', ' ') + 1)), coalesce(c.EMAIL_ADDRESS, ''), coalesce(o.name, ''), c.CONTACT_TYPE, coalesce(c.SOURCE, ''),
             coalesce(c.PHONE_NUMBER, ''), coalesce(c.TITLE, ''), coalesce(c.IS_ACTIVE, 1)
        FROM a.UPV2_CRMDB_GRANTCONTACT c
        LEFT JOIN org o ON o.uei = trim(substr(c.ORGANIZATION_UEI_DELIMITED, 1, instr(c.ORGANIZATION_UEI_DELIMITED || ';', ';') - 1))
       WHERE c.CONTACT_TYPE IN ('Grantor', 'Recipient') AND trim(coalesce(c.FULL_NAME, '') || coalesce(c.EMAIL_ADDRESS, '')) <> ''
         AND c.CONTACT_PK NOT IN (SELECT CONTACT_PK FROM known WHERE CONTACT_PK IS NOT NULL)
       ORDER BY c.CONTACT_PK;
    DROP TABLE grantor; DROP TABLE known; DROP TABLE crm; DROP TABLE found; DROP TABLE org;
    COMMIT;`);
  db.exec('DETACH a');
}

// The contacts and the alerts of the clean copy, with the code of the app (dist).
function addAppData(file, appian) {
  const { ContactStore } = require('./dist/contactStore.js');
  const { refreshNightlyAlerts } = require('./dist/nightlyAlertRefresh.js');
  new ContactStore(file).db.close(); // adds the columns and indexes of this version of the app
  const db = new DatabaseSync(file);
  addContacts(db, appian);
  const byType = db.prepare("SELECT contact_type AS t, COUNT(*) AS n FROM contact GROUP BY 1 ORDER BY 1").all();
  db.close();
  const started = Date.now();
  const alerts = refreshNightlyAlerts(file);
  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  const check = new DatabaseSync(file);
  const ok = check.prepare('PRAGMA integrity_check').get().integrity_check === 'ok';
  const unsent = check.prepare('SELECT COUNT(*) AS n FROM pam_email_outbox').get().n;
  check.close();
  if (!ok || unsent !== 0) throw new Error(`The clean copy did not pass its checks: ${ok ? 'the alert refresh queued email' : 'integrity check failed'}`);
  console.log(`Contacts: ${byType.map((r) => `${r.t || 'no type'} ${r.n}`).join(', ')}.`);
  console.log(`Alerts recalculated in ${seconds} s: ${alerts.active} active, ${alerts.raised} raised, ${alerts.cleared} cleared; no email queued.`);
}

function clean(source, target, appian) {
  const partial = `${target}.partial`;
  for (const f of [partial, `${partial}-journal`]) fs.rmSync(f, { force: true });
  const original = new DatabaseSync(source, { readOnly: true });
  original.prepare('VACUUM INTO ?').run(partial);
  original.close();

  const db = new DatabaseSync(partial);
  const tables = db.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((t) => t.name);
  const counts = () => JSON.stringify(tables.map((t) => db.prepare(`SELECT COUNT(*) AS n FROM "${t}"`).get().n));
  const before = counts();
  const names = new Set();
  const addName = (n) => { if (/^[a-z][a-z.'-]*(?: [a-z.'-]+){1,3}$/i.test(n)) names.add(n.toLowerCase()); };
  for (const q of ['SELECT DISTINCT name AS n FROM grant_assignment', 'SELECT DISTINCT name AS n FROM contact', 'SELECT DISTINCT sender_name AS n FROM pam_email_sent',
    "SELECT first_name || ' ' || last_name AS n FROM PAM_APP_USER"]) for (const r of db.prepare(q).all()) addName(String(r.n ?? '').trim());
  const columns = BODIES.map(([table, column]) => ({ table, column, rows: db.prepare(`SELECT rowid AS id, "${column}" AS body FROM "${table}"`).all() }));
  // People named in quoted message headers: "From: Last, First (ORG) <...>".
  for (const { rows } of columns) for (const r of rows)
    for (const m of toText(String(r.body ?? '').replace(/\n/g, '<br>')).matchAll(/(?:^|[;:])\s*([A-Z][\w'-]+(?: [A-Z][\w'-]+)?), (?:Mrs?\.? |Ms\.? )?([A-Z][\w'-]+)(?= ?[(<\n;]|$)/gm)) addName(`${m[2]} ${m[1]}`);

  // The email tables refuse updates (triggers), so those triggers are taken off for the clean-up and put back.
  const triggers = db.prepare("SELECT name, sql FROM sqlite_master WHERE type = 'trigger' AND tbl_name IN ('pam_email_sent', 'PAM_EMAIL_RECEIVED')").all();
  db.exec('BEGIN');
  for (const t of triggers) db.exec(`DROP TRIGGER "${t.name}"`);
  for (const { table, column, rows } of columns) {
    const save = db.prepare(`UPDATE "${table}" SET "${column}" = ? WHERE rowid = ?`);
    for (const r of rows) save.run(cleanBody(r.body, names), r.id);
  }
  for (const table of ['pam_email_outbox', 'sessions']) if (tables.includes(table)) db.exec(`DELETE FROM "${table}"`); // unsent email and open sign-ins
  for (const t of triggers) db.exec(t.sql);
  db.exec('COMMIT');
  db.exec('VACUUM'); // removes the old text from the free pages of the file

  const problems = [];
  for (const { table, column } of columns) for (const r of db.prepare(`SELECT rowid AS id, "${column}" AS body FROM "${table}"`).all()) {
    const text = decode(String(r.body ?? '').replace(/<\/?p>/g, ''));
    if (/@|https?:|www\.|mailto:|href|%20|<\/?(?:p|a|br|div)\b/i.test(text) || text.replace(PHONE, '') !== text) problems.push(`${table}.${column} row ${r.id}`);
  }
  const mask = (s) => JSON.parse(s).filter((_, i) => !['pam_email_outbox', 'sessions'].includes(tables[i])).join();
  if (mask(counts()) !== mask(before)) problems.push('row counts changed');
  if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') problems.push('integrity check failed');
  if (db.prepare("SELECT COUNT(*) AS n FROM sqlite_master WHERE type = 'trigger' AND tbl_name IN ('pam_email_sent', 'PAM_EMAIL_RECEIVED')").get().n !== triggers.length) problems.push('triggers missing');
  db.close();
  if (problems.length > 0) {
    fs.rmSync(partial, { force: true });
    throw new Error(`The clean copy did not pass its checks: ${problems.slice(0, 10).join('; ')}`);
  }
  try {
    addAppData(partial, appian);
  } catch (e) {
    fs.rmSync(partial, { force: true });
    throw e;
  }
  fs.renameSync(partial, target);
  console.log(`Clean copy ready: ${columns.map((c) => `${c.table}.${c.column} ${c.rows.length}`).join(', ')} bodies cleaned; other row counts unchanged; integrity ok.`);
}

module.exports = { cleanBody };
if (require.main === module) {
  const [source, target, appian] = process.argv.slice(2);
  if (!appian || !fs.existsSync(appian)) throw new Error('Give the Appian copy (appian.db) as the third path.');
  if (!source || !target || fs.realpathSync(source) === (fs.existsSync(target) ? fs.realpathSync(target) : '')) throw new Error('Give the original database and a different path for the clean copy.');
  clean(source, target, appian);
}
