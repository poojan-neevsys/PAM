const assert = require('node:assert/strict');
const { EventEmitter } = require('node:events');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

let activeSocket;
const mockNet = {
  connect() {
    activeSocket = new FakeSocket();
    setImmediate(() => activeSocket.emit('data', Buffer.from('220 ready\r\n')));
    return activeSocket;
  },
};
mockNet.default = mockNet;

class FakeSocket extends EventEmitter {
  writes = [];

  setTimeout() {}

  write(command) {
    this.writes.push(command);
    let response;
    if (command === 'DATA\r\n') response = '354 send data\r\n';
    else if (command === 'QUIT\r\n') response = '221 goodbye\r\n';
    else if (command.endsWith('\r\n.\r\n')) response = '250 accepted\r\n';
    else response = '250 ok\r\n';
    setImmediate(() => this.emit('data', Buffer.from(response)));
  }

  end() {
    setImmediate(() => this.emit('close'));
  }

  destroy(error) {
    if (error) this.emit('error', error);
  }
}

const sourcePath = path.join(__dirname, 'mailer.ts');
const source = fs.readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
    esModuleInterop: true,
  },
}).outputText;
const mailerModule = new Module(sourcePath, module);
mailerModule.filename = sourcePath;
mailerModule.paths = Module._nodeModulePaths(path.dirname(sourcePath));
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'node:net') return mockNet;
  if (request === './featureFlags') return originalLoad.call(this, path.join(__dirname, '../dist/featureFlags.js'), parent, isMain);
  return originalLoad.call(this, request, parent, isMain);
};
try {
  mailerModule._compile(compiled, sourcePath);
} finally {
  Module._load = originalLoad;
}
const { smtpMailer } = mailerModule.exports;

const mail = {
  from: { name: 'PAM', email: 'pam@example.com' },
  to: ['user@example.com'],
  cc: [],
  bcc: [],
  subject: 'Hello',
  text: 'Message',
};

// Real recipients (and the shared-mailbox BCC) are only used in production with email test mode off (ST-008, ST-060).
function useProductionMailSettings(t) {
  const names = ['PAM_DEPLOYMENT_ENVIRONMENT', 'PAM_TEST_MODE', 'PAM_EMAIL_TEST_MODE', 'PAM_SMTP_USER', 'PAM_SMTP_PASSWORD'];
  const previous = new Map(names.map((name) => [name, process.env[name]]));
  t.after(() => {
    for (const [name, value] of previous) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });
  for (const name of names) delete process.env[name];
  process.env.PAM_DEPLOYMENT_ENVIRONMENT = 'production';
  process.env.PAM_EMAIL_TEST_MODE = 'false';
}

test('smtpMailer includes the shared mailbox as an envelope recipient without exposing it in headers', async (t) => {
  useProductionMailSettings(t);
  process.env.PAM_SMTP_HOST = 'relay.example.com';
  process.env.PAM_EMAIL_BCC = 'shared@example.com';
  activeSocket = undefined;

  await smtpMailer({ ...mail, to: [...mail.to], cc: [], bcc: [] });

  assert.ok(activeSocket.writes.includes('RCPT TO:<shared@example.com>\r\n'));
  const messageData = activeSocket.writes.find((write) => write.includes('Subject: Hello'));
  assert.ok(messageData);
  assert.equal(messageData.split('\r\n').some((line) => /^Bcc:/i.test(line)), false);
});

test('smtpMailer refuses to send when the shared mailbox is not configured', async () => {
  process.env.PAM_SMTP_HOST = 'relay.example.com';
  delete process.env.PAM_EMAIL_BCC;
  activeSocket = undefined;

  await assert.rejects(smtpMailer({ ...mail }), /shared mailbox not configured/);
  assert.equal(activeSocket, undefined);
});
