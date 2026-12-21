import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GridFilterSelect } from '../dist/gridControls.js';

test('multi-select filter panel opens below its box and can grow for long values', () => {
  const html = renderToStaticMarkup(React.createElement(GridFilterSelect, {
    id: 'grant-program',
    name: 'grantProgram',
    label: 'Grant Program',
    options: [{ value: 'long', label: 'A grant program with a long name' }],
    multiple: true,
    selected: [],
    search: true,
  }));

  assert.match(html, /class="pam-filter-panel"/);
  assert.match(html, /top:100%;left:-1px;min-width:calc\(100% \+ 2px\);width:max-content/);
});
