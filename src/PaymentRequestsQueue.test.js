import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';

const source = readFileSync(join(process.cwd(), 'src/PaymentRequestsQueue.tsx'), 'utf8');
const scriptMatch = source.match(/export const QUEUE_SCRIPT = `([\s\S]*?)`;/);
assert.ok(scriptMatch, 'QUEUE_SCRIPT should be present');

function makeHarness() {
  const calls = [];
  const nodes = {};
  const freshNodes = {
    'pr-tabs': { id: 'pr-tabs', fresh: true },
    'pr-list': { id: 'pr-list', fresh: true },
  };
  let intervalCallback;
  let visibilityCallback;

  function currentNode(id) {
    return {
      id,
      replaced: false,
      replaceWith(node) {
        this.replaced = true;
        nodes[id] = node;
      },
    };
  }
  nodes['pr-tabs'] = currentNode('pr-tabs');
  nodes['pr-list'] = currentNode('pr-list');

  const document = {
    visibilityState: 'visible',
    getElementById(id) {
      return nodes[id] || null;
    },
    addEventListener(name, callback) {
      if (name === 'visibilitychange') visibilityCallback = callback;
    },
    importNode(node) {
      return node;
    },
  };
  class DOMParser {
    parseFromString() {
      return { getElementById: (id) => freshNodes[id] || null };
    }
  }
  const fetch = async (...args) => {
    calls.push(args);
    return { ok: true, text: async () => '<html></html>' };
  };
  const window = { fetch, DOMParser, location: { href: 'https://example.test/payment-requests?tab=active' } };
  runInNewContext(scriptMatch[1], {
    window,
    document,
    fetch,
    DOMParser,
    setInterval(callback, delay) {
      intervalCallback = callback;
      assert.equal(delay, 30000);
    },
  });

  return {
    calls,
    nodes,
    tick: () => intervalCallback(),
    showAgain: async () => {
      document.visibilityState = 'visible';
      visibilityCallback();
      await new Promise((resolve) => setImmediate(resolve));
    },
    flush: () => new Promise((resolve) => setImmediate(resolve)),
  };
}

test('periodic refresh fetches the page and replaces the tab bar and list', async () => {
  const h = makeHarness();
  h.tick();
  await h.flush();

  assert.equal(h.calls.length, 1);
  assert.equal(h.calls[0][0], 'https://example.test/payment-requests?tab=active');
  assert.equal(h.calls[0][1].credentials, 'same-origin');
  assert.equal(h.nodes['pr-tabs'].fresh, true);
  assert.equal(h.nodes['pr-list'].fresh, true);
});

test('becoming visible refreshes the tab bar and list', async () => {
  const h = makeHarness();
  await h.showAgain();

  assert.equal(h.calls.length, 1);
  assert.equal(h.nodes['pr-tabs'].fresh, true);
  assert.equal(h.nodes['pr-list'].fresh, true);
});
