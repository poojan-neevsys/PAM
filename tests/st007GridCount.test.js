import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sourcePath = fileURLToPath(new URL('../src/Pager.tsx', import.meta.url));
const source = readFileSync(sourcePath, 'utf8');
const match = source.match(/export function formatCount\(n: number\): string \{([\s\S]*?)\n\}/);
if (!match) throw new Error('Could not find formatCount in src/Pager.tsx');
const formatCount = new Function('n', match[1]);

test('formatCount formats item counts with thousands separators', () => {
  assert.equal(formatCount(0), '0');
  assert.equal(formatCount(999), '999');
  assert.equal(formatCount(23893), '23,893');
});
