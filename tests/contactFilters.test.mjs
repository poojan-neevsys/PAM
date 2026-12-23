import assert from 'node:assert/strict';
import test from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactStore } from '../dist/contactStore.js';
import { ContactsByContact } from '../dist/ContactsByContact.js';
import { GridFilterSelect } from '../dist/gridControls.js';

function contacts() {
  const store = new ContactStore(':memory:');
  const add = (fain, recipient, office, people) => {
    const id = Number(store.db.prepare("INSERT INTO grant_record (fain, status, recipient, program_office) VALUES (?, 'O', ?, ?)").run(fain, recipient, office).lastInsertRowid);
    for (const [name, role, source] of people) {
      store.db.prepare("INSERT INTO grant_assignment (grant_id, role, name, phone, email, source) VALUES (?, ?, ?, '', ?, ?)").run(id, role, name, `${name}@example.test`, source);
    }
  };
  add('F-1', 'Alpha', 'OFFICE A;OFFICE B', [['ann', 'AO', 'OLDC, PMS'], ['bob', 'AO', 'OLDC']]);
  add('F-2', 'Beta', 'OFFICE C', [['ann', 'AO', 'HSES'], ['cat', 'GMS', 'PMS Routing']]);
  return store;
}
const names = (r) => r.rows.map((c) => c.name).join(',');

test('Source lists single sources and finds a contact by any source it has', () => {
  const store = contacts();
  try {
    const all = store.listContacts({}, 'all');
    assert.deepEqual(all.choices.source, ['HSES', 'OLDC', 'PMS', 'PMS Routing']);
    assert.equal(all.rows[0].source, 'HSES, OLDC, PMS');
    assert.equal(names(store.listContacts({ source: ['PMS'] }, 'all')), 'ann');
    assert.equal(names(store.listContacts({ source: ['HSES'] }, 'all')), 'ann');
    assert.equal(names(store.listContacts({ source: ['PMS', 'PMS Routing'] }, 'all')), 'ann,cat');
    // The choices stay complete while a filter is on.
    assert.deepEqual(store.listContacts({ source: ['PMS'] }, 'all').choices, all.choices);
  } finally {
    store.db.close();
  }
});

test('several values of one filter combine with OR, the filters with AND', () => {
  const store = contacts();
  try {
    assert.equal(names(store.listContacts({ organization: ['Alpha', 'Beta'] }, 'all')), 'ann,bob');
    assert.equal(names(store.listContacts({ programOffice: ['OFFICE B'] }, 'all')), 'ann,bob');
    assert.equal(names(store.listContacts({ recipient: ['Beta'], contactType: ['Grantor'] }, 'all')), 'cat');
  } finally {
    store.db.close();
  }
});

test('By Contact: every filter is a checklist, and sorting and paging links keep every picked value', () => {
  const html = renderToStaticMarkup(createElement(ContactsByContact, {
    filters: { source: ['PMS', 'OLDC'], region: ['Region 4'] }, keyword: 'abc', options: { source: ['OLDC', 'PMS'] },
  }));
  assert.match(html, /<h1[^>]*>Contacts<\/h1>/);
  assert.doesNotMatch(html, /MY FILTERS/);
  assert.doesNotMatch(html, /<select/);
  assert.equal((html.match(/class="pam-filter-details"/g) ?? []).length, 8);
  const sorts = [...html.matchAll(/class="sort-button" href="([^"]*)"/g)].map((m) => new URL(m[1].replaceAll('&amp;', '&'), 'http://localhost').searchParams);
  assert.equal(sorts.length, 8);
  for (const p of sorts) {
    assert.deepEqual(p.getAll('source'), ['PMS', 'OLDC']);
    assert.equal(p.get('region'), 'Region 4');
    assert.equal(p.get('q'), 'abc');
  }
});

test('the options of an empty single-choice filter keep a visible colour', () => {
  const html = renderToStaticMarkup(createElement(GridFilterSelect, { id: 'x', name: 'x', label: 'X', options: [{ value: 'a', label: 'a' }], selected: '' }));
  assert.match(html, /\.pam-filter-box select option\{color:#222222;\}/);
});

test('a long checklist sends its values once and draws only the checked options', () => {
  const options = Array.from({ length: 150 }, (_, i) => ({ value: `v${i}`, label: i === 0 ? '</script>' : `v${i}` }));
  const html = renderToStaticMarkup(createElement(GridFilterSelect, { multiple: true, id: 'x', name: 'x', label: 'X', options, selected: ['v7'] }));
  assert.equal((html.replace(/<template>.*?<\/template>/, '').match(/data-filter-option/g) ?? []).length, 1);
  const values = JSON.parse(html.match(/data-filter-values="true">(.*?)<\/script>/)[1]);
  assert.equal(values.length, 150);
  assert.deepEqual(values[0], ['v0', '</script>']);
});
