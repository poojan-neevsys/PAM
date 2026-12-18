import test from 'node:test';
import assert from 'node:assert/strict';
import { DECISION_NOTE_MAX_LENGTH, isDecisionNoteTooLong } from '../dist/mpaDecision.js';

test('decision note length accepts the maximum and rejects values over it', () => {
  assert.equal(isDecisionNoteTooLong('x'.repeat(DECISION_NOTE_MAX_LENGTH)), false);
  assert.equal(isDecisionNoteTooLong('x'.repeat(DECISION_NOTE_MAX_LENGTH + 1)), true);
});

test('decision note length accepts an empty note', () => {
  assert.equal(isDecisionNoteTooLong(''), false);
});
