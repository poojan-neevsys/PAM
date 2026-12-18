import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { countLevelLabel } = require('../dist/grantMetricTiles.js');

test('labels grant-level counts', () => {
  assert.equal(countLevelLabel('grant'), 'Level: Grant');
});

test('labels document-number-level counts', () => {
  assert.equal(countLevelLabel('document number'), 'Level: Document number');
});
