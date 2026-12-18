import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { ExternalLink, UsaSpendingLink } = require('../dist/RecordLinks.js');

function resolveElement(element) {
  while (element && typeof element.type === 'function') {
    element = element.type(element.props);
  }
  return element;
}

test('ExternalLink opens in a new tab with opener protection', () => {
  const element = resolveElement(ExternalLink({ href: 'https://example.test', children: 'Example' }));
  assert.equal(element.type, 'a');
  assert.equal(element.props.href, 'https://example.test');
  assert.equal(element.props.target, '_blank');
  assert.equal(element.props.rel, 'noopener noreferrer');
});

test('UsaSpendingLink opens a valid HTTPS URL in a new tab', () => {
  const element = resolveElement(UsaSpendingLink({ href: 'https://www.usaspending.gov/award/123' }));
  assert.equal(element.type, 'a');
  assert.equal(element.props.href, 'https://www.usaspending.gov/award/123');
  assert.equal(element.props.target, '_blank');
  assert.equal(element.props.rel, 'noopener noreferrer');
  assert.equal(element.props.children, 'USASpending');
});

test('UsaSpendingLink omits an unsafe URL', () => {
  assert.equal(UsaSpendingLink({ href: 'javascript:alert(1)' }), null);
});
