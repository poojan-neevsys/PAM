import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const loadGrantDetailTabParser = () => require('../dist/ContactsByGrant.js').parseGrantDetailTab;

test('Grant Detail tab parser selects Contacts and History and defaults to Grant Information otherwise', () => {
  const parseGrantDetailTab = loadGrantDetailTabParser();
  assert.equal(parseGrantDetailTab(null), 'info');
  assert.equal(parseGrantDetailTab('contacts'), 'contacts');
  assert.equal(parseGrantDetailTab('history'), 'history');
  assert.equal(parseGrantDetailTab('unknown'), 'info');
});
