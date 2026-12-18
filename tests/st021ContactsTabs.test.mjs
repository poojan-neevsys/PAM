import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const readSource = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('Contacts view tabs link to all three views', async () => {
  const source = await readSource('../src/ContactsByGrant.tsx');
  assert.match(source, /label: 'By Grant', href: '\/contacts-by-grant'/);
  assert.match(source, /label: 'By Recipient', href: '\/contacts-by-recipient'/);
  assert.match(source, /label: 'By Contact', href: '\/contacts-by-contact'/);
});

test('each Contacts page renders the Contacts views navigation', async () => {
  const files = [
    '../src/ContactsByGrant.tsx',
    '../src/ContactsByRecipient.tsx',
    '../src/ContactsByContact.tsx',
    '../src/ContactsPage.tsx',
  ];
  const sources = await Promise.all(files.map(readSource));
  // ST-021: a page may render the shared ContactsViewTabs (defined in ContactsByGrant.tsx) instead of writing the nav out.
  const [grantSource] = sources;
  assert.match(grantSource, /export function ContactsViewTabs[\s\S]*?aria-label="Contacts views"/);
  for (const [index, raw] of sources.entries()) {
    const source = /<ContactsViewTabs current=/.test(raw) ? `${raw}\n${grantSource}` : raw;
    assert.match(source, /aria-label="Contacts views"/, files[index]);
    assert.match(source, /By Grant/);
    assert.match(source, /By Recipient/);
    assert.match(source, /By Contact/);
  }
});
