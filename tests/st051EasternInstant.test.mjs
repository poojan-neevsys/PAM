import test from 'node:test';
import assert from 'node:assert/strict';
import { easternInstantOnDay } from '../dist/nightlyChain.js';

test('easternInstantOnDay converts a scheduled Eastern time during standard time', () => {
  const instant = easternInstantOnDay(new Date('2026-01-15T12:00:00.000Z'), '05:00');
  assert.equal(instant.toISOString(), '2026-01-15T10:00:00.000Z');
});

test('easternInstantOnDay converts a scheduled Eastern time during daylight time', () => {
  const instant = easternInstantOnDay(new Date('2026-07-15T12:00:00.000Z'), '05:15');
  assert.equal(instant.toISOString(), '2026-07-15T09:15:00.000Z');
});
