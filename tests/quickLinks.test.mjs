import test from 'node:test';
import assert from 'node:assert/strict';
import { readQuickLinks } from '../src/quickLinks.ts';

test('readQuickLinks returns the five configured links in display order', () => {
  const labels = ['GrantSolutions', 'PMS', 'Grants.gov', 'SAM.gov', 'USASpending.gov'];
  const configured = Object.fromEntries(labels.map((label, index) => [label, `https://example.com/${index}`]));

  const links = readQuickLinks({ PAM_QUICKLINKS: JSON.stringify(configured) });

  assert.deepEqual(links.map(({ label, href }) => [label, href]), labels.map((label, index) => [label, `https://example.com/${index}`]));
});
