const assert = require('node:assert/strict');
const fs = require('node:fs');
const Module = require('node:module');
const path = require('node:path');
const test = require('node:test');
const ts = require('typescript');

const sourcePath = path.resolve(__dirname, '../src/mpaRouting.ts');
const source = fs.readFileSync(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
  },
}).outputText;

const loaded = new Module(sourcePath, module);
loaded.filename = sourcePath;
loaded.paths = Module._nodeModulePaths(path.dirname(sourcePath));
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === './contactStore' && parent && parent.filename === sourcePath) {
    return {
      isActiveAssignment: () => true,
      isPrimaryAssignment: () => true,
      parseRoles: () => [],
    };
  }
  if (request === './featureFlags' && parent && parent.filename === sourcePath) {
    return originalLoad.call(this, path.resolve(__dirname, '../dist/featureFlags.js'), parent, isMain);
  }
  return originalLoad.call(this, request, parent, isMain);
};
try {
  loaded._compile(compiled, sourcePath);
} finally {
  Module._load = originalLoad;
}

const { buildDeadLetterEmail } = loaded.exports;

test('dead-letter email contains the N-03 notice and original email', () => {
  const email = buildDeadLetterEmail(
    'PR-123',
    {
      deadLetterMailbox: 'dead@example.org',
      supportMailbox: 'support@example.org',
      noReplyAddress: 'no-reply@example.org',
      decisionAddress: 'decisions@example.org',
      baseUrl: 'https://pam.example.org',
      testMode: false,
      testRecipients: [],
    },
    'dead@example.org',
    {
      from: 'sender@example.org',
      sent: '2026-01-02T03:04:05Z',
      to: 'pam@example.org',
      cc: 'copy@example.org',
      subject: 'Payment request',
      text: 'Original message body',
      attachments: [{ filename: 'receipt.txt', contentType: 'text/plain', content: Buffer.from('receipt') }],
    }
  );

  assert.equal(email.subject, '[Action Required] Unable to Process Payment Request PR-123');
  assert.deepEqual(email.to, ['dead@example.org']);
  for (const text of [
    'Hello,',
    'unable to identify an associated GMO, GMS, or Payment Review Inbox for routing.',
    'Please update the routing information for Payment Request PR-123.',
    'expire in three (3) business days from the original received date',
    'If you have any questions, please contact support@example.org.',
    'Thank you,',
    'From: sender@example.org',
    'Subject: Payment request',
    'Original message body',
  ]) {
    assert.ok(email.text.includes(text), `expected email body to include: ${text}`);
  }
  assert.equal(email.attachments.length, 1);
  assert.equal(email.attachments[0].filename, 'receipt.txt');
});
