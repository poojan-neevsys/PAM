import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createElement } = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { CloseIconLink } = require('../dist/ContactsByGrant.js');

test('CloseIconLink renders an accessible close link to the supplied return URL', () => {
  const markup = renderToStaticMarkup(createElement(CloseIconLink, { href: '/contacts-by-recipient?region=West' }));

  assert.match(markup, /href="\/contacts-by-recipient\?region=West"/);
  assert.match(markup, /aria-label="Close"/);
  assert.match(markup, /title="Close"/);
  assert.match(markup, /<svg[^>]*aria-hidden="true"/);
});
