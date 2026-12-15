import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { ContactStore } from '../dist/contactStore.js';

test('saving a filter as default replaces only that user’s previous default', () => {
  const dir = mkdtempSync(join(tmpdir(), 'pam-saved-filter-'));
  const store = new ContactStore(join(dir, 'pam.db'));

  try {
    const firstId = store.addSavedFilter('user@example.com', 'First', { region: ['North'] }, true);
    const otherUserId = store.addSavedFilter('other@example.com', 'Other user filter', { portfolio: ['A'] }, true);
    const secondId = store.addSavedFilter('user@example.com', 'Second', { status: ['Open'] }, true);

    const ownFilters = store.listSavedFilters('user@example.com').map(({ id, name, isDefault }) => ({ id, name, isDefault }));
    assert.deepEqual(ownFilters, [
      { id: firstId, name: 'First', isDefault: false },
      { id: secondId, name: 'Second', isDefault: true },
    ]);
    assert.equal(store.defaultSavedFilter('user@example.com')?.id, secondId);
    assert.equal(store.defaultSavedFilter('other@example.com')?.id, otherUserId);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
