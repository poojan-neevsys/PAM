import test from 'node:test';
import assert from 'node:assert/strict';
import { nextReminderInstant, readReminderTime } from '../dist/mpaDailyNotifications.js';

test('the daily reminder time is fixed at 8:00 ET', () => {
  assert.deepEqual(readReminderTime({}), { hour: 8, minute: 0 });
  assert.deepEqual(readReminderTime({ PAM_MPA_REMINDER_TIME: '08:00' }), { hour: 8, minute: 0 });
  assert.throws(() => readReminderTime({ PAM_MPA_REMINDER_TIME: '09:00' }));
});

test('the next reminder instant is 8:00 ET in both standard and daylight time', () => {
  const winterNow = new Date('2026-01-05T12:59:00.000Z');
  const summerNow = new Date('2026-07-06T11:59:00.000Z');

  assert.equal(new Date(nextReminderInstant(winterNow, readReminderTime({}))).toISOString(), '2026-01-05T13:00:00.000Z');
  assert.equal(new Date(nextReminderInstant(summerNow, readReminderTime({}))).toISOString(), '2026-07-06T12:00:00.000Z');
});
