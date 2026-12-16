import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(resolve(projectRoot, 'src/nightlyChain.ts'), 'utf8');

test('nightly alert refresh is ordered after the HISTORY sync step', () => {
  const historyIndex = source.indexOf("code: 'HISTORY'");
  const alertIndex = source.indexOf("code: 'ALERT_REFRESH'");

  assert.notEqual(historyIndex, -1, 'HISTORY step should be present');
  assert.notEqual(alertIndex, -1, 'ALERT_REFRESH step should be present');
  assert.ok(historyIndex < alertIndex, 'alert refresh should follow HISTORY');
});
