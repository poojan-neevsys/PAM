import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { SaveFilterForm } from '../dist/ContactsByGrant.js';

test('SaveFilterForm posts back to the current Grant Detail and announces save errors', () => {
  const html = renderToStaticMarkup(
    createElement(SaveFilterForm, {
      returnTo: '/grants/42?status=Open&region=West',
      notice: 'saveError',
    })
  );

  assert.match(html, /action="\/saved-filters\/save"/);
  assert.match(html, /name="returnTo" value="\/grants\/42\?status=Open&amp;region=West"/);
  assert.match(html, /name="name" type="text" maxLength="100" required/);
  assert.match(html, /role="alert"/);
  assert.match(html, /Enter a filter name of up to 100 characters\./);
});
