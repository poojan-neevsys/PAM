import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import net from 'node:net';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const oldTsHandler = require.extensions['.ts'];
require.extensions['.ts'] = (mod, filename) => {
  const source = readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  mod._compile(output, filename);
};

const seed = require('../src/seed.ts');
const { smtpMailer } = require('../src/mailer.ts');

if (oldTsHandler) require.extensions['.ts'] = oldTsHandler;
else delete require.extensions['.ts'];

test('seedEmailTemplates inserts only missing alert templates and preserves existing rows', async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), 'fix03-templates-'));
  const dbPath = path.join(dir, 'test.db');
  // Used after the first database handle is closed, so declared here.
  let names = [];
  try {
    seed.seedEmailTemplates(dbPath);
    seed.seedEmailTemplates(dbPath);

    const { DatabaseSync } = await import('node:sqlite');
    const db = new DatabaseSync(dbPath);
    try {
      const rows = db.prepare('SELECT name, alert_type, subject, body, active FROM gmpa_email_template ORDER BY name').all();
      names = rows.map((row) => row.name);
      assert.deepEqual(names, seed.ALERT_EMAIL_TEMPLATES.map((template) => template.name).sort());
      assert.equal(rows.length, 5);

      db.prepare('UPDATE gmpa_email_template SET subject = ?, active = 0 WHERE name = ?').run('Admin subject', names[0]);
    } finally {
      db.close();
    }

    seed.seedEmailTemplates(dbPath);
    const dbAfter = new DatabaseSync(dbPath);
    try {
      const rows = dbAfter.prepare('SELECT name, subject, active FROM gmpa_email_template ORDER BY name').all();
      assert.equal(rows.length, 5);
      assert.deepEqual(
        rows.map((row) => ({ name: row.name, subject: row.subject, active: row.active })),
        rows.map((row) => ({
          name: row.name,
          subject: row.name === names[0] ? 'Admin subject' : seed.ALERT_EMAIL_TEMPLATES.find((template) => template.name === row.name).subject,
          active: row.name === names[0] ? 0 : 1,
        }))
      );
    } finally {
      dbAfter.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('smtpMailer uses the no-reply address only for system senders', async (t) => {
  const envKeys = [
    'PAM_SMTP_HOST', 'PAM_SMTP_PORT', 'PAM_EMAIL_BCC', 'PAM_EMAIL_ADMINS',
    'PAM_DEPLOYMENT_ENVIRONMENT', 'PAM_TEST_MODE', 'PAM_EMAIL_TEST_MODE', 'PAM_MPA_TEST_MODE',
  ];
  const priorEnv = new Map(envKeys.map((key) => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of priorEnv) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  Object.assign(process.env, {
    PAM_SMTP_HOST: 'mock-relay',
    PAM_SMTP_PORT: '25',
    PAM_EMAIL_BCC: 'shared@example.org',
    PAM_EMAIL_ADMINS: 'admin@example.org',
    PAM_DEPLOYMENT_ENVIRONMENT: 'production',
    PAM_TEST_MODE: 'false',
    PAM_EMAIL_TEST_MODE: 'false',
    PAM_MPA_TEST_MODE: 'false',
  });

  const originalConnect = net.connect;
  const conversations = [];
  net.connect = () => {
    const socket = new EventEmitter();
    socket.setTimeout = () => socket;
    socket.destroy = (error) => {
      if (error) socket.emit('error', error);
      socket.emit('close');
    };
    socket.end = () => socket.emit('close');
    const writes = [];
    conversations.push(writes);
    queueMicrotask(() => socket.emit('data', Buffer.from('220 mock relay ready\r\n')));
    socket.write = (chunk) => {
      const command = String(chunk).replace(/\r\n$/, '');
      writes.push(command);
      const response = command === 'DATA' ? '354 continue' : command === 'QUIT' ? '221 bye' : '250 accepted';
      queueMicrotask(() => socket.emit('data', Buffer.from(`${response}\r\n`)));
      return true;
    };
    return socket;
  };
  t.after(() => { net.connect = originalConnect; });

  const base = {
    from: { name: 'No Reply', email: 'no-reply@example.org' },
    to: ['recipient@example.org'], cc: [], bcc: [], subject: 'Notice', text: 'Message',
  };
  try {
    await smtpMailer({ ...base, systemSender: true });
    await smtpMailer(base);
  } finally {
    net.connect = originalConnect;
  }

  assert.ok(conversations[0].includes('MAIL FROM:<no-reply@example.org>'));
  assert.ok(conversations[0].some((line) => line.startsWith('From: No Reply <no-reply@example.org>')));
  assert.ok(conversations[1].includes('MAIL FROM:<shared@example.org>'));
  assert.ok(conversations[1].some((line) => line.startsWith('From: No Reply <shared@example.org>')));
});
