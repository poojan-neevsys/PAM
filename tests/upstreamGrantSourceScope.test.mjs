import test from 'node:test';
import assert from 'node:assert/strict';
import { createUpstreamGrantSource } from '../src/upstreamGrantSource.ts';

// Test-only Upstream settings. They are passed to createUpstreamGrantSource inside each test, not set as a global default.
const TEST_UPSTREAM_ENV = {
  PAM_UPSTREAM_INGEST_URL: 'https://upstream.example/grants',
  PAM_UPSTREAM_TOKEN_URL: 'https://upstream.example/token',
  PAM_UPSTREAM_CLIENT_ID: 'test-client',
  PAM_UPSTREAM_CLIENT_SECRET: 'test-secret',
};

// The token request (client credentials grant) gets a token answer; every other request gets the grant response.
async function withFetchResponse(response, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    if (String(url) === TEST_UPSTREAM_ENV.PAM_UPSTREAM_TOKEN_URL) {
      return new Response(JSON.stringify({ access_token: 'test-token', expires_in: 3600 }));
    }
    return response;
  };
  try {
    await callback();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test('upstream grants starting before the PAM data cutoff are not returned', async () => {
  const source = createUpstreamGrantSource(TEST_UPSTREAM_ENV);
  assert.ok(source);

  await withFetchResponse(
    new Response(JSON.stringify({ projectStartDate: '2019-09-30', fain: 'A1', assignments: [] })),
    async () => {
      assert.equal(await source.findGrantByDocumentNumber('A1'), null);
    }
  );
});

test('upstream grants starting on the PAM data cutoff are returned', async () => {
  const source = createUpstreamGrantSource(TEST_UPSTREAM_ENV);
  assert.ok(source);

  await withFetchResponse(
    new Response(JSON.stringify({ projectStartDate: '2019-10-01', fain: 'A2', assignments: [] })),
    async () => {
      const grant = await source.findGrantByDocumentNumber('A2');
      assert.ok(grant);
      assert.equal(grant.fain, 'A2');
    }
  );
});
