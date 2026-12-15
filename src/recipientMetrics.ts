import type { RecipientRow } from './contactStore';

// AB#ST-023, MSG-04 / ST-023-AC2 (FR-REC-01): the fine print shown on the Recipients page.
export const RECIPIENT_METRICS_NOTE = 'The metrics below are based on Recipients with active grants.';

// AB#ST-023, FR-REC-01: the UEI Expiration Status breakdown, in the order the page shows them.
export type UeiExpirationStatus = 'Expiring 120 Days' | 'Expiring 60 Days' | 'Expiring 30 Days' | 'Expired';
export const UEI_EXPIRATION_STATUSES: readonly UeiExpirationStatus[] = ['Expiring 120 Days', 'Expiring 60 Days', 'Expiring 30 Days', 'Expired'];

// AB#ST-023, FR-REC-01: the grant alerts that carry a UEI expiration status (the names used by the Grants page UEI tile).
const UEI_ALERT_STATUS: ReadonlyMap<string, UeiExpirationStatus> = new Map<string, UeiExpirationStatus>([
  ['UEI Exp 120 Days', 'Expiring 120 Days'],
  ['UEI Exp 60 Days', 'Expiring 60 Days'],
  ['UEI Exp 30 Days', 'Expiring 30 Days'],
  ['UEI Expired', 'Expired'],
]);

// Assumption: a recipient counts once, under its most urgent UEI status across its active grants (Expired is the most urgent).
const URGENCY: Record<UeiExpirationStatus, number> = {
  'Expiring 120 Days': 1,
  'Expiring 60 Days': 2,
  'Expiring 30 Days': 3,
  Expired: 4,
};

// Label of a recipient whose active grants record no business type.
export const BUSINESS_TYPE_NOT_RECORDED = 'Not recorded';

export interface MetricCount {
  label: string;
  count: number;
}

export interface RecipientMetricsData {
  // Total Recipients: recipients with at least one active (not closed) grant.
  total: number;
  // Average Grants per Recipient: active grants of all recipients divided by the recipients (2 decimals).
  averageGrants: number;
  // Business Type Breakdown: recipients per business type (only types with a recipient).
  businessTypes: MetricCount[];
  // UEI Expiration Status Breakdown: recipients per status, in UEI_EXPIRATION_STATUSES order (zero counts kept).
  ueiStatuses: MetricCount[];
}

// AB#ST-023, criterion 1 (FR-REC-01): the tile values and chart counts of the Recipients page.
// Business type: the first non-blank business type of the recipient's grants (in grant order), else "Not recorded".
// UEI: the most urgent UEI alert among the recipient's grants; recipients with no UEI alert are not counted.
export function recipientMetrics(
  recipients: readonly RecipientRow[],
  alertsByGrant: ReadonlyMap<number, readonly string[]>,
  businessTypeByGrant: ReadonlyMap<number, string>
): RecipientMetricsData {
  const total = recipients.length;
  const grantTotal = recipients.reduce((sum, r) => sum + r.activeGrants, 0);
  const averageGrants = total === 0 ? 0 : Math.round((grantTotal / total) * 100) / 100;
  const typeCounts = new Map<string, number>();
  const ueiCounts = new Map<UeiExpirationStatus, number>();
  for (const r of recipients) {
    const type = r.grants.map((g) => (businessTypeByGrant.get(g.id) ?? '').trim()).find((t) => t !== '') ?? BUSINESS_TYPE_NOT_RECORDED;
    typeCounts.set(type, (typeCounts.get(type) ?? 0) + 1);
    let worst: UeiExpirationStatus | undefined;
    for (const g of r.grants) {
      for (const alert of alertsByGrant.get(g.id) ?? []) {
        const status = UEI_ALERT_STATUS.get(alert);
        if (status !== undefined && (worst === undefined || URGENCY[status] > URGENCY[worst])) worst = status;
      }
    }
    if (worst !== undefined) ueiCounts.set(worst, (ueiCounts.get(worst) ?? 0) + 1);
  }
  const businessTypes = [...typeCounts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  return {
    total,
    averageGrants,
    businessTypes,
    ueiStatuses: UEI_EXPIRATION_STATUSES.map((label) => ({ label, count: ueiCounts.get(label) ?? 0 })),
  };
}
