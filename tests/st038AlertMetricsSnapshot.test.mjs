import test from 'node:test';
import assert from 'node:assert/strict';
import { storeAlertMetricsSnapshot } from '../src/alertMetricsSnapshot.ts';

test('stores the capture timestamp, report status counts, total active, and decision fields', () => {
  const originalRequire = globalThis.require;
  globalThis.require = (path) => {
    if (path === './paymentRequestAlerts') {
      return {
        displayRequestStatus: () => 'In Progress',
        isDecidedRequest: (request) => request.decision !== '',
      };
    }
    if (path === './paymentRequestAlertsReport') {
      return {
        PR_ALERT_STATUSES: [
          'In Progress',
          'Needs Routing',
          'Overdue',
          'Due in 1 Day',
          'Approved',
          'Rejected',
          'Cancelled',
        ],
      };
    }
    throw new Error(`Unexpected module: ${path}`);
  };

  const runs = [];
  const db = {
    prepare(sql) {
      return {
        all() {
          if (sql.includes('FROM GMPA_ALERT_TYPE')) return [];
          if (sql.includes('FROM PAM_WF_PAYMENT_REQUEST') && sql.includes('WHERE DECISION_AT')) {
            return [{ requestId: 7, requestRef: 'PR-7', decision: 'Approved', decisionBy: 'reviewer', decisionAt: '2025-03-05T14:00:00.000Z' }];
          }
          if (sql.includes('FROM PAM_WF_PAYMENT_REQUEST')) {
            return [{ status: 'Open', dueAt: null, decisionAt: null }];
          }
          throw new Error(`Unexpected query: ${sql}`);
        },
        run(...args) {
          runs.push({ sql, args });
        },
      };
    },
  };

  try {
    storeAlertMetricsSnapshot(db, '2025-03-05', new Date('2025-03-05T15:30:00.000Z'));
  } finally {
    if (originalRequire === undefined) delete globalThis.require;
    else globalThis.require = originalRequire;
  }

  assert.ok(runs.some(({ sql, args }) => sql.includes('GMPA_METRIC_CAPTURE') && args[0] === '2025-03-05' && args[1] === '2025-03-05T15:30:00.000Z'));
  assert.ok(runs.some(({ sql, args }) => sql.includes('GMPA_MPA_METRIC') && args[1] === 'STATUS' && args[2] === 'In Progress' && args[3] === 1));
  assert.ok(runs.some(({ sql, args }) => sql.includes('GMPA_MPA_METRIC') && args[1] === 'TOTAL_ACTIVE' && args[3] === 1));
  assert.ok(runs.some(({ sql, args }) => sql.includes('GMPA_MPA_DECISION') && args[2] === 7 && args[3] === 'PR-7' && args[4] === 'Approved' && args[5] === 'reviewer' && args[6] === '2025-03-05T14:00:00.000Z'));
});
