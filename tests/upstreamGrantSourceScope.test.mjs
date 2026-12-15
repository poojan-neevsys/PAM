import test from 'node:test';
import assert from 'node:assert/strict';
import { createUpstreamGrantSource } from '../src/upstreamGrantSource.ts';

async function withFetchResponse(response, callback) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => response;
  try {
    await callback();
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test('upstream grants starting before the PAM data cutoff are not returned', async () => {
  const source = createUpstreamGrantSource({ PAM_UPSTREAM_INGEST_URL: 'https://upstream.example/grants' });
  assert.ok(source);

  await withFetchResponse(
    new Response(JSON.stringify({ projectStartDate: '2019-09-30', fain: 'A1', assignments: [] })),
    async () => {
      assert.equal(await source.findGrantByDocumentNumber('A1'), null);
    }
  );
});

test('upstream grants starting on the PAM data cutoff are returned', async () => {
  const source = createUpstreamGrantSource({ PAM_UPSTREAM_INGEST_URL: 'https://upstream.example/grants' });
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
