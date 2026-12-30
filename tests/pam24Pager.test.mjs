import test from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { Pager, pageWindow } from '../dist/Pager.js';

test('Pager shows a bold formatted range and total for 1,234 rows', () => {
  const markup = renderToStaticMarkup(Pager({
    idPrefix: 'items',
    label: 'Items',
    total: 1234,
    win: pageWindow(1234, 1, 20),
    pageSize: 20,
    formAction: '/items',
    hrefFor: (page, size) => `/items?page=${page}&size=${size}`,
    keep: [],
  }));

  assert.match(markup, /<strong>1 – 20<\/strong>\s*of 1,234/);
});
