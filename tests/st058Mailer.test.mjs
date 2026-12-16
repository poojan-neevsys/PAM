import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const testDir = path.dirname(fileURLToPath(import.meta.url));
const sourcePath = path.resolve(testDir, '../src/mailer.ts');

test('smtpMailer logs before sending and retries a failed send', async () => {
  const source = readFileSync(sourcePath, 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      esModuleInterop: true,
    },
  }).outputText;
  const events = [];
  const failure = new Error('connection failed');
  const fakeNet = {
    connect() {
      events.push('connect');
      throw failure;
    },
  };
  const originalLoad = Module._load;
  const originalSetTimeout = globalThis.setTimeout;
  const originalInfo = console.info;
  const originalWarn = console.warn;
  const envNames = ['PAM_SMTP_HOST', 'PAM_EMAIL_BCC', 'PAM_SMTP_USER', 'PAM_SMTP_PASSWORD', 'PAM_DEPLOYMENT_ENVIRONMENT'];
  const originalEnv = new Map(envNames.map((name) => [name, process.env[name]]));

  process.env.PAM_SMTP_HOST = 'smtp.invalid';
  process.env.PAM_EMAIL_BCC = 'pam@example.invalid';
  delete process.env.PAM_SMTP_USER;
  delete process.env.PAM_SMTP_PASSWORD;
  process.env.PAM_DEPLOYMENT_ENVIRONMENT = 'production';
  console.info = () => events.push('log');
  console.warn = () => events.push('warn');
  globalThis.setTimeout = (callback) => {
    queueMicrotask(callback);
    return 0;
  };
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === sourcePath && request === 'node:net') return fakeNet;
    if (parent?.filename === sourcePath && request === './featureFlags') {
      return { isEmailTestModeOn: () => false, emailTestRecipientsRaw: () => '' };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    const loaded = new Module(sourcePath);
    loaded.filename = sourcePath;
    loaded.paths = Module._nodeModulePaths(path.dirname(sourcePath));
    loaded._compile(compiled, sourcePath);

    const mail = {
      from: { name: 'Caller', email: 'caller@example.invalid' },
      to: ['recipient@example.invalid'],
      cc: [],
      bcc: [],
      subject: 'Test',
      text: 'Body',
    };
    await assert.rejects(loaded.exports.smtpMailer(mail), (error) => error === failure);
    assert.deepEqual(events, [
      'log', 'connect', 'warn',
      'log', 'connect', 'warn',
      'log', 'connect', 'warn',
    ]);
  } finally {
    Module._load = originalLoad;
    globalThis.setTimeout = originalSetTimeout;
    console.info = originalInfo;
    console.warn = originalWarn;
    for (const [name, value] of originalEnv) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
});
