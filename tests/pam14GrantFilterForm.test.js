import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GrantFilterForm } from '../dist/contactsByGrant/filterForm.js';

function renderForm(props = {}) {
  return renderToStaticMarkup(React.createElement(GrantFilterForm, {
    filters: {},
    action: '/grants',
    clearHref: '/grants',
    ...props,
  }));
}

function textContent(markup) {
  return markup
    .replace(/<[^>]*>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

test('grant filter form puts search and the first three filters before the row-one actions', () => {
  const markup = renderForm();
  const text = textContent(markup);
  const labels = ['SEARCH', 'PORTFOLIO', 'REGION', 'GRANT PROGRAM'];
  let previous = -1;
  for (const label of labels) {
    const position = text.indexOf(label);
    assert.notEqual(position, -1, `missing ${label}`);
    assert.ok(position > previous, `${label} is not in row-one order`);
    previous = position;
  }
  assert.match(markup, /name="q"/);
  assert.match(markup, /Export grants to Excel/i);
});

test('grant filters retain the required order in rows two through four', () => {
  const text = textContent(renderForm());
  const labels = [
    'PROGRAM OFFICE', 'RECIPIENT', 'GMM/MGM', 'STATUS',
    'PROJECT END DATE', 'GMS', 'GMO', 'PO',
    'PAO', 'NOTE TAG', 'TASK STATUS', 'ALERT',
  ];
  let previous = -1;
  for (const label of labels) {
    const position = text.indexOf(label);
    assert.notEqual(position, -1, `missing ${label}`);
    assert.ok(position > previous, `${label} is not in filter order`);
    previous = position;
  }
});

test('grant filter rows use four equal grid columns and project end date is a range', () => {
  const markup = renderForm();
  assert.match(markup, /grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/);
  assert.match(textContent(markup), /Any\s*-\s*Any/);
});

test('the default status label remains Re-opened even when caller labels include Reopened', () => {
  const markup = renderForm({ labels: { status: { Reopened: 'Reopened' } } });
  const text = textContent(markup);
  assert.match(text, /Open/);
  assert.match(text, /Pending/);
  assert.match(text, /Re-opened/);
});
