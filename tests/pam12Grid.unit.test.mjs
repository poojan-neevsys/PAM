import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Pager, pageRangeLabel, pageWindow } from '../dist/Pager.js';
import { GRANT_ROLES } from '../dist/contactStore.js';
import { GrantsGrid } from '../dist/contactsByGrant/grid.js';
import { htmlPage, PAM_CSS } from '../dist/layout.js';

test('role cells render names on separate lines without assignment contact details', () => {
  const role = GRANT_ROLES[0];
  const people = Object.fromEntries(GRANT_ROLES.map((key) => [key, key === role ? ['Alex Example', 'Blair Example'] : []]));
  const grant = { id: 1, fain: 'FAIN-1', gsModule: '', people };
  const assignments = new Map([[1, [
    { name: 'Alex Example', role, email: 'alex@example.test', phone: '555-0100' },
  ]]]);
  const html = renderToStaticMarkup(createElement(GrantsGrid, {
    caption: 'Grants', grants: [grant], rowHref: (id) => `/grants/${id}`, columns: [role], assignmentsByGrant: assignments,
  }));

  assert.match(html, /class="grid-line"[^>]*>Alex Example<\/span>/);
  assert.match(html, /class="grid-line"[^>]*>Blair Example<\/span>/);
  assert.doesNotMatch(html, /alex@example\.test|555-0100/);
  assert.match(PAM_CSS, /\.grid-line\{display:block\}/);
});

test('grid headers do not break inside words and record links use grid text size', () => {
  assert.match(PAM_CSS, /table thead th\{overflow-wrap:normal;word-break:normal\}/);
  assert.match(PAM_CSS, /table a,tbody th\[scope=row\] a\{font-size:11px;font-weight:400/);
});

test('pager shows the range, four arrow controls, and no Apply button', () => {
  const win = pageWindow(25, 1, 20);
  assert.equal(pageRangeLabel(25, win), '1 - 20 of 25');
  const html = renderToStaticMarkup(createElement(Pager, {
    idPrefix: 'grants', label: 'Grants pages', total: 25, win, pageSize: 20,
    formAction: '/grants', hrefFor: (page, size) => `/grants?page=${page}&size=${size}`, keep: [],
  }));
  for (const name of ['First page', 'Previous page', 'Next page', 'Last page']) assert.ok(html.includes(name));
  assert.match(html, /1 - 20 of 25/);
  assert.doesNotMatch(html, /Apply/);
});

test('changing rows per page submits the pager form', () => {
  const html = htmlPage('Test', '', '/');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const script = scripts.find((value) => value.includes("document.addEventListener('change'"));
  assert.ok(script, 'grid script should register a change handler');

  const listeners = {};
  const document = {
    addEventListener(name, handler) { listeners[name] = handler; },
    querySelectorAll() { return []; },
  };
  vm.runInNewContext(script, { document });
  let submitted = false;
  listeners.change({ target: {
    form: {
      classList: { contains: (name) => name === 'pager-size' },
      submit() { submitted = true; },
    },
  } });
  assert.equal(submitted, true);
});
