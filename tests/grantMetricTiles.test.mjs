import test from 'node:test';
import assert from 'node:assert/strict';
import { grantMetricTiles } from '../dist/grantMetricTiles.js';

test('grant metric tiles count distinct active grants and apply the 30-day cutoff', () => {
  const now = new Date('2025-03-31T12:00:00.000Z');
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
    now
  );

  assert.equal(result.total, 3);
  assert.deepEqual(
    result.alerts.map(({ key, label, today, earlier }) => ({ key, label, today, earlier })),
    [
      { key: 'assignment', label: 'Grants with Assignment Alerts', today: 2, earlier: 1 },
      { key: 'drawdown', label: 'Grants with Drawdown Alerts', today: 1, earlier: 0 },
      { key: 'sf425', label: 'Grants with SF-425 Alerts', today: 1, earlier: 1 },
      { key: 'uei', label: 'Grants with UEI Alerts', today: 1, earlier: 1 },
    ]
  );
});
