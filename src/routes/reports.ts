import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReportsLandingPage } from '../ReportsPage';
import { NotesReport } from '../NotesReport';
import type { NoteRow } from '../NotesReport';
import { filterNoteRows, noteFilterOptions, noteFiltersFrom } from '../noteFilters';
import { readAlertMetricRows } from '../alertMetrics';
import { AssignmentAlertsReport } from '../AssignmentAlertsReport';
import { ASSIGNMENT_ALERT_TYPES, assignmentAlertRows, assignmentAlertTiles, assignmentAlertsOf, parseAssignmentAlertTab, programOfficeText } from '../assignmentAlerts';
import { stateName } from '../GrantDetailRightRail';
import type { AssignmentAlertFilters, AssignmentAlertGrant, AssignmentAlertTab } from '../assignmentAlerts';
import { CarryoverAlertsReport } from '../CarryoverAlertsReport';
import { CARRYOVER_ALERT, carryoverAlertRows, carryoverFiltersFrom, carryoverTile, carryoverTotals, filterCarryoverRows } from '../carryoverAlerts';
import { CloseoutAlertsReport } from '../CloseoutAlertsReport';
import { CLOSEOUT_TILES, closeoutAlertRows, closeoutFiltersFrom, closeoutTiles, filterCloseoutRows } from '../closeoutAlerts';
import type { CloseoutAlertRow, CloseoutFilters } from '../closeoutAlerts';
import { DrawdownAlertsReport } from '../DrawdownAlertsReport';
import { DRAWDOWN_ALERTS, drawdownAlertRows, drawdownFiltersFrom, drawdownTiles, filterDrawdownRows, parseDrawdownTab } from '../drawdownAlerts';
import type { DrawdownAlertFilters, DrawdownTab } from '../drawdownAlerts';
import { AmendmentAlertsReport } from '../AmendmentAlertsReport';
import { PAA_ALERT_TYPES, PAA_DEFAULT_ALERTS, PAA_SUBSTATUSES, amendmentAlertRows, amendmentTiles, filterAmendmentRows, paaAlertBreakdown, paaSubstatusBreakdown, parseAmendmentTab } from '../amendmentAlerts';
import { isClosedGrantStatus } from '../postAwardAmendments';
import type { AmendmentAlertFilters, AmendmentTab } from '../amendmentAlerts';
import { NccAlertsReport } from '../NccAlertsReport';
import { NCC_ALERT_TYPES, NCC_DEFAULT_ALERTS, NCC_SUBSTATUSES, filterNccAlertRows, nccAlertBreakdown, nccAlertRows, nccAlertTiles, nccSubstatusBreakdown, parseNccAlertTab } from '../nccAlerts';
import type { NccAlertFilters, NccAlertTab } from '../nccAlerts';
import { Sf425AlertsReport } from '../Sf425AlertsReport';
import { SF425_DEFAULT_ALERTS, filterSf425AlertRows, parseSf425AlertsTab, sf425AlertRows, sf425AlertTiles, sf425DelinquencyTrend, sf425FilterOptions, sf425StatusBreakdown, sf425TrendRange } from '../sf425Alerts';
import type { Sf425AlertFilters, Sf425AlertsTab } from '../sf425Alerts';
import { RecipientAlertsReport } from '../RecipientAlertsReport';
import { UEI_ALERT_TYPES, parseRecipientAlertsView, ueiAlertView } from '../recipientAlerts';
import type { RecipientAlertsView, UeiAlertRow } from '../recipientAlerts';
import { trendDaysFor } from '../metricTrends';
import { formatDisplayPeriod, htmlToPlainText } from '../displayFormat';
import { PaymentRequestAlertsReport } from '../PaymentRequestAlertsReportView';
import { PR_ALERT_DECISIONS, PR_DEFAULT_ALERTS, dateFilterValue, filterPaymentRequestAlertRows, parsePaymentRequestAlertsTab, paymentRequestAlertRows, paymentRequestAlertTabRows, paymentRequestAlertTiles, paymentRequestDecisionBreakdown, paymentRequestStatusBreakdown } from '../paymentRequestAlertsReport';
import type { PaymentRequestAlertFilters, PaymentRequestAlertRow, PaymentRequestAlertsTab } from '../paymentRequestAlertsReport';
import { formatEtDateTime } from '../PaymentRequestsQueue';
import type { ChartItem } from '../AlertCharts';
import type { ContactStore, RecipientGridGrant } from '../contactStore';
import type { GrantNoteRow } from '../stores/grants';
import { easternToday } from '../stores/sf425';
import { isAssignmentEditEnabled } from '../featureFlags';
import { REPORT_MENU_ITEMS, htmlPage } from '../layout';
import { defaultPageSize, gridPaging } from '../Pager';
import { currentGroups, currentUser } from './access';
import { NEXT, RouteContext, distinctSorted, exportTooLargePage, multiParam, sendWorkbook, textOrDash } from './context';
import { grantAlertsByGrant, reportFilterLists } from './grantHelpers';
import { REFERENCE_LIST, readReferenceList } from '../configTables';
import { recipientGridFiltersFrom } from './recipients';
import { REPORT_GRIDS, reportBackHref, reportExportHref, reportKeywordFrom, reportRowMatches, reportSavedFilterGridId, reportSavedHref } from '../reportGrid';
import type { ReportGrid } from '../reportGrid';
import type { ReportControls } from '../ReportGridControls';
import { readExportMaxRows } from '../xlsxExport';
import type { XlsxCell } from '../xlsxExport';
import { EMPTY_VALUE } from '../emptyValue';
import { recordUserActivity } from '../userActivity';
import { formatUsd } from '../financialSummary';
import type { CarryoverAlertRow } from '../carryoverAlerts';
import type { DrawdownAlertRow } from '../drawdownAlerts';
import type { AmendmentAlertRow } from '../amendmentAlerts';
import type { NccAlertRow } from '../nccAlerts';
import type { Sf425AlertRow } from '../sf425Alerts';
import { linkedFilterOptions } from '../linkedFilters';
import type { LinkedRowValue } from '../linkedFilters';

// AB#ST-001, FR-RPT-01: the Assignment Alerts filters of a request (repeated parameters, see multiParam). The Alert filter is
// pre-set to the report's alerts when the request has no Alert parameter (or only blank ones).
function assignmentAlertFiltersFrom(p: URLSearchParams): AssignmentAlertFilters {
  const alert = multiParam(p, 'alert');
  return {
    portfolio: multiParam(p, 'portfolio'),
    region: multiParam(p, 'region'),
    grantProgram: multiParam(p, 'grantProgram'),
    programOffice: multiParam(p, 'programOffice'),
    recipient: multiParam(p, 'recipient'),
    gsModule: multiParam(p, 'gsModule'),
    gms: multiParam(p, 'gms'),
    gmo: multiParam(p, 'gmo'),
    po: multiParam(p, 'po'),
    pao: multiParam(p, 'pao'),
    alert: alert.length > 0 ? alert : [...ASSIGNMENT_ALERT_TYPES],
  };
}

// AB#ST-001, FR-RPT-01: the choices of each Assignment Alerts filter, from the grants of the tab.
// AB#PAM-11, criteria 2, 4 (AC2, AC4): Region, Grant Program, Program Office, GMM/MGM and Alert come from the reference lists.
function assignmentAlertOptions(grants: AssignmentAlertGrant[], lists: ReturnType<typeof reportFilterLists>): Record<string, string[]> {
  const values = (pick: (g: AssignmentAlertGrant) => string[]) => distinctSorted(grants.flatMap(pick));
  return {
    portfolio: lists.portfolio,
    region: lists.region,
    grantProgram: lists.grantProgram,
    programOffice: lists.programOffice,
    recipient: values((g) => [g.recipient]),
    gsModule: lists.gsModule,
    gms: values((g) => g.people.GMS),
    gmo: values((g) => g.people.GMO),
    po: values((g) => g.people.PO),
    pao: values((g) => g.people.PAO),
    alert: lists.alert,
  };
}

// AB#PAM-14, G-RPT-34 (AC3-AC4): the choices of each Drawdown filter box. Portfolio, Region, Grant Program, Program Office, GMM/MGM
// and Alert come from the reference lists; Recipient, GMS, GMO, PO and PAO come from the rows.
function drawdownOptions(rows: DrawdownAlertRow[], lists: ReturnType<typeof reportFilterLists>): Record<string, string[]> {
  const values = (pick: (r: DrawdownAlertRow) => string[]) => distinctSorted(rows.flatMap(pick));
  return {
    portfolio: lists.portfolio,
    region: lists.region,
    grantProgram: lists.grantProgram,
    programOffice: lists.programOffice,
    recipient: values((r) => [r.recipient]),
    gsModule: lists.gsModule,
    gms: values((r) => r.people.GMS),
    gmo: values((r) => r.people.GMO),
    po: values((r) => r.people.PO),
    pao: values((r) => r.people.PAO),
    alert: lists.alert,
  };
}

// AB#ST-024, FR-REC-02: the choices of each Recipients grid filter, from every grant (closed grants included).
function recipientGridOptions(grants: RecipientGridGrant[]): Record<string, string[]> {
  const values = (pick: (g: RecipientGridGrant) => string[]) => distinctSorted(grants.flatMap(pick));
  return {
    portfolio: values((g) => [g.portfolio]),
    region: values((g) => [g.region]),
    grantProgram: values((g) => [g.grantProgram]),
    programOffice: values((g) => [g.programOffice]),
    recipientState: values((g) => [g.recipientState]),
    businessType: values((g) => [g.businessType]),
    alert: values((g) => g.alerts),
  };
}

// AB#PAM-11, criteria 2, 4 (AC2, AC4): the SF-425 report's choices that come from the reference lists (the other choices are the rows').
function sf425ReferenceOptions(store: ContactStore): Record<string, string[]> {
  const lists = reportFilterLists(store);
  return {
    portfolio: lists.portfolio,
    region: lists.region,
    grantProgram: lists.grantProgram,
    programOffice: lists.programOffice,
    gsModule: lists.gsModule,
    alert: lists.alert,
  };
}

type SignedInUser = ReturnType<typeof currentUser>;

// AB#PAM-10, FR-FLT-02 / FR-FLT-03 / FR-GRID-01 / FR-EXP-01: the shared grid controls of one report request: the keyword, the Export
// link, the user's saved filters of this report (each applies its filter), the result of a save and the Save Filters As… dialog.
function reportControls(store: ContactStore, user: SignedInUser, grid: ReportGrid, url: URL): ReportControls {
  const p = url.searchParams;
  const saveState = p.get('saved') === '1' ? 'saved' : p.get('saveError') === '1' ? 'saveError' : p.get('saveError') === 'duplicate' ? 'duplicate' : undefined;
  const returnTo = reportBackHref(url);
  return {
    keyword: reportKeywordFrom(p),
    exportHref: reportExportHref(url),
    returnTo,
    savedFilters: user === undefined
      ? []
      : store.listReportSavedFilters(user.email, reportSavedFilterGridId(grid)).map((f) => ({
        id: f.id,
        name: f.name,
        href: reportSavedHref(grid.path, f.values, f.keyword),
        isDefault: f.isDefault,
      })),
    saveState,
    saveOpen: p.get('saveFilter') === '1',
    saveAsHref: `${returnTo}${returnTo.includes('?') ? '&' : '?'}saveFilter=1`,
  };
}

// AB#PAM-10, FR-FLT-03: a report opened with no filters in its link goes to the user's default saved filter of that report (when one
// is set and has values). Returns the link to go to, or undefined when the page is shown as it is.
function reportDefaultHref(store: ContactStore, user: SignedInUser, grid: ReportGrid, url: URL): string | undefined {
  if (user === undefined || url.search !== '') return undefined;
  const fallback = store.listReportSavedFilters(user.email, reportSavedFilterGridId(grid)).find((f) => f.isDefault);
  if (fallback === undefined) return undefined;
  const href = reportSavedHref(grid.path, fallback.values, fallback.keyword);
  return href === grid.path ? undefined : href;
}

// AB#PAM-10, FR-EXP-01 (criteria 1-4, 6): the Excel export of a report. The rows are the ones the grid filters to (search, filters and
// tab), before paging. A larger result than pam.export.maxRows is not exported; the export is recorded as a user activity event.
function sendReportExport<T>(
  ctx: RouteContext,
  grid: ReportGrid,
  headers: string[],
  rows: T[],
  cells: (row: T) => XlsxCell[]
): unknown {
  const user = currentUser(ctx.req);
  if (!user) return ctx.send(401, 'Sign in required.');
  const maxRows = readExportMaxRows();
  if (rows.length > maxRows) return ctx.send(422, exportTooLargePage(maxRows, reportBackHref(ctx.url)));
  recordUserActivity(ctx.store.path, 'export', `${grid.name}: ${rows.length} rows (Excel)`, user.email);
  sendWorkbook(ctx.res, grid.name, [headers, ...rows.map(cells)]);
  return undefined;
}

// AB#PAM-10, FR-EXP-01: the columns of each report, as the screen shows them. The same cells are the text the keyword search matches.
// AB#R-58 (layout), criterion 2: the columns in the order of the screen (the Action column is not exported).
const ASSIGNMENT_HEADERS = ['FAIN', 'Alerts', 'Recipient', 'Grant Program', 'Program Office', 'GMM/MGM', 'State/Territory', 'GMS', 'GMO', 'PO', 'PAO'];
function assignmentCells(g: AssignmentAlertGrant): XlsxCell[] {
  return [
    textOrDash(g.fain), textOrDash(g.alerts.join(', ')), textOrDash(g.recipient), textOrDash(g.grantProgram ?? undefined),
    textOrDash(programOfficeText(g.programOffice)), textOrDash(g.gsModule ?? undefined), textOrDash(g.recipientState),
    textOrDash(g.people.GMS.join(', ')), textOrDash(g.people.GMO.join(', ')), textOrDash(g.people.PO.join(', ')), textOrDash(g.people.PAO.join(', ')),
  ];
}

const DRAWDOWN_HEADERS = ['Document Number', 'Alerts', 'FAIN', 'Recipient', 'Obligation Period', 'GMS', 'GMO', 'PO', 'PAO'];
function drawdownCells(r: DrawdownAlertRow): XlsxCell[] {
  // AB#PAM-14, G-RPT-11 (AC10): the period as M/D/YYYY-M/D/YYYY, the same as the screen.
  const period = formatDisplayPeriod(r.obligationStart, r.obligationEnd);
  return [
    textOrDash(r.documentNumber ?? undefined), textOrDash(r.alerts.join(', ')), textOrDash(r.fain), textOrDash(r.recipient), textOrDash(period),
    textOrDash(r.people.GMS.join(', ')), textOrDash(r.people.GMO.join(', ')), textOrDash(r.people.PO.join(', ')), textOrDash(r.people.PAO.join(', ')),
  ];
}

const SF425_HEADERS = [
  'Document Number', 'Alerts', 'FAIN', 'Recipient', 'Reporting Period', 'Reporting Frequency', 'Report Status', 'GMS', 'GMO', 'PO', 'PAO',
];
function sf425Cells(r: Sf425AlertRow): XlsxCell[] {
  return [
    textOrDash(r.documentNumber), textOrDash(r.alerts.join(', ')), textOrDash(r.fain), textOrDash(r.recipient), textOrDash(r.reportingPeriod ?? undefined),
    textOrDash(r.reportingFrequency.toUpperCase()), textOrDash(r.reportStatus.toUpperCase()),
    textOrDash(r.people.GMS.join(', ')), textOrDash(r.people.GMO.join(', ')), textOrDash(r.people.PO.join(', ')), textOrDash(r.people.PAO.join(', ')),
  ];
}

// The NCC Status column is shown on the All tab only (AB#ST-007, criterion 3), so the export has it on that tab only.
const NCC_HEADERS = (allTab: boolean): string[] => [
  'Application Number', 'Alerts', 'FAIN', 'Recipient', 'Date Received', 'Days Since Received', 'Substatus',
  ...(allTab ? ['Status'] : []), 'GMS', 'GMO', 'PO', 'PAO',
];
function nccCells(r: NccAlertRow, allTab: boolean): XlsxCell[] {
  return [
    textOrDash(r.applicationNumber ?? undefined), textOrDash(r.alerts.join(', ')), textOrDash(r.fain), textOrDash(r.recipient), textOrDash(r.dateReceived ?? undefined),
    r.daysSinceReceived === null ? EMPTY_VALUE : String(r.daysSinceReceived), textOrDash(r.substatus ?? undefined),
    ...(allTab ? [textOrDash(r.status ?? undefined)] : []),
    textOrDash(r.people.GMS.join(', ')), textOrDash(r.people.GMO.join(', ')), textOrDash(r.people.PO.join(', ')), textOrDash(r.people.PAO.join(', ')),
  ];
}

// AB#PAM-14, G-RPT-20 (AC1): the grid's column order (PAA Type before Recipient).
const AMENDMENT_HEADERS = [
  'Application Number', 'Alerts', 'FAIN', 'PAA Type', 'Recipient', 'Date Received', 'Days Since Received', 'Substatus', 'GMS', 'GMO', 'PO', 'PAO',
];
function amendmentCells(r: AmendmentAlertRow): XlsxCell[] {
  return [
    textOrDash(r.applicationNumber ?? undefined), textOrDash(r.alerts.join(', ')), textOrDash(r.fain), textOrDash(r.paaType ?? undefined), textOrDash(r.recipient),
    textOrDash(r.dateReceived ?? undefined), r.daysSinceReceived === null ? EMPTY_VALUE : String(r.daysSinceReceived), textOrDash(r.substatus ?? undefined),
    textOrDash(r.people.GMS.join(', ')), textOrDash(r.people.GMO.join(', ')), textOrDash(r.people.PO.join(', ')), textOrDash(r.people.PAO.join(', ')),
  ];
}

const UEI_HEADERS = ['Recipient', 'Alert', 'Active Grants', 'UEI', 'Expiration Date', 'Days from Expiration'];
function ueiCells(r: UeiAlertRow): XlsxCell[] {
  return [
    textOrDash(r.recipient), textOrDash(r.alert), String(r.activeGrants), textOrDash(r.uei ?? undefined),
    textOrDash(r.expirationDate ?? undefined), String(r.daysFromExpiration),
  ];
}

// The Payment Request columns of the tab: the Decision columns are on the All (archive) tab only, as on the screen.
const PAYMENT_HEADERS = (archive: boolean): string[] => [
  'Request ID', 'Alerts', 'FAIN', 'Recipient', 'Received Date', 'Due Date', 'Owner(s)',
  ...(archive ? ['Decision', 'Decision By', 'Decision On'] : []),
];
function paymentCells(r: PaymentRequestAlertRow, archive: boolean): XlsxCell[] {
  return [
    textOrDash(r.requestId ?? undefined), textOrDash(([] as string[]).concat(r.alerts).join(', ')),
    textOrDash(r.fains.join(', ')), textOrDash(r.recipients.join(', ')),
    textOrDash(formatEtDateTime(r.receivedDate)), textOrDash(formatEtDateTime(r.dueDate)), textOrDash(r.owners ?? undefined),
    ...(archive
      ? [textOrDash(r.decision ?? undefined), textOrDash(r.decisionBy ?? undefined), textOrDash(formatEtDateTime(r.decisionOn))]
      : []),
  ];
}

const NOTES_HEADERS = ['FAIN', 'Recipient', 'Notes', 'Note Created By', 'Note Created On', 'Task Status', 'GMS', 'GMO', 'PO', 'PAO'];
function noteCells(r: NoteRow): XlsxCell[] {
  // The note text is plain text in the export too, never the stored HTML.
  const note = [r.tag, r.type, r.date, htmlToPlainText(r.text), r.taskDue === null || r.taskDue.trim() === '' ? '' : `Task Due: ${r.taskDue}`]
    .filter((v) => v.trim() !== '')
    .join(' ');
  return [
    textOrDash(r.fain), textOrDash(r.recipient), textOrDash(note), textOrDash(r.createdBy), textOrDash(r.createdOn),
    textOrDash(r.taskStatus), textOrDash(r.gms), textOrDash(r.gmo), textOrDash(r.po), textOrDash(r.pao),
  ];
}

// AB#PAM-10, FR-RPT-01: a note as the Notes grid shows it. The days are M/D/YYYY.
function noteRowFrom(n: GrantNoteRow): NoteRow {
  const dayOf = (v: string): string => {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(v.trim());
    return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : '';
  };
  const day = dayOf(n.createdAt);
  return {
    fain: n.fain,
    recipient: n.recipient,
    tag: n.tag,
    type: n.type,
    date: day,
    text: n.text,
    taskDue: dayOf(n.taskDue) || null,
    createdBy: n.createdBy,
    createdOn: day,
    taskStatus: n.taskStatus,
    gms: n.people.GMS.join(', '),
    gmo: n.people.GMO.join(', '),
    po: n.people.PO.join(', '),
    pao: n.people.PAO.join(', '),
  };
}

const CARRYOVER_HEADERS = [
  'FAIN', 'Recipient', 'Project Period', 'Days Until Project Period End Date', 'Remaining Amount', 'Status', 'GMS', 'GMO', 'PO', 'PAO',
];
function carryoverCells(r: CarryoverAlertRow): XlsxCell[] {
  // AB#PAM-14, G-RPT-11 (AC10): the period as M/D/YYYY-M/D/YYYY, the same as the screen.
  const period = formatDisplayPeriod(r.projectPeriodStart, r.projectPeriodEnd);
  return [
    textOrDash(r.fain), textOrDash(r.recipient), textOrDash(period),
    r.daysUntilEnd === null ? EMPTY_VALUE : String(r.daysUntilEnd), textOrDash(formatUsd(r.remaining)), textOrDash(r.status ?? undefined),
    textOrDash(r.people.GMS.join(', ')), textOrDash(r.people.GMO.join(', ')), textOrDash(r.people.PO.join(', ')), textOrDash(r.people.PAO.join(', ')),
  ];
}

// AB#PAM-14, U-11.1 (AC7), G-RPT-32: the Closeout columns, as the screen shows them (the Export holds the same rows and columns).
const CLOSEOUT_HEADERS = [
  'FAIN', 'Alerts', 'Recipient', 'Budget Period', 'Project Period', 'Days Until Project Period End Date', 'Status', 'GMS', 'GMO', 'PO', 'PAO',
];
function closeoutCells(r: CloseoutAlertRow): XlsxCell[] {
  return [
    textOrDash(r.fain), textOrDash(r.alerts.join(', ')), textOrDash(r.recipient),
    textOrDash(formatDisplayPeriod(r.budgetPeriodStart, r.budgetPeriodEnd)),
    textOrDash(formatDisplayPeriod(r.projectPeriodStart, r.projectPeriodEnd)),
    r.daysUntilEnd === null ? EMPTY_VALUE : String(r.daysUntilEnd), textOrDash(r.status.trim().toUpperCase()),
    textOrDash(r.people.GMS.join(', ')), textOrDash(r.people.GMO.join(', ')), textOrDash(r.people.PO.join(', ')), textOrDash(r.people.PAO.join(', ')),
  ];
}

// AB#PAM-14, U-11.1 (AC6): the choices of each Closeout filter box: Portfolio, Region, Grant Program, Program Office and GMM/MGM from the
// reference lists; the others from the rows; the ALERT box lists the three closeout alerts.
function closeoutOptions(rows: CloseoutAlertRow[], lists: ReturnType<typeof reportFilterLists>): Record<string, string[]> {
  const values = (pick: (r: CloseoutAlertRow) => string[]) => distinctSorted(rows.flatMap(pick));
  return {
    portfolio: lists.portfolio,
    region: lists.region,
    grantProgram: lists.grantProgram,
    programOffice: lists.programOffice,
    recipient: values((r) => [r.recipient]),
    gsModule: lists.gsModule,
    gms: values((r) => r.people.GMS),
    gmo: values((r) => r.people.GMO),
    po: values((r) => r.people.PO),
    pao: values((r) => r.people.PAO),
    alert: CLOSEOUT_TILES.map((t) => t.alert),
  };
}

// AB#pam-24 R-91: a row's value for one filter key. People keys read the row's people; a key with no field of its own reads the
// plural field (alerts, recipients) of the row.
const PEOPLE_FILTER_KEYS: Record<string, 'GMS' | 'GMO' | 'PO' | 'PAO'> = { gms: 'GMS', gmo: 'GMO', po: 'PO', pao: 'PAO' };
const PLURAL_FILTER_FIELDS: Record<string, string> = { alert: 'alerts', recipient: 'recipients' };
function linkedRowValue(row: object, key: string): LinkedRowValue {
  const person = PEOPLE_FILTER_KEYS[key];
  const people = (row as { people?: Record<string, string[]> }).people;
  if (person !== undefined && people !== undefined) return people[person];
  const fields = row as Record<string, unknown>;
  const field = fields[key] !== undefined ? key : (PLURAL_FILTER_FIELDS[key] ?? key);
  const value = fields[field];
  return typeof value === 'string' || Array.isArray(value) ? (value as LinkedRowValue) : undefined;
}

// AB#pam-24 R-91, AC1-AC3: the choices of a report's filter boxes are linked. Every array-valued filter (the preset ALERT values
// included) limits the other boxes to values on rows that match it; a box's own picks do not limit its list and always stay in it.
// The rows are read once per page here; `base` is the report's own choices (the list when nothing else is picked).
// AB#pam-24 R-91, criterion 1: the same filter keys with no picks (each list empty), to read the rows of a tab only.
function clearedFilters<F extends object>(filters: F): F {
  return Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, Array.isArray(value) ? [] : ''])) as F;
}

// The return type is the type of `base`, so each report's options keep the shape its view expects.
function linkedChoices<R extends object, B extends Record<string, string[]>>(rows: readonly R[], filters: object, base: B): B {
  // Every filter box of the base takes part, so a box with no pick still narrows by the picks of the others.
  const picked: Record<string, string[]> = {};
  for (const key of Object.keys(base)) picked[key] = [];
  for (const [key, value] of Object.entries(filters)) {
    if (Array.isArray(value)) picked[key] = value as string[];
    // AB#pam-24 R-91: a single-value box (the Carryover boxes) is picked when it has a value.
    else if (typeof value === 'string' && value !== '' && key in base) picked[key] = [value];
  }
  return { ...base, ...linkedFilterOptions(rows, picked, linkedRowValue, undefined, base) } as B;
}

export async function reportRoutes(ctx: RouteContext): Promise<unknown> {
  const { req, url, send, store } = ctx;
  // AB#ST-028, criterion 1 (PERM-25): Reports (read-only). Every SF-425 report of every grant is listed, with no
  // row-level restriction by portfolio or assignment. The group check is in ALL_USERS_PAGES (ALL_USERS).
  // AB#P-01, criterion 3 (FR-GRID-03): the Reports page pages its rows in SQL (LIMIT and OFFSET) and shows the total count.
  // AB#PAM-12, criterion 3 (FR-RPT): the Reports landing page lists every report (name, description and link) from REPORT_MENU_ITEMS.
  // No report is run and no table is read here, so the page loads fast at production volume.
  if (req.method === 'GET' && url.pathname === '/reports') {
    const page = renderToStaticMarkup(createElement(ReportsLandingPage, { items: REPORT_MENU_ITEMS }));
    return send(200, htmlPage('Reports', page, '/reports'));
  }

  // AB#ST-001, FR-RPT-01 (criteria 1-5): the Assignment Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Active tab = grants not CLOSED (the grid's default statuses); All tab = every grant. Rows are the grants with an
  // assignment alert; the tiles count the grants of the tab. Edit Assignment is a link to the FR-ASG-01 page.
  if (req.method === 'GET' && url.pathname === '/reports/assignment-alerts') {
    // AB#PAM-10, FR-FLT-03: the default saved filter applies when the report is opened with no filters.
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.assignment, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const tab: AssignmentAlertTab = parseAssignmentAlertTab(url.searchParams.get('tab'));
    const alertsByGrant = grantAlertsByGrant(store);
    const portfolios = store.grantPortfolios();
    const recipientStates = store.grantRecipientStates();
    // An explicit empty status (status: []) keeps every status, closed grants included (the All tab).
    // AB#R-58 (layout), AC3: the Alerts column holds only the four assignment alerts; the tile counts are unchanged (they test those four).
    const scope: AssignmentAlertGrant[] = store
      .listGrants(tab === 'all' ? { status: [] } : {})
      .map((g) => ({
        ...g,
        alerts: assignmentAlertsOf(alertsByGrant.get(g.id) ?? []),
        portfolio: portfolios[g.id] ?? '',
        recipientState: stateName(recipientStates.get(g.id) ?? ''),
      }));
    const filters = assignmentAlertFiltersFrom(url.searchParams);
    // AB#PAM-10, FR-GRID-01 / FR-EXP-01: the keyword search narrows the rows; the export holds the same rows (before paging).
    const keyword = reportKeywordFrom(url.searchParams);
    const rows = assignmentAlertRows(scope, filters).filter((g) => reportRowMatches(assignmentCells(g), keyword));
    if (url.searchParams.get('export') === '1') return sendReportExport(ctx, REPORT_GRIDS.assignment, ASSIGNMENT_HEADERS, rows, assignmentCells);
    // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const tabBase = new URLSearchParams(url.searchParams);
    tabBase.delete('tab');
    tabBase.delete('page');
    tabBase.delete('size');
    const tabHref = (t: AssignmentAlertTab) => {
      const p = new URLSearchParams(tabBase);
      p.set('tab', t);
      return `${url.pathname}?${p.toString()}`;
    };
    const page = renderToStaticMarkup(
      createElement(AssignmentAlertsReport, {
        rows,
        tiles: assignmentAlertTiles(scope),
        tab,
        tabHref,
        filters,
        options: linkedChoices(scope, filters, assignmentAlertOptions(scope, reportFilterLists(store))),
        paging,
        path: url.pathname,
        // AB#FIX-07, criterion 1: the Edit Assignment action is shown only while pam.feature.assignmentEdit is on.
        editAssignmentEnabled: isAssignmentEditEnabled(),
        controls: reportControls(store, user, REPORT_GRIDS.assignment, url),
        // AB#R-58 (layout): the base of the "% of Active Grants" line (grants not CLOSED, the default grid statuses).
        activeGrantCount: store.listGrants({}).length,
      })
    );
    return send(200, htmlPage('Assignments', page, '/reports/assignment-alerts'));
  }

  // AB#ST-003, criteria 1-2 (FR-RPT-02, BR-ALR-20): the Carryover Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Rows are the not-closed grants with the Carryover Available alert; the tile and totals are over those rows.
  if (req.method === 'GET' && url.pathname === '/reports/carryover-alerts') {
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.carryover, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const today = new Date().toISOString().slice(0, 10);
    // The grants with the alert, with all their alerts and Financial Summary lines (one read each).
    const carryoverAlerts = store.listActiveGrantAlerts({ names: [CARRYOVER_ALERT] });
    const grantIds = carryoverAlerts.map((a) => a.grantId);
    const lines = store.financialLinesByGrant(grantIds);
    const allRows = carryoverAlertRows(
      store.listGrants({}),
      grantAlertsByGrant(store, { grantIds }),
      (grantId) => lines.get(grantId) ?? [],
      today,
      store.grantPortfolios()
    );
    // AB#PAM-10, FR-FLT-01 (AC2, AC3): the filter boxes narrow the rows, then the keyword search; the export holds the same rows (before paging).
    const filters = carryoverFiltersFrom(url.searchParams);
    const keyword = reportKeywordFrom(url.searchParams);
    const rows = filterCarryoverRows(allRows, filters).filter((r) => reportRowMatches(carryoverCells(r), keyword));
    if (url.searchParams.get('export') === '1') return sendReportExport(ctx, REPORT_GRIDS.carryover, CARRYOVER_HEADERS, rows, carryoverCells);
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const page = renderToStaticMarkup(
      createElement(CarryoverAlertsReport, {
        rows,
        // AB#pam-24 R-91, AC1-AC3: the choices of each Carryover box, linked to the picks of the other boxes; the base is the rows' values.
        options: linkedChoices(allRows, filters, {
          portfolio: distinctSorted(allRows.map((r) => r.portfolio)),
          region: distinctSorted(allRows.map((r) => r.region)),
          grantProgram: distinctSorted(allRows.map((r) => r.grantProgram)),
          programOffice: distinctSorted(allRows.map((r) => r.programOffice)),
          recipient: distinctSorted(allRows.map((r) => r.recipient)),
          gsModule: distinctSorted(allRows.map((r) => r.gsModule)),
          gms: distinctSorted(allRows.flatMap((r) => r.people.GMS)),
          gmo: distinctSorted(allRows.flatMap((r) => r.people.GMO)),
          po: distinctSorted(allRows.flatMap((r) => r.people.PO)),
          pao: distinctSorted(allRows.flatMap((r) => r.people.PAO)),
          alert: [CARRYOVER_ALERT],
        }),
        filters,
        // AB#R-49, criterion 2 (AC2): the trend uses the count saved 30 days ago (none saved = no trend line).
        tile: carryoverTile(allRows, store.savedTileCounts()),
        // AB#PAM-12, criterion 2 (AC2): the Total Remaining Amount tile is over the rows of the current filters.
        totals: carryoverTotals(rows),
        paging,
        controls: reportControls(store, user, REPORT_GRIDS.carryover, url),
      })
    );
    return send(200, htmlPage('Carryover', page, '/reports/carryover-alerts'));
  }

  // AB#ST-004, criteria 1-2 (FR-RPT-03, BR-ALR-21 to 23): the Closeout Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Rows are the not-closed grants with a closeout alert; the three tiles are counted over those rows, with their trends.
  if (req.method === 'GET' && url.pathname === '/reports/closeout-alerts') {
    // AB#PAM-10, FR-FLT-03: the default saved filter applies when the report is opened with no filters.
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.closeout, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const today = new Date().toISOString().slice(0, 10);
    const names = CLOSEOUT_TILES.map((t) => t.alert);
    const allRows = closeoutAlertRows(store.listGrants({}), grantAlertsByGrant(store, { names }), today, store.grantPortfolios());
    // AB#PAM-14, U-11.1 (AC3, AC4): the filter boxes narrow the rows, then the keyword search; the export holds the same rows (before paging).
    const filters: CloseoutFilters = closeoutFiltersFrom(url.searchParams);
    const keyword = reportKeywordFrom(url.searchParams);
    const rows = filterCloseoutRows(allRows, filters).filter((r) => reportRowMatches(closeoutCells(r), keyword));
    // AB#PAM-14, U-11.1 (AC7), G-RPT-32: the Export icon downloads the grid's rows.
    if (url.searchParams.get('export') === '1') return sendReportExport(ctx, REPORT_GRIDS.closeout, CLOSEOUT_HEADERS, rows, closeoutCells);
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const page = renderToStaticMarkup(
      createElement(CloseoutAlertsReport, {
        rows,
        tiles: closeoutTiles(allRows, store.savedTileCounts()),
        filters,
        options: linkedChoices(allRows, filters, closeoutOptions(allRows, reportFilterLists(store))),
        paging,
        path: url.pathname,
        controls: reportControls(store, user, REPORT_GRIDS.closeout, url),
      })
    );
    return send(200, htmlPage('Closeout Alerts', page, '/reports/closeout-alerts'));
  }

  // AB#ST-005, criteria 1-3 (FR-RPT-04): the Drawdown Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Active tab = grants not CLOSED and their active document numbers; All tab = every grant and document number. Rows are one
  // per document number with a drawdown alert; the tiles are counted over the tab (the grid filters do not change them).
  if (req.method === 'GET' && url.pathname === '/reports/drawdown-alerts') {
    // AB#PAM-10, FR-FLT-03: the default saved filter applies when the report is opened with no filters.
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.drawdown, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const tab: DrawdownTab = parseDrawdownTab(url.searchParams.get('tab'));
    // Only the lines of the grants with a drawdown alert can give a row or count in a tile, so only those are read (one read for all).
    const lines = store.financialLinesByGrant(store.listActiveGrantAlerts({ names: DRAWDOWN_ALERTS }).map((a) => a.grantId));
    const linesOf = (grantId: number) => lines.get(grantId) ?? [];
    const everyGrant = tab === 'all' ? store.listGrants({ status: [] }) : undefined;
    const openGrants = store.listGrants({}, everyGrant);
    // An explicit empty status (status: []) keeps every status, closed grants included (the All tab).
    const scope = everyGrant ?? openGrants;
    const allRows = drawdownAlertRows(scope, linesOf, tab, store.grantPortfolios());
    // AB#PAM-14, G-RPT-34 (AC3-AC5), G-RPT-35 (AC6): every filter box narrows the rows; the ALERT box opens on the four drawdown alerts.
    const filters: DrawdownAlertFilters = drawdownFiltersFrom(url.searchParams);
    // AB#PAM-10, FR-GRID-01 / FR-EXP-01: the keyword search narrows the rows; the export holds the same rows (before paging).
    const keyword = reportKeywordFrom(url.searchParams);
    const rows = filterDrawdownRows(allRows, filters).filter((r) => reportRowMatches(drawdownCells(r), keyword));
    if (url.searchParams.get('export') === '1') return sendReportExport(ctx, REPORT_GRIDS.drawdown, DRAWDOWN_HEADERS, rows, drawdownCells);
    // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const tabBase = new URLSearchParams(url.searchParams);
    tabBase.delete('tab');
    tabBase.delete('page');
    tabBase.delete('size');
    const tabHref = (t: DrawdownTab) => {
      const p = new URLSearchParams(tabBase);
      p.set('tab', t);
      return `${url.pathname}?${p.toString()}`;
    };
    const page = renderToStaticMarkup(
      createElement(DrawdownAlertsReport, {
        rows,
        tiles: drawdownTiles(allRows, openGrants, linesOf),
        tab,
        tabHref,
        filters,
        controls: reportControls(store, user, REPORT_GRIDS.drawdown, url),
        options: linkedChoices(allRows, filters, drawdownOptions(allRows, reportFilterLists(store))),
        paging,
        path: url.pathname,
      })
    );
    return send(200, htmlPage('Drawdown Alerts', page, '/reports/drawdown-alerts'));
  }

  // AB#ST-006, criteria 1-4 (FR-RPT-05): the Amendments (PAA) Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Rows are the Post-Award Amendments of every grant. Active tab = amendments not COMPLETE, with the Substatus filter starting
  // at Submitted (Post Award) when no Substatus parameter is sent; All tab = every amendment, with a Status filter.
  if (req.method === 'GET' && url.pathname === '/reports/amendment-alerts') {
    // AB#PAM-10, FR-FLT-03: the default saved filter applies when the report is opened with no filters.
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.amendment, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const tab: AmendmentTab = parseAmendmentTab(url.searchParams.get('tab'));
    const today = new Date();
    // An explicit empty status (status: []) keeps every grant, closed grants included (an amendment is not closed with its grant).
    const grants = store.listGrants({ status: [] });
    const amendments = store.postAwardAmendmentsByGrant();
    const allRows = amendmentAlertRows(
      grants,
      (grantId) => amendments.get(grantId) ?? [],
      today,
      store.grantPortfolios()
    );
    // AB#PAM-14, G-RPT-17 (AC4-AC6): every filter box narrows the rows (values inside one box combine with OR).
    // AB#PAM-14, G-RPT-18 (AC7): the Alert box opens on the PAA alerts when the request has no Alert parameter; an empty Alert value
    // (the form's hidden field, or Clear) removes that default.
    // AB#PAM-14, G-RPT-19 (AC8): the Substatus box opens on Any (no Substatus parameter = no substatus restriction, on both tabs).
    const filters: AmendmentAlertFilters = {
      portfolio: multiParam(url.searchParams, 'portfolio'),
      region: multiParam(url.searchParams, 'region'),
      grantProgram: multiParam(url.searchParams, 'grantProgram'),
      programOffice: multiParam(url.searchParams, 'programOffice'),
      recipient: multiParam(url.searchParams, 'recipient'),
      gsModule: multiParam(url.searchParams, 'gsModule'),
      paaType: multiParam(url.searchParams, 'paaType'),
      substatus: multiParam(url.searchParams, 'substatus'),
      gms: multiParam(url.searchParams, 'gms'),
      gmo: multiParam(url.searchParams, 'gmo'),
      po: multiParam(url.searchParams, 'po'),
      pao: multiParam(url.searchParams, 'pao'),
      status: tab === 'all' ? multiParam(url.searchParams, 'status') : [],
      alert: url.searchParams.has('alert') ? multiParam(url.searchParams, 'alert') : [...PAA_DEFAULT_ALERTS],
    };
    // AB#PAM-10, FR-GRID-01 / FR-EXP-01: the keyword search narrows the rows; the export holds the same rows (before paging).
    const keyword = reportKeywordFrom(url.searchParams);
    const rows = filterAmendmentRows(allRows, tab, filters).filter((r) => reportRowMatches(amendmentCells(r), keyword));
    // AB#pam-24 R-91, criterion 1 (AC1): the rows of the current tab, with no filter picks (the picks narrow the other lists).
    const tabRows = filterAmendmentRows(allRows, tab, clearedFilters(filters));
    if (url.searchParams.get('export') === '1') return sendReportExport(ctx, REPORT_GRIDS.amendment, AMENDMENT_HEADERS, rows, amendmentCells);
    // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const tabBase = new URLSearchParams(url.searchParams);
    tabBase.delete('tab');
    tabBase.delete('page');
    tabBase.delete('size');
    const tabHref = (t: AmendmentTab) => {
      const p = new URLSearchParams(tabBase);
      p.set('tab', t);
      return `${url.pathname}?${p.toString()}`;
    };
    // AB#ST-006, criterion 1: a chart item filters the Active tab to its alert or substatus; selecting it again clears it.
    const chartHref = (key: 'alert' | 'substatus', label: string, selected: boolean) => {
      const p = new URLSearchParams(tabBase);
      p.set('tab', 'active');
      p.delete(key);
      p.append(key, selected ? '' : label);
      return `${url.pathname}?${p.toString()}`;
    };
    const activeFilterValue = (values: string[], label: string) =>
      values.some((v) => v.trim().toLowerCase() === label.toLowerCase());
    const alertChart: ChartItem[] = paaAlertBreakdown(allRows).map((item) => {
      const selected = activeFilterValue(filters.alert, item.label);
      return { label: item.label, value: item.value, href: chartHref('alert', item.label, selected), selected };
    });
    const substatusChart: ChartItem[] = paaSubstatusBreakdown(allRows).map((item) => {
      const selected = activeFilterValue(filters.substatus, item.label);
      return { label: item.label, value: item.value, href: chartHref('substatus', item.label, selected), selected };
    });
    const lists = reportFilterLists(store);
    const page = renderToStaticMarkup(
      createElement(AmendmentAlertsReport, {
        rows,
        // AB#PAM-14, G-RPT-25 (AC6): the active grants (not CLOSED) are the share's denominator.
        tiles: amendmentTiles(allRows, grants.filter((g) => !isClosedGrantStatus(g.status)).length),
        alertChart,
        substatusChart,
        tab,
        tabHref,
        selected: { ...filters },
        controls: reportControls(store, user, REPORT_GRIDS.amendment, url),
        // AB#pam-24 R-91, criterion 1 (AC1): the linked choices read the rows of the current tab (no other picks).
        options: linkedChoices(tabRows, filters, {
          // AB#PAM-11, criteria 2, 4 (AC2, AC4): the choices that come from the reference lists (every alert type).
          portfolio: lists.portfolio,
          region: lists.region,
          grantProgram: lists.grantProgram,
          programOffice: lists.programOffice,
          gsModule: lists.gsModule,
          alert: lists.alert,
          // AB#PAM-14, G-RPT-17: the other choices are the rows' own values.
          recipient: distinctSorted(tabRows.map((r) => r.recipient)),
          paaType: distinctSorted(tabRows.map((r) => r.paaType)),
          substatus: [...PAA_SUBSTATUSES],
          gms: distinctSorted(tabRows.flatMap((r) => r.people.GMS)),
          gmo: distinctSorted(tabRows.flatMap((r) => r.people.GMO)),
          po: distinctSorted(tabRows.flatMap((r) => r.people.PO)),
          pao: distinctSorted(tabRows.flatMap((r) => r.people.PAO)),
          status: distinctSorted(tabRows.map((r) => r.status)),
        }),
        paging,
        path: url.pathname,
      })
    );
    return send(200, htmlPage('Amendment Alerts (PAA)', page, '/reports/amendment-alerts'));
  }

  // AB#ST-007, criteria 1-3 (FR-RPT-06): the NCC Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Rows are the Non-Competing Continuations of every grant. Active tab = NCCs not Complete; All tab = every NCC, with a Status filter.
  if (req.method === 'GET' && url.pathname === '/reports/ncc-alerts') {
    // AB#PAM-10, FR-FLT-03: the default saved filter applies when the report is opened with no filters.
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.ncc, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const tab: NccAlertTab = parseNccAlertTab(url.searchParams.get('tab'));
    const today = new Date();
    // An explicit empty status (status: []) keeps every grant, closed grants included (an NCC is not closed with its grant).
    const grants = store.listGrants({ status: [] });
    const continuations = store.nonCompetingContinuationsByGrant();
    const allRows = nccAlertRows(
      grants,
      (grantId) => continuations.get(grantId) ?? [],
      today,
      store.grantPortfolios()
    );
    // AB#PAM-14, G-RPT-37 (AC3): every filter box narrows the rows (values inside one box combine with OR).
    // AB#PAM-14, G-RPT-38 (AC4): the Alert box opens on the NCC alerts when the request has no Alert parameter; an empty Alert value
    // (the form's hidden field, or Clear) removes that default.
    const filters: NccAlertFilters = {
      portfolio: multiParam(url.searchParams, 'portfolio'),
      region: multiParam(url.searchParams, 'region'),
      grantProgram: multiParam(url.searchParams, 'grantProgram'),
      programOffice: multiParam(url.searchParams, 'programOffice'),
      recipient: multiParam(url.searchParams, 'recipient'),
      gsModule: multiParam(url.searchParams, 'gsModule'),
      substatus: multiParam(url.searchParams, 'substatus'),
      gms: multiParam(url.searchParams, 'gms'),
      gmo: multiParam(url.searchParams, 'gmo'),
      po: multiParam(url.searchParams, 'po'),
      pao: multiParam(url.searchParams, 'pao'),
      alert: url.searchParams.has('alert') ? multiParam(url.searchParams, 'alert') : [...NCC_DEFAULT_ALERTS],
    };
    // AB#PAM-10, FR-GRID-01 / FR-EXP-01: the keyword search narrows the rows; the export holds the same rows (before paging).
    const keyword = reportKeywordFrom(url.searchParams);
    const rows = filterNccAlertRows(allRows, tab, filters).filter((r) => reportRowMatches(nccCells(r, tab === 'all'), keyword));
    // AB#pam-24 R-91, criterion 1 (AC1): the rows of the current tab, with no filter picks (the picks narrow the other lists).
    const tabRows = filterNccAlertRows(allRows, tab, clearedFilters(filters));
    if (url.searchParams.get('export') === '1') {
      return sendReportExport(ctx, REPORT_GRIDS.ncc, NCC_HEADERS(tab === 'all'), rows, (r) => nccCells(r, tab === 'all'));
    }
    // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const tabBase = new URLSearchParams(url.searchParams);
    tabBase.delete('tab');
    tabBase.delete('page');
    tabBase.delete('size');
    const tabHref = (t: NccAlertTab) => {
      const p = new URLSearchParams(tabBase);
      p.set('tab', t);
      return `${url.pathname}?${p.toString()}`;
    };
    // AB#ST-007, criterion 1: a chart item filters the Active tab to its alert or substatus; selecting it again clears it.
    const chartHref = (key: 'alert' | 'substatus', label: string, selected: boolean) => {
      const p = new URLSearchParams(tabBase);
      p.set('tab', 'active');
      p.delete(key);
      p.append(key, selected ? '' : label);
      return `${url.pathname}?${p.toString()}`;
    };
    const activeFilterValue = (values: string[], label: string) =>
      values.some((v) => v.trim().toLowerCase() === label.toLowerCase());
    const alertChart: ChartItem[] = nccAlertBreakdown(allRows).map((item) => {
      const selected = activeFilterValue(filters.alert, item.label);
      return { label: item.label, value: item.value, href: chartHref('alert', item.label, selected), selected };
    });
    const substatusChart: ChartItem[] = nccSubstatusBreakdown(allRows).map((item) => {
      const selected = activeFilterValue(filters.substatus, item.label);
      return { label: item.label, value: item.value, href: chartHref('substatus', item.label, selected), selected };
    });
    const lists = reportFilterLists(store);
    const page = renderToStaticMarkup(
      createElement(NccAlertsReport, {
        rows,
        // AB#PAM-14, G-RPT-42 (AC8): the active grants (not CLOSED) are the share's denominator.
        tiles: nccAlertTiles(allRows, grants.filter((g) => !isClosedGrantStatus(g.status)).length),
        alertChart,
        substatusChart,
        tab,
        tabHref,
        selected: { ...filters },
        controls: reportControls(store, user, REPORT_GRIDS.ncc, url),
        // AB#pam-24 R-91, criterion 1 (AC1): the linked choices read the rows of the current tab (no other picks).
        options: linkedChoices(tabRows, filters, {
          // AB#PAM-11, criteria 2, 4 (AC2, AC4): the choices that come from the reference lists (every alert type).
          portfolio: lists.portfolio,
          region: lists.region,
          grantProgram: lists.grantProgram,
          programOffice: lists.programOffice,
          gsModule: lists.gsModule,
          alert: lists.alert,
          // AB#PAM-14, G-RPT-37: the other choices are the rows' own values.
          recipient: distinctSorted(tabRows.map((r) => r.recipient)),
          substatus: [...NCC_SUBSTATUSES],
          gms: distinctSorted(tabRows.flatMap((r) => r.people.GMS)),
          gmo: distinctSorted(tabRows.flatMap((r) => r.people.GMO)),
          po: distinctSorted(tabRows.flatMap((r) => r.people.PO)),
          pao: distinctSorted(tabRows.flatMap((r) => r.people.PAO)),
        }),
        paging,
        path: url.pathname,
      })
    );
    return send(200, htmlPage('NCC Alerts', page, '/reports/ncc-alerts'));
  }

  // AB#FIX-06, criteria 1-3 (FR-RPT-07, BR-ALR-30 to BR-ALR-33): the SF-425 Alerts report, read-only, ALL_USERS (see
  // ALL_USERS_PAGES). Rows are the SF-425 reports of every grant that carry an SF-425 alert. Active tab = reports not submitted
  // on grants not CLOSED; All tab = every such report. The filters apply to both tabs.
  if (req.method === 'GET' && url.pathname === '/reports/sf425-alerts') {
    // AB#PAM-10, FR-FLT-03: the default saved filter applies when the report is opened with no filters.
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.sf425, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const tab: Sf425AlertsTab = parseSf425AlertsTab(url.searchParams.get('tab'));
    // An explicit empty status (status: []) keeps every grant, closed grants included (the tiles count the not-closed grants).
    const grants = store.listGrants({ status: [] });
    const reports = store.ffrReportsByGrant();
    const allRows = sf425AlertRows(grants, store.grantPortfolios(), (grantId) => reports.get(grantId) ?? []);
    const filters: Sf425AlertFilters = {
      q: (url.searchParams.get('q') ?? '').slice(0, 100),
      // AB#PAM-15, G-RPT-58 (AC1): the Alert box opens on the SF-425 alerts when the request has no Alert parameter.
      alert: url.searchParams.has('alert') ? multiParam(url.searchParams, 'alert') : [...SF425_DEFAULT_ALERTS],
      portfolio: multiParam(url.searchParams, 'portfolio'),
      region: multiParam(url.searchParams, 'region'),
      grantProgram: multiParam(url.searchParams, 'grantProgram'),
      programOffice: multiParam(url.searchParams, 'programOffice'),
      gsModule: multiParam(url.searchParams, 'gsModule'),
      frequency: multiParam(url.searchParams, 'frequency'),
      status: multiParam(url.searchParams, 'status'),
      gms: multiParam(url.searchParams, 'gms'),
      gmo: multiParam(url.searchParams, 'gmo'),
      po: multiParam(url.searchParams, 'po'),
      pao: multiParam(url.searchParams, 'pao'),
    };
    const rows = filterSf425AlertRows(allRows, tab, filters);
    // AB#pam-24 R-91, criterion 1 (AC1): the rows of the current tab, with no filter picks (the picks narrow the other lists).
    const tabRows = filterSf425AlertRows(allRows, tab, clearedFilters(filters));
    // AB#PAM-10, FR-EXP-01: the export holds the rows the grid shows for its tab, search and filters (before paging).
    if (url.searchParams.get('export') === '1') return sendReportExport(ctx, REPORT_GRIDS.sf425, SF425_HEADERS, rows, sf425Cells);
    // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const tabBase = new URLSearchParams(url.searchParams);
    tabBase.delete('tab');
    tabBase.delete('page');
    tabBase.delete('size');
    const tabHref = (t: Sf425AlertsTab) => {
      const p = new URLSearchParams(tabBase);
      p.set('tab', t);
      return `${url.pathname}?${p.toString()}`;
    };
    // AB#PAM-15, G-RPT-61 (AC1, AC2): the SF-425 Delinquency Alert Trend, one line per SF-425 alert over the last 3 months (the
    // alert metrics snapshot, on the three trend dates). The grid filters do not change the chart.
    const range = sf425TrendRange(new Date());
    const trend = sf425DelinquencyTrend(readAlertMetricRows(store.path, range), range.days);
    const page = renderToStaticMarkup(
      createElement(Sf425AlertsReport, {
        rows,
        // The tiles count the alerts of the grid's own rows (BR-ALR-30 to BR-ALR-33), so tiles, donut and grid agree.
        tiles: sf425AlertTiles(grants, allRows.flatMap((r) => r.alerts.map((alert) => ({ grantId: r.grantId, alert })))),
        statusChart: sf425StatusBreakdown(allRows),
        trendDays: range.days,
        trend,
        tab,
        tabHref,
        filters,
        controls: reportControls(store, user, REPORT_GRIDS.sf425, url),
        // AB#PAM-11, criteria 2, 4 (AC2, AC4): the choices that come from the reference lists (every alert type).
        // AB#pam-24 R-91, criterion 1 (AC1): the linked choices read the rows of the current tab (no other picks).
        options: linkedChoices(tabRows, filters, { ...sf425FilterOptions(tabRows), ...sf425ReferenceOptions(store) }),
        paging,
        path: url.pathname,
      })
    );
    return send(200, htmlPage('SF-425 Alerts', page, '/reports/sf425-alerts'));
  }

  // AB#ST-010, FR-RPT-09 (criteria 1-3): the Recipient Alerts report, UEI view (the default view), read-only, ALL_USERS
  // (see ALL_USERS_PAGES). Rows are the recipients of the Recipients grid with a UEI alert; the filters are the grid's filters.
  if (req.method === 'GET' && url.pathname === '/reports/recipient-alerts') {
    // AB#PAM-10, FR-FLT-03: the default saved filter applies when the report is opened with no filters.
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.uei, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const today = easternToday();
    const grants = store.listRecipientGridGrants();
    const filters = recipientGridFiltersFrom(url.searchParams);
    const view = ueiAlertView(grants, filters, today, trendDaysFor('uei'));
    // AB#ST-010, FR-RPT-09: the UEI view is shown unless ?view=new asks for the New Recipient view.
    const reportView = parseRecipientAlertsView(url.searchParams.get('view'));
    // AB#ST-030, AC1: the grid shows the rows of the selected tab (UEI or New Recipient).
    // AB#PAM-10, FR-GRID-01 / FR-EXP-01: the keyword search narrows the rows; the export holds the same rows (before paging).
    const keyword = reportKeywordFrom(url.searchParams);
    const viewRows = (reportView === 'new' ? view.newRecipientRows : view.rows).filter((r) => reportRowMatches(ueiCells(r), keyword));
    if (url.searchParams.get('export') === '1') return sendReportExport(ctx, REPORT_GRIDS.uei, UEI_HEADERS, viewRows, ueiCells);
    // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default.
    const paging = gridPaging(url.searchParams, url.pathname, viewRows.length, defaultPageSize('other'));
    const page = renderToStaticMarkup(
      createElement(RecipientAlertsReport, {
        view: reportView,
        tiles: view.tiles,
        newTiles: view.newRecipientTiles,
        trendDates: view.trendDates,
        trend: view.trend,
        rows: viewRows,
        filters,
        // AB#PAM-11, criterion 4 (AC4): every alert type, from the reference list.
        options: linkedChoices(grants, filters, { ...recipientGridOptions(grants), alert: reportFilterLists(store).alert }),
        paging,
        path: url.pathname,
        viewHref: (v: RecipientAlertsView) => (v === 'new' ? `${url.pathname}?view=new` : url.pathname),
        controls: reportControls(store, user, REPORT_GRIDS.uei, url),
      })
    );
    return send(200, htmlPage('Recipient Alerts', page, '/reports/recipient-alerts'));
  }

  // AB#ST-009, criteria 1-4 (FR-RPT-08): the Payment Request Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Rows are the payment requests of the queue; payment request data is shown to FEATURE_MPA members only (PERM-01), so other
  // members see an empty report. Active tab = undecided requests; All tab = every request, with the decision filters.
  if (req.method === 'GET' && url.pathname === '/reports/payment-request-alerts') {
    // AB#PAM-10, FR-FLT-03: the default saved filter applies when the report is opened with no filters.
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.paymentRequests, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const tab: PaymentRequestAlertsTab = parsePaymentRequestAlertsTab(url.searchParams.get('tab'));
    const nowMs = Date.now();
    const queueRows = currentGroups(req).has('FEATURE_MPA') ? store.listAllPaymentRequestQueue() : [];
    const allRows = paymentRequestAlertRows(
      queueRows,
      (requestNumber) => store.getPaymentRequestWorkflow(requestNumber)?.status ?? '',
      nowMs
    );
    const filters: PaymentRequestAlertFilters = {
      portfolio: multiParam(url.searchParams, 'portfolio'),
      region: multiParam(url.searchParams, 'region'),
      grantProgram: multiParam(url.searchParams, 'grantProgram'),
      programOffice: multiParam(url.searchParams, 'programOffice'),
      gsModule: multiParam(url.searchParams, 'gsModule'),
      // AB#PAM-14, G-RPT-45 (AC2): the RECIPIENT box.
      recipient: multiParam(url.searchParams, 'recipient'),
      status: multiParam(url.searchParams, 'status'),
      gms: multiParam(url.searchParams, 'gms'),
      gmo: multiParam(url.searchParams, 'gmo'),
      // AB#PAM-14, G-RPT-46 (AC4): the ALERT box opens on the PmtReq alerts when the request has no Alert parameter; an empty
      // value (the form's hidden field, or Clear) removes that default.
      alert: url.searchParams.has('alert') ? multiParam(url.searchParams, 'alert') : [...PR_DEFAULT_ALERTS],
      // AB#ST-009, criterion 3: the decision filters apply on the All tab only (see filterPaymentRequestAlertRows).
      decision: tab === 'all' ? multiParam(url.searchParams, 'decision') : [],
      decisionBy: tab === 'all' ? multiParam(url.searchParams, 'decisionBy') : [],
      decisionOnFrom: dateFilterValue(url.searchParams.get('decisionOnFrom')),
      decisionOnTo: dateFilterValue(url.searchParams.get('decisionOnTo')),
    };
    const tabRows = paymentRequestAlertTabRows(allRows, tab);
    // AB#PAM-10, FR-GRID-01 / FR-EXP-01: the keyword search narrows the rows; the export holds the same rows (before paging).
    const keyword = reportKeywordFrom(url.searchParams);
    const archive = tab === 'all';
    const rows = filterPaymentRequestAlertRows(allRows, tab, filters).filter((r) => reportRowMatches(paymentCells(r, archive), keyword));
    if (url.searchParams.get('export') === '1') {
      return sendReportExport(ctx, REPORT_GRIDS.paymentRequests, PAYMENT_HEADERS(archive), rows, (r) => paymentCells(r, archive));
    }
    // AB#ST-013, FR-GRID-03: the report pages 20 rows at a time by default; the tab links keep the filters.
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const tabBase = new URLSearchParams(url.searchParams);
    tabBase.delete('tab');
    tabBase.delete('page');
    tabBase.delete('size');
    const tabHref = (t: PaymentRequestAlertsTab) => {
      const p = new URLSearchParams(tabBase);
      p.set('tab', t);
      return `${url.pathname}?${p.toString()}`;
    };
    // AB#ST-009, criterion 1: a chart item filters the grid to its status or decision; selecting it again clears it.
    const chartHref = (key: 'status' | 'decision', label: string, selected: boolean, chartTab: PaymentRequestAlertsTab) => {
      const p = new URLSearchParams(tabBase);
      p.set('tab', chartTab);
      p.delete(key);
      p.append(key, selected ? '' : label);
      return `${url.pathname}?${p.toString()}`;
    };
    const selectedIn = (values: string[], label: string) =>
      values.some((v) => v.trim().toLowerCase() === label.toLowerCase());
    // AB#PAM-14, G-RPT-48: the chart links filter on the status name (the label carries the PmtReq name).
    const statusChart: ChartItem[] = paymentRequestStatusBreakdown(tabRows).map((item) => {
      const selected = selectedIn(filters.status, item.status);
      return { label: item.label, value: item.value, href: chartHref('status', item.status, selected, tab), selected };
    });
    const decisionChart: ChartItem[] = paymentRequestDecisionBreakdown(allRows).map((item) => {
      const selected = selectedIn(filters.decision, item.label);
      return { label: item.label, value: item.value, href: chartHref('decision', item.label, selected, 'all'), selected };
    });
    const page = renderToStaticMarkup(
      createElement(PaymentRequestAlertsReport, {
        rows,
        tiles: paymentRequestAlertTiles(allRows),
        controls: reportControls(store, user, REPORT_GRIDS.paymentRequests, url),
        statusChart,
        decisionChart,
        tab,
        tabHref,
        filters,
        // AB#pam-24 R-91, criterion 1 (AC1): the linked choices read the rows of the current tab (no other picks).
        options: linkedChoices(tabRows, filters, {
          // AB#PAM-11, criteria 2, 4 (AC2, AC4): the reference lists, so the choices show even when the report has no rows.
          ...reportFilterLists(store),
          // AB#PAM-11, criterion 2 (AC2): the Status choices are the payment request status reference list (payment-request-status).
          status: readReferenceList(store.path, REFERENCE_LIST.paymentRequestStatus),
          // AB#PAM-14, G-RPT-45 (AC2): the other choices are the rows' own values.
          recipient: distinctSorted(tabRows.flatMap((r) => r.recipients)),
          gms: distinctSorted(tabRows.flatMap((r) => r.gms)),
          gmo: distinctSorted(tabRows.flatMap((r) => r.gmo)),
          decision: [...PR_ALERT_DECISIONS],
          decisionBy: distinctSorted(tabRows.map((r) => r.decisionBy)),
        }),
        paging,
        path: url.pathname,
      })
    );
    // AB#PAM-14, G-RPT-44 (AC1): the page title is "Payment Requests".
    return send(200, htmlPage('Payment Requests', page, '/reports/payment-request-alerts'));
  }

  // AB#ST-028, criterion 1 (FR-UI-14, spec 19-reports-notes.md): the Notes report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // AB#R-61: all notes are read once and filtered in code; the page, the count and the export use the same filtered rows.
  // AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04 (AC1, AC2, AC3): the keyword, the export and the saved filters of the Notes grid.
  if (req.method === 'GET' && url.pathname === '/reports/notes') {
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.notes, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const keyword = reportKeywordFrom(url.searchParams);
    const stored = store.listGrantNoteRows();
    // The author's name is shown when the email is known.
    const names = store.displayNamesByEmail(stored.map((n) => n.createdBy));
    const notes = stored.map((n) => ({ ...n, createdBy: names.get(n.createdBy.trim().toLowerCase()) ?? n.createdBy }));
    const filters = noteFiltersFrom(url.searchParams);
    const rows = filterNoteRows(notes, filters).map(noteRowFrom).filter((r) => reportRowMatches(noteCells(r), keyword));
    if (url.searchParams.get('export') === '1') return sendReportExport(ctx, REPORT_GRIDS.notes, NOTES_HEADERS, rows, noteCells);
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const page = renderToStaticMarkup(
      createElement(NotesReport, {
        rows: rows.slice(paging.win.start, paging.win.end),
        total: rows.length,
        paging,
        filters,
        options: linkedChoices(notes, filters, noteFilterOptions(notes)),
        controls: reportControls(store, user, REPORT_GRIDS.notes, url),
      })
    );
    return send(200, htmlPage('Notes', page, '/reports/notes'));
  }

  return NEXT;
}
