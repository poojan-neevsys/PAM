import test from 'node:test';
import assert from 'node:assert/strict';
import { createUpstreamGrantSource } from '../dist/upstreamGrantSource.js';
import { smtpMailer } from '../dist/mailer.js';

test('Upstream OAuth credentials are read from the environment and the access token is reused', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url) === 'https://auth.example.test/token') {
      return new Response(JSON.stringify({ access_token: 'test-access-token', expires_in: 3600 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ fain: 'F-1', projectStartDate: '2020-01-01' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };

  try {
    const source = createUpstreamGrantSource({
      PAM_UPSTREAM_INGEST_URL: 'https://api.example.test/grants',
      PAM_UPSTREAM_TOKEN_URL: 'https://auth.example.test/token',
      PAM_UPSTREAM_CLIENT_ID: 'test-client',
      PAM_UPSTREAM_CLIENT_SECRET: 'test-secret-from-env',
    });
    assert.ok(source);
    await source.findGrantByDocumentNumber('DOC-1');
    await source.findGrantByDocumentNumber('DOC-2');

    assert.equal(calls.length, 3);
    assert.equal(calls[0].init.headers.Authorization, `Basic ${Buffer.from('test-client:test-secret-from-env').toString('base64')}`);
    assert.equal(calls[1].init.headers.Authorization, 'Bearer test-access-token');
    assert.equal(calls[2].init.headers.Authorization, 'Bearer test-access-token');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('SMTP mailer rejects a partial environment credential configuration before connecting', async () => {
  const names = ['PAM_SMTP_HOST', 'PAM_EMAIL_BCC', 'PAM_SMTP_USER', 'PAM_SMTP_PASSWORD'];
  const previous = Object.fromEntries(names.map((name) => [name, process.env[name]]));
  try {
    process.env.PAM_SMTP_HOST = 'smtp.example.test';
    process.env.PAM_EMAIL_BCC = 'shared@example.test';
    process.env.PAM_SMTP_USER = 'mailbox-user';
    delete process.env.PAM_SMTP_PASSWORD;

    await assert.rejects(
      smtpMailer({
        from: { name: 'PAM', email: 'pam@example.test' },
        to: ['recipient@example.test'],
        cc: [],
        bcc: [],
        subject: 'Test',
        text: 'Test message',
      }),
      /mail relay credentials not configured/
    );
  } finally {
    for (const name of names) {
      if (previous[name] === undefined) delete process.env[name];
      else process.env[name] = previous[name];
    }
  }
});
