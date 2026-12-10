import test from 'node:test';
import assert from 'node:assert/strict';
import { isAssignmentEditEnabled } from './featureFlags.ts';

test('assignment edit is off when unset or explicitly false', () => {
  assert.equal(isAssignmentEditEnabled({}), false);
  assert.equal(isAssignmentEditEnabled({ PAM_FEATURE_ASSIGNMENTEDIT: 'false' }), false);
});

test('assignment edit is on only when explicitly true, ignoring case and surrounding whitespace', () => {
  assert.equal(isAssignmentEditEnabled({ PAM_FEATURE_ASSIGNMENTEDIT: '  TrUe  ' }), true);
  assert.equal(isAssignmentEditEnabled({ PAM_FEATURE_ASSIGNMENTEDIT: 'yes' }), false);
});
