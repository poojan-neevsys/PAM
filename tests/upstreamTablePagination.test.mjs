import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { loadUpstreamTableRows } from '../src/upstreamGrantSource.ts';

test('loads rows across pages using the next-page token and configured OAuth credentials', async (t) => {
  const originalFetch = globalThis.fetch;
  const requests = [];
  globalThis.fetch = async (input, init) => {
    const url = new URL(String(input));
    requests.push({ url, init });
    if (url.pathname === '/oauth/token') {
      return new Response(JSON.stringify({ access_token: 'test-token', expires_in: 3600 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (url.searchParams.get('pageToken') === 'next-page') {
      return new Response(JSON.stringify({ rows: [{ NAME: 'second' }] }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify({ rows: [{ NAME: 'first' }], nextPageToken: 'next-page' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  const rows = await loadUpstreamTableRows('JOB_A', ['NAME'], {
    PAM_UPSTREAM_TABLES_URL: 'https://upstream.example/tables',
    PAM_UPSTREAM_TOKEN_URL: 'https://upstream.example/oauth/token',
    PAM_UPSTREAM_CLIENT_ID: 'client-id',
    PAM_UPSTREAM_CLIENT_SECRET: 'client-secret',
  });

  assert.deepEqual(rows, [['first'], ['second']]);
  const tableRequests = requests.filter(({ url }) => url.pathname !== '/oauth/token');
  assert.equal(tableRequests.length, 2);
  assert.equal(tableRequests[0].url.searchParams.has('pageToken'), false);
  assert.equal(tableRequests[1].url.searchParams.get('pageToken'), 'next-page');
  assert.equal(tableRequests[0].init.headers.Authorization, 'Bearer test-token');
});

test('loads prototype rows from the configured directory without calling the API', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'upstream-table-'));
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    throw new Error('file mode must not make a request');
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
    rmSync(dir, { recursive: true, force: true });
  });
  writeFileSync(join(dir, 'JOB_A.json'), JSON.stringify({ rows: [{ NAME: 'prototype' }] }));

  const rows = await loadUpstreamTableRows('JOB_A', ['NAME'], { PAM_UPSTREAM_TABLES_DIR: dir });

  assert.deepEqual(rows, [['prototype']]);
});
