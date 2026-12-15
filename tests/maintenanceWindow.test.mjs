import test from 'node:test';
import assert from 'node:assert/strict';
import { checkMaintenanceWindow, isInBusinessHours } from '../src/maintenanceWindow.ts';

// Monday, January 5, 2026 is Eastern Standard Time (UTC-5).
const mondayAt = (hour, minute = 0) => new Date(Date.UTC(2026, 0, 5, hour + 5, minute));

test('business hours include 7:00 AM and exclude 8:00 PM ET', () => {
  assert.equal(isInBusinessHours(mondayAt(7)), true);
  assert.equal(isInBusinessHours(mondayAt(19, 59)), true);
  assert.equal(isInBusinessHours(mondayAt(20)), false);
});

test('rejects a window that overlaps weekday business hours', () => {
  assert.notEqual(checkMaintenanceWindow(mondayAt(6, 30), mondayAt(7, 30)), null);
});

test('allows windows that end at opening or start at closing', () => {
  assert.equal(checkMaintenanceWindow(mondayAt(6), mondayAt(7)), null);
  assert.equal(checkMaintenanceWindow(mondayAt(20), mondayAt(21)), null);
});

test('allows a weekend window', () => {
  const saturdayStart = new Date(Date.UTC(2026, 0, 10, 12));
  const saturdayEnd = new Date(Date.UTC(2026, 0, 10, 13));
  assert.equal(checkMaintenanceWindow(saturdayStart, saturdayEnd), null);
});
