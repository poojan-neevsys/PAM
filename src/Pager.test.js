const test = require('node:test');
const assert = require('node:assert/strict');

const pager = require('../dist/Pager.js');

test('pageWindow clamps requested pages and returns inclusive-start, exclusive-end indexes', () => {
  assert.deepEqual(pager.pageWindow(45, 2, 20), { page: 2, pages: 3, start: 20, end: 40 });
  assert.deepEqual(pager.pageWindow(45, 99, 20), { page: 3, pages: 3, start: 40, end: 45 });
  assert.deepEqual(pager.pageWindow(0, 1, 20), { page: 1, pages: 1, start: 0, end: 0 });
});

test('page sizes accept only offered choices and defaults distinguish Payment Requests', () => {
  assert.equal(pager.defaultPageSize('paymentRequests'), 10);
  assert.equal(pager.defaultPageSize('other'), 20);
  assert.equal(pager.parsePageSize('50', 20), 50);
  assert.equal(pager.parsePageSize('0', 20), 20);
});

test('Load More increments by a step without exceeding the total or 500-row cap', () => {
  assert.equal(pager.loadMoreLimit(3, 100), 23);
  assert.equal(pager.loadMoreLimit(490, 800), 500);
  assert.equal(pager.loadMoreLimit(490, 495), 495);
  assert.equal(pager.parseLoadMoreShown('501', 20), 500);
  assert.equal(pager.parseLoadMoreShown('invalid', 20), 20);
});

test('page range counts stay numeric and include thousands separators', () => {
  assert.equal(pager.pageRangeLabel(1234, { page: 1, pages: 62, start: 0, end: 20 }), '1 – 20 of 1,234');
  assert.equal(pager.pageRangeLabel(0, { page: 1, pages: 1, start: 0, end: 0 }), '0 of 0');
});
