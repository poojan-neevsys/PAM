import test from 'node:test';
import assert from 'node:assert/strict';
import { nextReminderInstant } from '../dist/mpaDailyNotifications.js';

test('nextReminderInstant includes the current instant when it is exactly the reminder time', () => {
  const now = new Date('2025-01-15T13:00:00.000Z'); // 8:00 AM Eastern in winter
  assert.equal(nextReminderInstant(now, { hour: 8, minute: 0 }), now.getTime());
});

test('nextReminderInstant advances to the next day after the reminder time has passed', () => {
  const now = new Date('2025-01-15T13:00:00.001Z');
  assert.equal(
    nextReminderInstant(now, { hour: 8, minute: 0 }),
    new Date('2025-01-16T13:00:00.000Z').getTime()
  );
});
