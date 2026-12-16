const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const test = require('node:test');
const ts = require('typescript');

function loadRoutingModule() {
  const filename = path.join(__dirname, 'mpaRouting.ts');
  const source = fs.readFileSync(filename, 'utf8');
  const javascript = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = loaded.require.bind(loaded);
  loaded.require = (request) => {
    if (request === 'node:sqlite') return { DatabaseSync: class DatabaseSync {} };
    if (request === './featureFlags') return originalRequire(path.join(__dirname, '../dist/featureFlags.js'));
    if (request === './contactStore') {
      return {
        isActiveAssignment: () => true,
        isPrimaryAssignment: () => true,
        parseRoles: () => [],
      };
    }
    return originalRequire(request);
  };
  loaded._compile(javascript, filename);
  return loaded.exports;
}

const { buildAssignmentEmail } = loadRoutingModule();

test('assignment email decision links prefill the decision address, subject, and required body fields', () => {
  const email = buildAssignmentEmail(
    {
      paymentRequestId: 'PA-12345678-20261212',
      decisionKey: '12345678-1234-1234-1234-123456789012',
      receivedDate: '2026-12-12',
      dueDate: '2026-12-17',
      grantNumber: 'G-1',
      documentNumber: 'D-1',
      recipientName: 'Recipient',
      requestedAmount: '100',
      original: { from: 'pms@example.org', sent: '', to: '', cc: '', subject: 'Request', text: '' },
      attachments: [],
    },
    'owner@example.org',
    {
      decisionAddress: 'decisions@example.org',
      noReplyAddress: 'noreply@example.org',
      baseUrl: 'https://pam.example.org',
      deadLetterMailbox: '',
      supportMailbox: '',
      testMode: false,
      testRecipients: [],
    }
  );

  const links = [...email.html.matchAll(/href="([^"]+)"/g)]
    .map((match) => match[1].replace(/&amp;/g, '&'))
    .filter((href) => href.startsWith('mailto:'));
  assert.equal(links.length, 3);

  const expected = [
    ['Approved', 'Approved'],
    ['Rejected', 'Rejected'],
    ['Cancelled', 'Cancelled'],
  ];
  for (let i = 0; i < expected.length; i += 1) {
    const [word, decision] = expected[i];
    const link = new URL(links[i]);
    assert.equal(link.pathname, 'decisions@example.org');
    assert.equal(link.searchParams.get('subject'), `${word} Payment Request PA-12345678-20261212`);
    const body = link.searchParams.get('body');
    assert.ok(body.includes('*DO NOT EDIT THIS MESSAGE*'));
    assert.ok(body.includes(`Decision: ${decision}`));
    assert.ok(body.includes('Payment Request ID: PA-12345678-20261212'));
    assert.ok(body.includes('Decision Key (DO NOT EDIT): 12345678-1234-1234-1234-123456789012'));
  }
});
