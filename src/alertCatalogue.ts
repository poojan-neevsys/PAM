// AB#ST-016, BR-ALR-00: the alert catalogue. Holds the alert types and their IDs (GMPA_ALERT_TYPE, GMPA_INT_ALERT_TYPE_ID_*),
// the calculated alerts that have no catalogue ID, and the current display labels and grid tags.
// Assumption: the catalogue is reference data held in code; the nightly refresh (nightlyAlertRefresh.ts) keeps its own
// demo rule codes and is not changed by this file.

// "Open SF-425 Report" was raised by an earlier version of the nightly refresh. It is not an Appian alert (BR-ALR-00), so it is no
// longer raised, and every read of GMPA_ALERT (alias a) leaves the stored rows out.
export const RETIRED_ALERT_CODE = 'SF425_OPEN';
// AB#R-27, criterion 4 (BR-ALR-00): "Closed Grant" is not an alert in the list, so its stored rows are left out of every read too
// (tags, the ALERT filters, the exports). The rows stay in the table; the nightly rule still writes them.
export const HIDDEN_ALERT_CODE = 'CLOSED_GRANT';
export const SHOWN_ALERT = `a.ALERT_TYPE_CODE NOT IN ('${RETIRED_ALERT_CODE}', '${HIDDEN_ALERT_CODE}')`;

export interface CatalogueAlertType {
  // GMPA_INT_ALERT_TYPE_ID_*: the catalogue ID (1 to 28).
  id: number;
  // The alert type name as the requirement lists it.
  name: string;
  // The current display label (after GC-2621). Equal to the name when the requirement gives no other label.
  label: string;
  // The grid tag shown on the grant and payment grids, when it differs from the label.
  gridTag: string;
}

export interface CalculatedAlertType {
  name: string;
  label: string;
}

// AB#ST-016, criterion 1: the catalogue types with IDs 1 to 28, in ID order.
export const ALERT_TYPE_CATALOGUE: readonly CatalogueAlertType[] = [
  { id: 1, name: 'No GMO', label: 'No GMO', gridTag: 'No GMO' },
  { id: 2, name: 'No GMS', label: 'No GMS', gridTag: 'No GMS' },
  { id: 3, name: 'SF-425 Delinquent', label: 'SF-425 Delinquent', gridTag: 'SF-425 Delinquent' },
  { id: 4, name: 'SF-425 Delinquent 14+ Days', label: 'SF-425 Delinquent 14+ Days', gridTag: 'SF-425 Delinquent 14+ Days' },
  { id: 5, name: 'SF-425 Review', label: 'SF-425 Review', gridTag: 'SF-425 Review' },
  { id: 6, name: 'SF-425 Review 14+ Days', label: 'SF-425 Review 14+ Days', gridTag: 'SF-425 Review 14+ Days' },
  { id: 7, name: 'UEI Exp 60 Days', label: 'UEI Expiring in 120 / 60 / 30 Days', gridTag: 'UEI Exp 60 Days' },
  { id: 8, name: 'UEI Exp 30 Days', label: 'UEI Expiring in 120 / 60 / 30 Days', gridTag: 'UEI Exp 30 Days' },
  { id: 9, name: 'UEI Expired', label: 'UEI Expired', gridTag: 'UEI Expired' },
  { id: 10, name: 'PAA Active 45+ Days', label: 'PAA Active 45+ Days', gridTag: 'PAA Active 45+ Days' },
  { id: 11, name: 'PAA Active 1+ Year', label: 'PAA Active 1+ Year', gridTag: 'PAA Active 1+ Year' },
  { id: 12, name: 'PAA Past End Date', label: 'PAA Past End Date', gridTag: 'PAA Past End Date' },
  { id: 13, name: 'PAA Open', label: 'PAA Open', gridTag: 'PAA Open' },
  { id: 14, name: 'NCC 90 Days Until Close', label: 'NCC 90 Days Until Close', gridTag: 'NCC 90 Days Until Close' },
  { id: 15, name: 'NCC 30 Days Until Close', label: 'NCC 30 Days Until Close', gridTag: 'NCC 30 Days Until Close' },
  { id: 16, name: 'NCC Past End Date', label: 'NCC Past End Date', gridTag: 'NCC Past End Date' },
  { id: 17, name: 'NCC Open', label: 'NCC Open', gridTag: 'NCC Open' },
  { id: 18, name: 'No Draw 120 Days', label: 'No Drawdown in 90 / 120 / 180 Days', gridTag: 'No Draw 120 Days' },
  { id: 19, name: 'No Draw 90 Days', label: 'No Drawdown in 90 / 120 / 180 Days', gridTag: 'No Draw 90 Days' },
  { id: 20, name: 'No Draw 180+ Days', label: 'No Drawdown in 90 / 120 / 180 Days', gridTag: 'No Draw 180+ Days' },
  { id: 21, name: 'Full Draw 120 Days', label: 'Full Drawdown in 120 Days', gridTag: 'Full Draw 120 Days' },
  { id: 22, name: 'No PO', label: 'No PO', gridTag: 'No PO' },
  { id: 23, name: 'No PAO', label: 'No PAO', gridTag: 'No PAO' },
  { id: 24, name: 'Carryover Available', label: 'Carryover Available', gridTag: 'Carryover Available' },
  { id: 25, name: 'Closeout Ready', label: 'Closeout Ready', gridTag: 'Closeout Ready' },
  { id: 26, name: 'Closeout Period', label: 'Closeout Period', gridTag: 'Closeout Period' },
  { id: 27, name: 'Closeout Past Due', label: 'Closeout Past Due', gridTag: 'Closeout Past Due' },
  { id: 28, name: 'UEI Exp 120 Days', label: 'UEI Expiring in 120 / 60 / 30 Days', gridTag: 'UEI Exp 120 Days' },
];

// AB#ST-016, criterion 2: alerts calculated by PAM in addition to the catalogue types (no catalogue ID).
export const CALCULATED_ALERT_TYPES: readonly CalculatedAlertType[] = [
  { name: 'New Recipient', label: 'New Recipient' },
  { name: 'UEI Registration Missing', label: 'UEI Registration Missing' },
  { name: 'PmtReq Needs Routing', label: 'PmtReq Needs Routing' },
  { name: 'PmtReq Overdue', label: 'PmtReq Overdue' },
  { name: 'PmtReq Due Soon', label: 'PmtReq Due Soon' },
  { name: 'PmtReq Pending', label: 'PmtReq Pending' },
];

// AB#R-26, criteria 1 and 3 (BR-ALR-50 to 54 and 60): the recipient alerts, the only alerts the Recipients grid shows (its Alerts column,
// its ALERT filter, its search and its export). In the BR-ALR-01 display order. Grant alerts (SF-425, No GMS, Closed Grant, ...) are left out.
export const RECIPIENT_GRID_ALERTS: readonly string[] = [
  'New Recipient',
  'UEI Expired',
  'UEI Exp 30 Days',
  'UEI Exp 60 Days',
  'UEI Exp 120 Days',
  'UEI Registration Missing',
];

// AB#ST-016, criterion 1: the catalogue type with the given ID, or undefined when the ID is not in the catalogue.
export function alertTypeById(id: number): CatalogueAlertType | undefined {
  return ALERT_TYPE_CATALOGUE.find((t) => t.id === id);
}

// AB#ST-016, criterion 3: the current display label of an alert named in the catalogue or calculated by PAM.
// Returns the name unchanged when it is not a known alert.
export function alertDisplayLabel(name: string): string {
  const catalogue = ALERT_TYPE_CATALOGUE.find((t) => t.name === name);
  if (catalogue) return catalogue.label;
  const calculated = CALCULATED_ALERT_TYPES.find((t) => t.name === name);
  return calculated ? calculated.label : name;
}

// AB#ST-016, criterion 3: the grid tag of a catalogue alert (the name when the grid shows the name).
export function alertGridTag(name: string): string {
  const catalogue = ALERT_TYPE_CATALOGUE.find((t) => t.name === name);
  return catalogue ? catalogue.gridTag : name;
}

// AB#ST-001, criterion 1 (Appian Alert Metrics, G-MGT-09): the Sub-Category display name of each alert type, as the Alert Metrics
// Sub-Category list shows it. Alert types not listed here keep their name.
// Assumption: "Closeout Period" is shown as "Closeout Available" and "UEI Exp 120 Days" as "UEI Expiring in 120 Days".
const ALERT_SUB_CATEGORY: Readonly<Record<string, string>> = {
  'UEI Exp 60 Days': 'UEI Expiring in 60 Days',
  'UEI Exp 30 Days': 'UEI Expiring in 30 Days',
  'UEI Exp 120 Days': 'UEI Expiring in 120 Days',
  'Full Draw 120 Days': 'Full Drawdown in 120 Days',
  'Closeout Period': 'Closeout Available',
};

// AB#ST-001, criterion 4 (G-MGT-09): the Sub-Category display name of an alert named in the catalogue or calculated by PAM.
export function alertSubCategory(name: string): string {
  return ALERT_SUB_CATEGORY[name] ?? name;
}

// AB#ST-001, criterion 1 (G-MGT-08): the Category (alert group) of an alert. NCC and PAA alerts belong to an application-level
// group and to the grant-level group "Grants - Application Alerts" (see alertCategories).
// Assumption: the grant groups are Drawdown, Closeout, SF-425, UEI and Assignment (No GMO, No GMS, No PO, No PAO) by alert type.
export function alertCategories(name: string): string[] {
  if (/^NCC /.test(name)) return ['Application Alerts - NCC', 'Grants - Application Alerts'];
  if (/^PAA /.test(name)) return ['Application Alerts - PAA', 'Grants - Application Alerts'];
  if (/^No (GMO|GMS|PO|PAO)$/.test(name)) return ['Grants - Assignment Alerts'];
  if (/^(No Draw|Full Draw)/.test(name)) return ['Grants - Drawdown Alerts'];
  if (name === 'Carryover Available') return ['Grants - Carryover Alerts'];
  if (/^Closeout /.test(name)) return ['Grants - Closeout Alerts'];
  if (/^SF-425 /.test(name)) return ['Grants - SF-425 Alerts'];
  if (/^UEI /.test(name)) return ['Grants - UEI Alerts'];
  if (name === 'New Recipient') return ['Recipient Alerts'];
  if (/^PmtReq /.test(name)) return ['Payment Requests'];
  return [name];
}

// AB#ST-024, criterion 2 (BR-ALR-33): the SF-425 report tiles. Each tile counts the same alert as its equivalent:
// Submissions Overdue = Delinquent, Submissions Overdue 14+ Days = Delinquent 14+ Days, Approvals Overdue = Review,
// Approvals Overdue 14+ Days = Review 14+ Days.
export const SF425_REPORT_TILES: readonly { tile: string; alert: string }[] = [
  { tile: 'Submissions Overdue', alert: 'SF-425 Delinquent' },
  { tile: 'Submissions Overdue 14+ Days', alert: 'SF-425 Delinquent 14+ Days' },
  { tile: 'Approvals Overdue', alert: 'SF-425 Review' },
  { tile: 'Approvals Overdue 14+ Days', alert: 'SF-425 Review 14+ Days' },
];

// AB#ST-024, criterion 2: the alert name a SF-425 report tile counts, or undefined when the name is not a report tile.
export function sf425TileAlert(tile: string): string | undefined {
  return SF425_REPORT_TILES.find((t) => t.tile === tile)?.alert;
}

// AB#ST-024, criterion 2: the count of each SF-425 report tile. Each tile counts the active alerts whose name is the alert
// that tile is mapped to (sf425TileAlert), so a tile and its equivalent alert always show the same number.
// activeAlertNames holds one alert name per active alert.
export function sf425ReportTileCounts(activeAlertNames: readonly string[]): { tile: string; count: number }[] {
  return SF425_REPORT_TILES.map(({ tile }) => {
    const alert = sf425TileAlert(tile);
    return { tile, count: activeAlertNames.filter((name) => name === alert).length };
  });
}
