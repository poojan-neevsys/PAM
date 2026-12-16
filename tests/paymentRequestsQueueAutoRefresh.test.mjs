import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const sourcePath = fileURLToPath(new URL('../src/PaymentRequestsQueue.tsx', import.meta.url));

function element(id, elements) {
  return {
    id,
    scrollTop: id === 'pr-list' ? 240 : 0,
    replaceWith(replacement) {
      elements.set(id, replacement);
    },
  };
}

test('periodic queue refresh replaces counts and rows while preserving filters and scroll', async () => {
  const source = await readFile(sourcePath, 'utf8');
  const match = source.match(/export const QUEUE_SCRIPT = `([\s\S]*?)`;/);
  assert.ok(match, 'QUEUE_SCRIPT should be present');

  const elements = new Map();
  const originalTabs = element('pr-tabs', elements);
  const originalList = element('pr-list', elements);
  const originalFilters = element('pr-filters', elements);
  elements.set('pr-tabs', originalTabs);
  elements.set('pr-list', originalList);
  elements.set('pr-filters', originalFilters);

  const documentListeners = new Map();
  const windowListeners = new Map();
  const fresh = new Map([
    ['pr-tabs', { id: 'pr-tabs', content: 'updated counts' }],
    ['pr-list', { id: 'pr-list', content: 'updated rows', scrollTop: 0 }],
    ['pr-filters', { id: 'pr-filters' }],
  ]);
  const parsedDocument = { getElementById: (id) => fresh.get(id) ?? null };
  class MockDOMParser {
    parseFromString() {
      return parsedDocument;
    }
  }

  let intervalCallback;
  let intervalMs;
  let requestedUrl;
  let restoredWindowScroll;
  const window = {
    fetch: true,
    DOMParser: MockDOMParser,
    location: { href: 'https://example.test/payment-requests?tab=active&region=north' },
    pageXOffset: 12,
    pageYOffset: 34,
    scrollTo(x, y) {
      restoredWindowScroll = [x, y];
    },
    addEventListener(name, callback) {
      windowListeners.set(name, callback);
    },
  };
  const document = {
    visibilityState: 'visible',
    getElementById: (id) => elements.get(id) ?? null,
    importNode: (node) => ({ ...node }),
    addEventListener(name, callback) {
      documentListeners.set(name, callback);
    },
  };
  const fetch = (url) => {
    requestedUrl = url;
    return Promise.resolve({ ok: true, text: () => Promise.resolve('<html></html>') });
  };

  vm.runInNewContext(match[1], {
    window,
    document,
    fetch,
    DOMParser: MockDOMParser,
    setInterval(callback, ms) {
      intervalCallback = callback;
      intervalMs = ms;
    },
    URL,
    URLSearchParams,
    FormData: class {},
  });

  assert.equal(intervalMs, 30000);
  intervalCallback();
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(requestedUrl, window.location.href);
  assert.equal(elements.get('pr-tabs').content, 'updated counts');
  assert.equal(elements.get('pr-list').content, 'updated rows');
  assert.equal(elements.get('pr-list').scrollTop, 240);
  assert.equal(elements.get('pr-filters'), originalFilters);
  assert.deepEqual(restoredWindowScroll, [12, 34]);
});
