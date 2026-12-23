import assert from 'node:assert/strict';
import test from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { gridPaging } from '../dist/Pager.js';
import { RecipientGrid } from '../dist/RecipientGridView.js';
import { RecipientStore } from '../dist/stores/recipients.js';

function renderGrid(props = {}) {
  return renderToStaticMarkup(RecipientGrid({
    rows: [],
    tab: 'active',
    tabHref: () => '/recipients?tab=active',
    filters: {},
    keyword: '',
    options: {},
    ...props,
  }));
}

test('Recipient has the default ascending indicator', () => {
  const html = renderGrid();
  const header = html.match(/<th[^>]*>[\s\S]*?Recipient[\s\S]*?<\/th>/)?.[0];
  assert.ok(header, 'Recipient header should be rendered');
  assert.match(header, /↑/, 'default ascending sort should show an up arrow');
});

test('sort header links keep the current page and page size', () => {
  const html = renderGrid({
    paging: gridPaging(new URLSearchParams('page=3&size=20'), '/recipients', 200, 10),
    total: 200,
  });
  const thead = html.match(/<thead>[\s\S]*?<\/thead>/)?.[0];
  assert.ok(thead, 'sortable headers should be rendered');
  const hrefs = [...thead.matchAll(/href="([^"]+)"/g)].map((match) => match[1].replaceAll('&amp;', '&'));
  assert.ok(hrefs.some((href) => {
    const params = new URLSearchParams(href.split('?')[1] ?? '');
    return params.get('page') === '3' && params.get('size') === '20';
  }), 'a sort header link should preserve page and size');
});

test('recipient grid SQL applies the requested sort direction and keeps paging', () => {
  let statement = '';
  const fakeStore = {
    readTransaction: (callback) => callback(),
    recipientGridQuery: () => ({ from: '(SELECT 1) grp', params: [], scope: { where: '1 = 1', params: [] } }),
    db: {
      prepare(sql) {
        if (/LIMIT \? OFFSET \?/.test(sql)) statement = sql; // the page query (another reads the grants of each row)
        return { all: () => [] };
      },
    },
  };

  RecipientStore.prototype.listRecipientGridPage.call(
    fakeStore,
    {},
    'all',
    '',
    { limit: 10, offset: 20 },
    { key: 'activeGrants', dir: 'desc' },
  );

  assert.match(statement, /ORDER BY grp\.activeGrants DESC/);
  assert.match(statement, /LIMIT \? OFFSET \?/);
});
