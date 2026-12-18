import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const loadPager = () => require('../dist/Pager.js');

test('NoItemsMessage renders the required text as a status message', () => {
  const { NoItemsMessage } = loadPager();
  const element = NoItemsMessage();

  assert.equal(element.type, 'p');
  assert.equal(element.props.role, 'status');
  assert.equal(element.props.children, 'No items available');
});
