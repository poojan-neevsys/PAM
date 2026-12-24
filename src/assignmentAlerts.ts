import type { GrantRow } from './contactStore';
import { PROGRAM_OFFICE_OPTIONS } from './gridControls';

// AB#ST-001, FR-RPT-01 (criterion 1): the assignment alert types of the Assignment Alerts report. The stored alert names are
// assumed (the same names as the Assignments card on Home, see METRIC_CARDS in Home.tsx; the repository has no list of them).
// The report's Alert filter is pre-set to these.
export const ASSIGNMENT_ALERT_TYPES: readonly string[] = ['No GMS', 'No GMO', 'No PO', 'No PAO'];

// AB#ST-001, FR-RPT-01: Active is the default tab (open items: grants not CLOSED); All is every grant.
export type AssignmentAlertTab = 'active' | 'all';
export function parseAssignmentAlertTab(raw: string | null | undefined): AssignmentAlertTab {
  return raw === 'all' ? 'all' : 'active';
}

// AB#ST-001, FR-RPT-01: the filters of the report. The common set (Portfolio, Region, Grant Program, Program Office, Recipient,
// GMM/MGM) plus GMS, GMO, PO, PAO and Alert. Within one filter the values combine with OR; the filters combine with AND.
export interface AssignmentAlertFilters {
  portfolio: string[];
  region: string[];
  grantProgram: string[];
  programOffice: string[];
  recipient: string[];
  gsModule: string[];
  gms: string[];
  gmo: string[];
  po: string[];
  pao: string[];
  alert: string[];
}

// AB#PAM-14, U-11.1 (AC1): the filter boxes in the order of the spec, starting with PORTFOLIO.
export const ASSIGNMENT_ALERT_FILTERS: { name: keyof AssignmentAlertFilters; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'recipient', label: 'Recipient' },
  { name: 'gsModule', label: 'GMM/MGM' },
  { name: 'gms', label: 'GMS' },
  { name: 'gmo', label: 'GMO' },
  { name: 'po', label: 'PO' },
  { name: 'pao', label: 'PAO' },
  { name: 'alert', label: 'Alert' },
];

// A grant of the report: its grid fields and its active alerts.
// AB#PAM-14, U-11.1 (AC1): portfolio is the grant's Portfolio (blank when not given).
// AB#R-58 (layout): recipientState is the full State/Territory name ('' when not recorded).
export type AssignmentAlertGrant = GrantRow & { alerts: string[]; portfolio?: string; recipientState?: string };

const norm = (v: string): string => v.trim().toLowerCase();
const wanted = (values: readonly string[]): string[] => values.map(norm).filter((v) => v !== '');

// AB#R-58 (layout), AC3: the Alerts column shows only the four assignment alerts of a grant, in the grant's own order.
export function assignmentAlertsOf(alerts: readonly string[]): string[] {
  const types = ASSIGNMENT_ALERT_TYPES.map(norm);
  return alerts.filter((a) => types.includes(norm(a)));
}

// AB#R-58 (layout): the Program Office as the grid shows it, code and name ("OHS - HEAD START"). A grant with several offices
// (split by ";") lists each one. A code not in the list is shown as stored.
export function programOfficeText(value: string | null | undefined): string {
  return (value ?? '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map((code) => PROGRAM_OFFICE_OPTIONS.find((o) => o.value === code)?.label ?? code)
    .join(', ');
}

// AB#ST-001, FR-RPT-01: the tiles, in order. A grant counts in a tile when its active alerts match the tile's test.
export const ASSIGNMENT_ALERT_TILES: { label: string; matches: (alerts: readonly string[]) => boolean }[] = [
  { label: 'Total Assignment Alerts', matches: (a) => a.some((x) => ASSIGNMENT_ALERT_TYPES.some((t) => norm(t) === norm(x))) },
  { label: 'No GMO Assigned', matches: (a) => a.some((x) => norm(x) === 'no gmo') },
  { label: 'No GMS Assigned', matches: (a) => a.some((x) => norm(x) === 'no gms') },
  { label: 'No GMO and GMS Assigned', matches: (a) => a.some((x) => norm(x) === 'no gmo') && a.some((x) => norm(x) === 'no gms') },
  { label: 'No PO', matches: (a) => a.some((x) => norm(x) === 'no po') },
  { label: 'No PAO', matches: (a) => a.some((x) => norm(x) === 'no pao') },
];

export interface AssignmentAlertTile {
  label: string;
  count: number;
}

// AB#ST-001, FR-RPT-01: the tile counts over the grants of the tab (the grid filters do not change them).
export function assignmentAlertTiles(grants: readonly AssignmentAlertGrant[]): AssignmentAlertTile[] {
  return ASSIGNMENT_ALERT_TILES.map((t) => ({
    label: t.label,
    count: grants.filter((g) => t.matches(g.alerts)).length,
  }));
}

// AB#ST-001, FR-RPT-01: the rows of the grid. A row is a grant with at least one of the selected assignment alerts (the
// Alert filter is pre-set to all of them), and it must match every other filter the user set.
export function assignmentAlertRows(grants: readonly AssignmentAlertGrant[], filters: AssignmentAlertFilters): AssignmentAlertGrant[] {
  const alertWant = wanted(filters.alert).filter((a) => ASSIGNMENT_ALERT_TYPES.some((t) => norm(t) === a));
  const alertSet = alertWant.length === 0 ? ASSIGNMENT_ALERT_TYPES.map(norm) : alertWant;
  const fieldIn = (field: string, want: string[]) => want.length === 0 || want.includes(norm(field));
  const personIn = (names: string[], want: string[]) => want.length === 0 || names.some((n) => want.includes(norm(n)));
  return grants.filter((g) => {
    const alerts = g.alerts.map(norm);
    return (
      alertSet.some((a) => alerts.includes(a)) &&
      fieldIn(g.portfolio ?? '', wanted(filters.portfolio)) &&
      fieldIn(g.region, wanted(filters.region)) &&
      fieldIn(g.grantProgram, wanted(filters.grantProgram)) &&
      fieldIn(g.programOffice, wanted(filters.programOffice)) &&
      fieldIn(g.recipient, wanted(filters.recipient)) &&
      fieldIn(g.gsModule, wanted(filters.gsModule)) &&
      personIn(g.people.GMS, wanted(filters.gms)) &&
      personIn(g.people.GMO, wanted(filters.gmo)) &&
      personIn(g.people.PO, wanted(filters.po)) &&
      personIn(g.people.PAO, wanted(filters.pao))
    );
  });
}
