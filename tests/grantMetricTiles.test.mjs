import test from 'node:test';
import assert from 'node:assert/strict';
import { grantMetricTiles } from '../dist/grantMetricTiles.js';

test('grant metric tiles count distinct active grants and compare with the counts saved 30 days ago', () => {
  const result = grantMetricTiles(
    [1, 2, 3, 3],
    [
      { grantId: 1, alert: 'No GMS', since: '2025-03-01' },
      { grantId: 1, alert: 'No GMO', since: '2025-03-01' },
      { grantId: 2, alert: 'No GMS', since: '2025-03-02' },
      { grantId: 2, alert: 'No Drawdown 90 Days', since: '' },
      { grantId: 3, alert: 'SF-425 Delinquent', since: '2025-02-28' },
      { grantId: 3, alert: 'UEI Expired', since: '2025-03-01' },
      { grantId: 99, alert: 'No GMS', since: '2025-02-01' },
    ],
    new Map([['assignment', 5], ['sf425', 0]])
  );

  assert.equal(result.total, 3);
  assert.deepEqual(
    result.alerts.map(({ key, label, today, earlier }) => ({ key, label, today, earlier })),
    [
      { key: 'assignment', label: 'Grants with Assignment Alerts', today: 2, earlier: 5 },
      { key: 'drawdown', label: 'Grants with Drawdown Alerts', today: 1, earlier: null },
      { key: 'sf425', label: 'Grants with SF-425 Alerts', today: 1, earlier: 0 },
      { key: 'uei', label: 'Grants with UEI Alerts', today: 1, earlier: null },
    ]
  );
});
