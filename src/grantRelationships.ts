import type { ContactStore, GrantRelationshipRows } from './contactStore';
import { ALERT_TYPE_CATALOGUE } from './alertCatalogue';

// AB#ST-041, TR-DAT-03 (criterion 1): the related records of one grant, joined by the keys the requirement names. The joins
// are made in SQL by ContactStore.readGrantRelationshipRows; this module adds the ALERT_TYPE_ID of each alert and reads the
// SF-425 submitted flag as a boolean.

// AB#ST-041, criterion 1: ALERT_TYPE_ID (GMPA_ALERT_TYPE) of a catalogue alert name; null for an alert PAM calculates, which
// has no catalogue ID.
export function alertTypeIdOf(alertType: string): number | null {
  return ALERT_TYPE_CATALOGUE.find((t) => t.name === alertType)?.id ?? null;
}

export type GrantRelatedRecords = Omit<GrantRelationshipRows, 'sf425Reports' | 'alerts'> & {
  sf425Reports: (Omit<GrantRelationshipRows['sf425Reports'][number], 'submitted'> & { submitted: boolean })[];
  alerts: { alertType: string; alertTypeId: number | null; documentNumber: string }[];
};

// AB#ST-041, criterion 1: the related records of one grant. Undefined when the grant does not exist.
export function grantRelatedRecords(
  store: Pick<ContactStore, 'readGrantRelationshipRows'>,
  grantId: number
): GrantRelatedRecords | undefined {
  const rows = store.readGrantRelationshipRows(grantId);
  if (!rows) return undefined;
  return {
    ...rows,
    sf425Reports: rows.sf425Reports.map(({ submitted, ...r }) => ({ ...r, submitted: Number(submitted) === 1 })),
    alerts: rows.alerts.map((a) => ({ ...a, alertTypeId: alertTypeIdOf(a.alertType) })),
  };
}
