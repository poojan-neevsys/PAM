import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterUserAccountMetricRows,
  userAccountMetricFiltersFrom,
  userAccountMetricOptions,
  userAccountMetricRows,
} from '../src/userMetrics.ts';

test('metric rows map daily counts into dated category and sub-category rows', () => {
  const daily = [
    {
      date: '2026-01-01',
      logins: 2,
      users: 1,
      interactions: 3,
      pageVisits: 2,
      recordVisits: 1,
    },
    {
      date: '2026-01-02',
      logins: 0,
      users: 0,
      interactions: 0,
      pageVisits: 0,
      recordVisits: 0,
    },
  ];

  assert.deepEqual(userAccountMetricRows(daily), [
    { date: '2026-01-01', category: 'Logins', subCategory: 'Successful sign-ins', count: 2 },
    { date: '2026-01-01', category: 'Logins', subCategory: 'Distinct users', count: 1 },
    { date: '2026-01-01', category: 'User Activity', subCategory: 'Interactions', count: 3 },
    { date: '2026-01-01', category: 'User Activity', subCategory: 'Page visits', count: 2 },
    { date: '2026-01-01', category: 'User Activity', subCategory: 'Record visits', count: 1 },
  ]);
});

test('metric filters combine date, category, and sub-category and expose available choices', () => {
  const rows = [
    { date: '2026-01-01', category: 'Logins', subCategory: 'Successful sign-ins', count: 2 },
    { date: '2026-01-01', category: 'User Activity', subCategory: 'Interactions', count: 3 },
    { date: '2026-01-02', category: 'Logins', subCategory: 'Successful sign-ins', count: 1 },
  ];
  const filters = userAccountMetricFiltersFrom(
    new URLSearchParams('date=2026-01-01&category=Logins&subCategory=Successful+sign-ins')
  );

  assert.deepEqual(filterUserAccountMetricRows(rows, filters), [
    { date: '2026-01-01', category: 'Logins', subCategory: 'Successful sign-ins', count: 2 },
  ]);
  assert.deepEqual(userAccountMetricOptions(rows), {
    categories: ['Logins', 'User Activity'],
    subCategories: ['Interactions', 'Successful sign-ins'],
  });
});
