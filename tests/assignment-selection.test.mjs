import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

async function loadSelectionScript() {
  const source = await readFile(fileURLToPath(new URL('../src/EditGrantorAssignment.tsx', import.meta.url)), 'utf8');
  const match = source.match(/export const ASSIGNMENT_SELECTION_SCRIPT = `([\s\S]*?)`;/);
  assert.ok(match, 'assignment selection script is present');
  return match[1];
}

test('assignment selection shows the selected count and synchronizes select-all state', async () => {
  // Each row checkbox records its listeners like the select-all box, so the test can fire its change event.
  const checkbox = () => ({ checked: false, listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; } });
  const rows = [checkbox(), checkbox()];
  const all = { checked: false, indeterminate: false, listeners: {}, addEventListener(name, fn) { this.listeners[name] = fn; } };
  const link = { textContent: '' };
  const document = {
    getElementById(id) {
      if (id === 'select-all-page') return all;
      if (id === 'view-selected') return link;
      return null;
    },
    querySelectorAll() { return rows; },
  };
  vm.runInNewContext(await loadSelectionScript(), { document });

  assert.equal(link.textContent, 'View 0 Selected');
  rows[0].checked = true;
  rows[0].listeners.change();
  assert.equal(link.textContent, 'View 1 Selected');
  assert.equal(all.indeterminate, true);

  all.checked = true;
  all.listeners.change();
  assert.equal(rows[0].checked, true);
  assert.equal(rows[1].checked, true);
  assert.equal(link.textContent, 'View 2 Selected');
  assert.equal(all.checked, true);
  assert.equal(all.indeterminate, false);

  all.checked = false;
  all.listeners.change();
  assert.equal(rows[0].checked, false);
  assert.equal(rows[1].checked, false);
  assert.equal(link.textContent, 'View 0 Selected');
});
