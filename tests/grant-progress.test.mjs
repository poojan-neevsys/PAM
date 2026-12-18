import test from 'node:test';
import assert from 'node:assert/strict';
import { ContactStore } from '../dist/contactStore.js';

test('grantProgressCounts counts qualifying events within the 30-day window for each grant ID form', () => {
  const now = new Date('2026-12-15T12:00:00.000Z');
  const rows = [
    { recordId: 'g-1', eventType: 'PAA Status', oldValue: 'IN_PROGRESS', newValue: 'COMPLETE', createdAt: '2026-11-15T12:00:00.000Z' },
    { recordId: '1', eventType: 'PAA Status', oldValue: 'IN_PROGRESS', newValue: 'COMPLETE', createdAt: '2026-12-01T00:00:00.000Z' },
    { recordId: 'g-1', eventType: 'PAA Status', oldValue: 'IN_PROGRESS', newValue: 'COMPLETE', createdAt: '2026-11-15T11:59:59.000Z' },
    { recordId: 'g-2', eventType: 'NCC Status', oldValue: 'OPEN', newValue: 'COMPLETE', createdAt: '2026-12-02T00:00:00.000Z' },
    { recordId: 'g-1', eventType: 'SF-425 Status', oldValue: 'SUBMITTED', newValue: 'APPROVED', createdAt: '2026-12-03T00:00:00.000Z' },
    { recordId: 'g-2', eventType: 'UEI Expiration Date', oldValue: '2027-01-01', newValue: '2028-01-01', createdAt: '2026-12-04T00:00:00.000Z' },
  ];
  const db = {
    prepare() {
      return {
        all(...args) {
          const recordIds = new Set(args.slice(0, -2));
          const [from, to] = args.slice(-2);
          return rows.filter((row) => recordIds.has(row.recordId) && row.createdAt >= from && row.createdAt <= to);
        },
      };
    },
  };
  const store = Object.assign(Object.create(ContactStore.prototype), { db });

  assert.deepEqual(store.grantProgressCounts([1, 2, 1], now), {
    paasCompleted: 2,
    nccsCompleted: 1,
    sf425Completed: 1,
    ueisRenewed: 1,
  });
});
