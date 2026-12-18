import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { validateAssignmentChoices } = require('../dist/EditGrantorAssignment.js');

test('returns the end-date validation error for an invalid date string', () => {
  const errors = validateAssignmentChoices(
    [{ id: 7, name: 'Alex', endDate: '2026-13-01', action: 'Keep' }],
    '2026-06-01',
  );
  assert.equal(errors['7.end'], 'End date must be in the future');
});
