import type { RecipientGridGrant } from './contactStore';
import { sortAlertsByDisplayOrder } from './PaymentRequestsQueue';
import { RECIPIENT_GRID_ALERTS } from './alertCatalogue';

// AB#PAM-15, G-REC-11 (AC1): the ALERT filter opens set to these alerts, on ACTIVE and ALL (08-09-recipients.md).
export const RECIPIENT_GRID_DEFAULT_ALERTS: readonly string[] = ['UEI Expired', 'UEI Exp 30 Days', 'UEI Exp 60 Days', 'UEI Exp 120 Days'];

// AB#ST-024, FR-REC-02: the tabs of the Recipients grid. Active: recipients with at least one grant that is not CLOSED; All: every recipient.
export type RecipientGridTab = 'active' | 'all';

// AB#ST-024, FR-REC-02: Active is the default tab; any other value shows Active.
export function parseRecipientGridTab(raw: string | null | undefined): RecipientGridTab {
  return raw === 'all' ? 'all' : 'active';
}

// AB#ST-024, criterion 3 (MSG-08): the name shown for a UEI that has no recipient name.
export function recipientGridName(name: string, uei: string): string {
  return name.trim() !== '' ? name.trim() : `[No Recipient Name] for UEI ${uei.trim()}`;
}

// AB#ST-024, FR-REC-02: the filter values of the grid. Within one filter the values combine with OR; the filters combine with AND.
export interface RecipientGridFilters {
  portfolio: string[];
  region: string[];
  grantProgram: string[];
  programOffice: string[];
  recipientState: string[];
  businessType: string[];
  // AB#ST-019, AC2 (08-09-recipients.md): the Note Tag and Task Status filters of the card. Optional: a request without them
  // has no selection. The grant records of this grid carry no note tag or task status, so these selections do not narrow the rows.
  noteTag?: string[];
  taskStatus?: string[];
  alert: string[];
}

// AB#ST-024, FR-REC-02: one row of the Recipients grid (one recipient, or one UEI without a recipient name).
export interface RecipientGridRow {
  // The recipient name, or the MSG-08 text for a UEI without one.
  name: string;
  // True when the recipient has a name (only then the name opens Recipient Detail).
  named: boolean;
  recipientState: string;
  businessType: string;
  // BR-GEN-11: Active Grants = grants not CLOSED; Closed Grants = grants CLOSED.
  activeGrants: number;
  closedGrants: number;
  uei: string;
  // Days from today to the UEI expiration date (negative once it has passed); null when no date is recorded.
  daysFromExpiration: number | null;
  // The active alerts of the recipient's grants, in BR-ALR-01 display order (AB#PAM-15, G-REC-17); shown as tags.
  alerts: string[];
  // The same alerts as text, comma-separated (the export's Alert column); empty when none.
  alert: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

// AB#ST-024, FR-REC-02: days from today (yyyy-mm-dd) to the UEI expiration date (yyyy-mm-dd); null when the date is not recorded.
export function daysFromExpiration(expiration: string, today: string): number | null {
  const e = expiration.trim().slice(0, 10);
  const t = today.trim().slice(0, 10);
  const eMs = calendarDayMs(e);
  const tMs = calendarDayMs(t);
  if (eMs === null || tMs === null) return null;
  return Math.round((eMs - tMs) / DAY_MS);
}

// AB#ST-024, FR-REC-02: the UTC midnight of a yyyy-mm-dd date, or null when it is not a real calendar date (e.g. 2026-02-30).
function calendarDayMs(value: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map((p) => Number(p));
  const ms = Date.UTC(y, m - 1, d);
  const date = new Date(ms);
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return null;
  return ms;
}

function wantedValues(values: readonly string[]): string[] {
  return values.map((v) => v.trim().toLowerCase()).filter((v) => v !== '');
}

// AB#ST-020, criterion 1 (08-09-recipients.md, ALERT filter): the UEI alert names are shown as "UEI Exp 30 Days" and
// "UEI Expired" on the grid, but the ALERT default names them "UEI Expiring in 30 Days". Both spellings of a UEI window
// are matched as the same alert, so the default ALERT selection finds the same rows as the grid's alert names.
function alertMatchKey(name: string): string {
  const v = name.trim().toLowerCase();
  if (v === 'uei expired') return 'uei-expired';
  const m = /^uei exp(?:iring in)? (\d+) days$/.exec(v);
  return m ? `uei-exp-${m[1]}` : v;
}

// AB#ST-024, criterion 2: rows of the Recipients grid. Grants are filtered first (so the counts follow the filters), then
// grouped by recipient name; a grant without a name is grouped by its UEI. The Active tab keeps recipients with at least one
// grant that is not CLOSED. The search matches the recipient name and the UEI (case-insensitive). Sorted by name, ascending.
export function recipientGridRows(
  grants: readonly RecipientGridGrant[],
  filters: RecipientGridFilters,
  tab: RecipientGridTab,
  keyword: string,
  today: string
): RecipientGridRow[] {
  const want = {
    portfolio: wantedValues(filters.portfolio),
    region: wantedValues(filters.region),
    grantProgram: wantedValues(filters.grantProgram),
    programOffice: wantedValues(filters.programOffice),
    recipientState: wantedValues(filters.recipientState),
    businessType: wantedValues(filters.businessType),
    alert: wantedValues(filters.alert).map(alertMatchKey),
  };
  const fieldMatches = (field: string, wanted: string[]) => wanted.length === 0 || wanted.includes(field.trim().toLowerCase());
  const grantMatches = (g: RecipientGridGrant) =>
    fieldMatches(g.portfolio, want.portfolio) &&
    fieldMatches(g.region, want.region) &&
    fieldMatches(g.grantProgram, want.grantProgram) &&
    fieldMatches(g.programOffice, want.programOffice) &&
    fieldMatches(g.recipientState, want.recipientState) &&
    fieldMatches(g.businessType, want.businessType) &&
    (want.alert.length === 0 || g.alerts.some((a) => want.alert.includes(alertMatchKey(a))));

  type Group = {
    name: string;
    uei: string;
    recipientState: string;
    businessType: string;
    expiration: string;
    activeGrants: number;
    closedGrants: number;
    alerts: Set<string>;
  };
  const groups = new Map<string, Group>();
  for (const g of grants) {
    if (!grantMatches(g)) continue;
    const name = g.recipient.trim();
    const uei = g.uei.trim();
    // A grant with neither a recipient name nor a UEI has no recipient to show.
    if (name === '' && uei === '') continue;
    // AB#PAM-10, criterion 5: recipients with the same name but different UEIs stay separate rows (the key holds the UEI too).
    const key = name !== '' ? `n\u0000${name}\u0000${uei}` : `u\u0000${uei}`;
    let group = groups.get(key);
    if (group === undefined) {
      group = { name, uei: '', recipientState: '', businessType: '', expiration: '', activeGrants: 0, closedGrants: 0, alerts: new Set<string>() };
      groups.set(key, group);
    }
    // The first recorded value of each field is shown.
    if (group.uei === '') group.uei = uei;
    if (group.recipientState === '') group.recipientState = g.recipientState.trim();
    if (group.businessType === '') group.businessType = g.businessType.trim();
    if (group.expiration === '') group.expiration = g.ueiExpirationDate.trim();
    // AB#ST-024, criterion 4 (BR-GEN-11): CLOSED grants count as closed; every other grant counts as active.
    if (g.status.trim().toLowerCase() === 'closed') group.closedGrants += 1;
    else group.activeGrants += 1;
    // AB#R-26, criterion 2: only the recipient alerts are shown on the grid.
    for (const a of g.alerts) {
      if (RECIPIENT_GRID_ALERTS.includes(a.trim())) group.alerts.add(a.trim());
    }
  }

  const kw = keyword.trim().toLowerCase();
  return [...groups.values()]
    .map((group): RecipientGridRow => {
      // AB#PAM-15, G-REC-17 (BR-ALR-01): the alerts in display order, not alphabetical.
      const alerts = sortAlertsByDisplayOrder([...group.alerts]);
      return {
        name: recipientGridName(group.name, group.uei),
        named: group.name !== '',
        recipientState: group.recipientState,
        businessType: group.businessType,
        activeGrants: group.activeGrants,
        closedGrants: group.closedGrants,
        uei: group.uei,
        daysFromExpiration: daysFromExpiration(group.expiration, today),
        alerts,
        alert: alerts.join(', '),
      };
    })
    .filter((r) => tab === 'all' || r.activeGrants > 0)
    .filter((r) => {
      if (kw === '') return true;
      const searchable = [r.named ? r.name : '', r.uei];
      return searchable.some((v) => v.toLowerCase().includes(kw));
    })
    .sort((a, b) => a.name.localeCompare(b.name) || a.uei.localeCompare(b.uei));
}
