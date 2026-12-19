import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReportsPage } from '../ReportsPage';
import { NotesReport } from '../NotesReport';
import type { NoteRow } from '../NotesReport';
import { alertMetricRange, alertMetricSeries, readAlertMetricRows } from '../alertMetrics';
import { AssignmentAlertsReport } from '../AssignmentAlertsReport';
import { ASSIGNMENT_ALERT_TYPES, assignmentAlertRows, assignmentAlertTiles, parseAssignmentAlertTab } from '../assignmentAlerts';
import type { AssignmentAlertFilters, AssignmentAlertGrant, AssignmentAlertTab } from '../assignmentAlerts';
import { CarryoverAlertsReport } from '../CarryoverAlertsReport';
import { carryoverAlertRows, carryoverFiltersFrom, carryoverTile, carryoverTotals, filterCarryoverRows } from '../carryoverAlerts';
import { CloseoutAlertsReport } from '../CloseoutAlertsReport';
import { closeoutAlertRows, closeoutTiles } from '../closeoutAlerts';
import { DrawdownAlertsReport } from '../DrawdownAlertsReport';
import { drawdownAlertRows, drawdownTiles, filterDrawdownRows, parseDrawdownTab } from '../drawdownAlerts';
import type { DrawdownAlertFilters, DrawdownTab } from '../drawdownAlerts';
import { AmendmentAlertsReport } from '../AmendmentAlertsReport';
import { PAA_ALERT_TYPES, PAA_DEFAULT_SUBSTATUS, PAA_SUBSTATUSES, amendmentAlertRows, amendmentTiles, filterAmendmentRows, paaAlertBreakdown, paaSubstatusBreakdown, parseAmendmentTab } from '../amendmentAlerts';
import type { AmendmentAlertFilters, AmendmentTab } from '../amendmentAlerts';
import { NccAlertsReport } from '../NccAlertsReport';
import { NCC_ALERT_TYPES, NCC_SUBSTATUSES, filterNccAlertRows, nccAlertBreakdown, nccAlertRows, nccAlertTiles, nccSubstatusBreakdown, parseNccAlertTab } from '../nccAlerts';
import type { NccAlertFilters, NccAlertTab } from '../nccAlerts';
import { Sf425AlertsReport } from '../Sf425AlertsReport';
import { SF425_ALERT_NAMES, filterSf425AlertRows, parseSf425AlertsTab, sf425AlertRows, sf425AlertTiles, sf425FilterOptions, sf425StatusBreakdown } from '../sf425Alerts';
import type { Sf425AlertFilters, Sf425AlertsTab, Sf425TrendSeries } from '../sf425Alerts';
import { RecipientAlertsReport } from '../RecipientAlertsReport';
import { UEI_ALERT_TYPES, parseRecipientAlertsView, ueiAlertView } from '../recipientAlerts';
import type { RecipientAlertsView, UeiAlertRow } from '../recipientAlerts';
import { trendDaysFor } from '../metricTrends';
import { PaymentRequestAlertsReport } from '../PaymentRequestAlertsReportView';
import { PR_ALERT_DECISIONS, dateFilterValue, filterPaymentRequestAlertRows, parsePaymentRequestAlertsTab, paymentRequestAlertRows, paymentRequestAlertTabRows, paymentRequestAlertTiles, paymentRequestDecisionBreakdown, paymentRequestStatusBreakdown } from '../paymentRequestAlertsReport';
import type { PaymentRequestAlertFilters, PaymentRequestAlertRow, PaymentRequestAlertsTab } from '../paymentRequestAlertsReport';
import { formatEtDateTime } from '../PaymentRequestsQueue';
import type { ChartItem } from '../AlertCharts';
import type { ContactStore, GrantFilters } from '../contactStore';
import { GRANT_NOTE_TYPE } from '../stores/grants';
import type { GrantNoteFilters, GrantNoteRow } from '../stores/grants';
import { isAssignmentEditEnabled } from '../featureFlags';
import { htmlPage } from '../layout';
import { Pager, defaultPageSize, gridPaging } from '../Pager';
import { currentGroups, currentUser } from './access';
import { NEXT, RouteContext, distinctSorted, exportTooLargePage, multiParam, sendWorkbook, textOrDash } from './context';
import { grantAlertsByGrant, isoDateParam, peopleChoices, reportChoices, reportFilterLists } from './grantHelpers';
import { peopleFilterName } from '../stores/grantModel';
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

// AB#ST-001, FR-RPT-01: the Assignment Alerts filters of a request (repeated parameters, see multiParam). The Alert filter is
// pre-set to the report's alerts when the request has no Alert parameter (or only blank ones).
function assignmentAlertFiltersFrom(p: URLSearchParams): AssignmentAlertFilters {
  const alert = multiParam(p, 'alert');
  return {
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

// AB#PAM-10, FR-FLT-01 (UEI Alerts, AC2): the choices of each UEI report filter. Portfolio, Region, Grant Program, Program Office and
// Alert come from the reference lists; State/Territory comes from the state reference list (states.csv). Business Type has no reference
// list, so its values are the distinct values stored on the grants (read in SQL, not from the grid rows).
function recipientGridOptions(store: ContactStore): Record<string, string[]> {
  const lists = reportFilterLists(store);
  return {
    portfolio: lists.portfolio,
    region: lists.region,
    grantProgram: lists.grantProgram,
    programOffice: lists.programOffice,
    recipientState: readReferenceList(store.path, REFERENCE_LIST.stateTerritory),
    businessType: distinctSorted(store.listGrantFilterValues('businessType')),
    alert: lists.alert,
  };
}

// AB#PAM-11, criteria 2, 4 (AC2, AC4): the SF-425 report's choices that come from the reference lists and the people (the Status
// choices are the rows').
function sf425ReferenceOptions(store: ContactStore): Record<string, string[]> {
  const lists = reportFilterLists(store);
  return {
    portfolio: lists.portfolio,
    region: lists.region,
    grantProgram: lists.grantProgram,
    programOffice: lists.programOffice,
    gsModule: lists.gsModule,
    alert: lists.alert,
    // AB#PAM-10, FR-FLT-01 (AC2): the SF-425 frequency choices (sf425-frequencies.csv) and the people "Name (email)" labels.
    frequency: readReferenceList(store.path, REFERENCE_LIST.sf425Frequency),
    ...peopleChoices(store).options,
  };
}

// AB#PAM-10, FR-FLT-01 (AC3): the grant-level boxes of a report (Portfolio to PAO). They are applied to the grants in SQL (listGrants),
// so the report reads only the grants that match. A blank box applies no restriction.
interface GrantLevelBoxes {
  portfolio?: string[];
  region?: string[];
  grantProgram?: string[];
  programOffice?: string[];
  recipient?: string[];
  gsModule?: string[];
  gms?: string[];
  gmo?: string[];
  po?: string[];
  pao?: string[];
}
const GRANT_LEVEL_KEYS: readonly (keyof GrantLevelBoxes)[] = [
  'portfolio', 'region', 'grantProgram', 'programOffice', 'recipient', 'gsModule', 'gms', 'gmo', 'po', 'pao',
];
function grantLevelFilters(f: GrantLevelBoxes): GrantFilters {
  return {
    portfolio: f.portfolio ?? [], region: f.region ?? [], grantProgram: f.grantProgram ?? [], programOffice: f.programOffice ?? [],
    recipient: f.recipient ?? [], gsModule: f.gsModule ?? [], gms: f.gms ?? [], gmo: f.gmo ?? [], po: f.po ?? [], pao: f.pao ?? [],
  };
}
const hasGrantLevelBox = (f: GrantLevelBoxes): boolean => GRANT_LEVEL_KEYS.some((k) => (f[k] ?? []).length > 0);

// AB#PAM-10, FR-FLT-04 (AC6): a people box holds "Name (email)" labels, and the rows hold the names; the people values are matched by name.
function namedPeopleFilters<T extends { gms?: string[]; gmo?: string[]; po?: string[]; pao?: string[] }>(f: T): T {
  const names = (v: string[] | undefined) => v?.map((x) => peopleFilterName(x));
  return { ...f, gms: names(f.gms), gmo: names(f.gmo), po: names(f.po), pao: names(f.pao) };
}

// AB#PAM-10, FR-FLT-01 (Notes report, AC1, AC3): the Notes filter boxes of a request, in the order of the screen 19. The two date
// ranges are inclusive yyyy-mm-dd bounds (isoDateParam: a value that is not a real day is left out).
function noteFiltersFrom(p: URLSearchParams): GrantNoteFilters {
  return {
    tag: multiParam(p, 'tag'),
    createdBy: multiParam(p, 'createdBy'),
    createdFrom: isoDateParam(p.get('createdFrom')),
    createdTo: isoDateParam(p.get('createdTo')),
    dueFrom: isoDateParam(p.get('dueFrom')),
    dueTo: isoDateParam(p.get('dueTo')),
    taskStatus: multiParam(p, 'taskStatus'),
    recipient: multiParam(p, 'recipient'),
    gms: multiParam(p, 'gms'),
    gmo: multiParam(p, 'gmo'),
    po: multiParam(p, 'po'),
    pao: multiParam(p, 'pao'),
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
const ASSIGNMENT_HEADERS = ['FAIN', 'Alerts', 'Recipient', 'Grant Program', 'GMM/MGM', 'GMS', 'GMO', 'PO', 'PAO'];
function assignmentCells(g: AssignmentAlertGrant): XlsxCell[] {
  return [
    textOrDash(g.fain), textOrDash(g.alerts.join(', ')), textOrDash(g.recipient), textOrDash(g.grantProgram ?? undefined), textOrDash(g.gsModule ?? undefined),
    textOrDash(g.people.GMS.join(', ')), textOrDash(g.people.GMO.join(', ')), textOrDash(g.people.PO.join(', ')), textOrDash(g.people.PAO.join(', ')),
  ];
}

const DRAWDOWN_HEADERS = ['Document Number', 'Alerts', 'FAIN', 'Recipient', 'Obligation Period', 'GMS', 'GMO', 'PO', 'PAO'];
function drawdownCells(r: DrawdownAlertRow): XlsxCell[] {
  const period = r.obligationStart.trim() === '' && r.obligationEnd.trim() === '' ? '' : `${r.obligationStart} to ${r.obligationEnd}`;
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

const AMENDMENT_HEADERS = [
  'Application Number', 'Alerts', 'FAIN', 'Recipient', 'PAA Type', 'Date Received', 'Days Since Received', 'Substatus', 'GMS', 'GMO', 'PO', 'PAO',
];
function amendmentCells(r: AmendmentAlertRow): XlsxCell[] {
  return [
    textOrDash(r.applicationNumber ?? undefined), textOrDash(r.alerts.join(', ')), textOrDash(r.fain), textOrDash(r.recipient), textOrDash(r.paaType ?? undefined),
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
  const note = [r.tag, r.type, r.date, r.text, r.taskDue === null || r.taskDue.trim() === '' ? '' : `Task Due: ${r.taskDue}`]
    .filter((v) => v.trim() !== '')
    .join(' ');
  return [
    textOrDash(r.fain), textOrDash(r.recipient), textOrDash(note), textOrDash(r.createdBy), textOrDash(r.createdOn),
    textOrDash(r.taskStatus), textOrDash(r.gms), textOrDash(r.gmo), textOrDash(r.po), textOrDash(r.pao),
  ];
}

// AB#PAM-10, FR-RPT-01: a grant note as the Notes grid shows it. The day is M/D/YYYY; a note has no task, so the task columns are empty.
// The M/D/YYYY day of a stored yyyy-mm-dd (or ISO) value; '' when it does not start with a day.
function shortDay(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  return m ? `${Number(m[2])}/${Number(m[3])}/${m[1]}` : '';
}

function noteRowFrom(n: GrantNoteRow): NoteRow {
  const day = shortDay(n.createdAt);
  return {
    fain: n.fain,
    recipient: n.recipient,
    tag: n.tag,
    type: GRANT_NOTE_TYPE,
    date: day,
    text: n.text,
    // AB#PAM-10, FR-RPT-01 (AC3): the note's task due day and status (blank when the note has no task).
    taskDue: shortDay(n.taskDue) || null,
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
  const period = r.projectPeriodStart.trim() === '' && r.projectPeriodEnd.trim() === '' ? '' : `${r.projectPeriodStart} to ${r.projectPeriodEnd}`;
  return [
    textOrDash(r.fain), textOrDash(r.recipient), textOrDash(period),
    r.daysUntilEnd === null ? EMPTY_VALUE : String(r.daysUntilEnd), textOrDash(formatUsd(r.remaining)), textOrDash(r.status ?? undefined),
    textOrDash(r.people.GMS.join(', ')), textOrDash(r.people.GMO.join(', ')), textOrDash(r.people.PO.join(', ')), textOrDash(r.people.PAO.join(', ')),
  ];
}

export async function reportRoutes(ctx: RouteContext): Promise<unknown> {
  const { req, url, send, store } = ctx;
  // AB#ST-028, criterion 1 (PERM-25): Reports (read-only). Every SF-425 report of every grant is listed, with no
  // row-level restriction by portfolio or assignment. The group check is in ALL_USERS_PAGES (ALL_USERS).
  // AB#P-01, criterion 3 (FR-GRID-03): the Reports page pages its rows in SQL (LIMIT and OFFSET) and shows the total count.
  if (req.method === 'GET' && url.pathname === '/reports') {
    const total = store.countAllFfrReports();
    const paging = gridPaging(url.searchParams, url.pathname, total, defaultPageSize('other'));
    const reports = store.listAllFfrReports({ limit: paging.pageSize, offset: paging.win.start });
    const page = renderToStaticMarkup(
      createElement(ReportsPage, {
        reports,
        pager: total > 0
          ? createElement(Pager, {
              idPrefix: 'reports', label: 'SF-425 report pages', total, win: paging.win, pageSize: paging.pageSize,
              formAction: paging.formAction, hrefFor: paging.hrefFor, keep: paging.keep,
            })
          : undefined,
      })
    );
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
    // An explicit empty status (status: []) keeps every status, closed grants included (the All tab).
    const scope: AssignmentAlertGrant[] = store
      .listGrants(tab === 'all' ? { status: [] } : {})
      .map((g) => ({ ...g, alerts: alertsByGrant.get(g.id) ?? [] }));
    const filters = assignmentAlertFiltersFrom(url.searchParams);
    // AB#PAM-10, FR-GRID-01 / FR-EXP-01: the keyword search narrows the rows; the export holds the same rows (before paging).
    const keyword = reportKeywordFrom(url.searchParams);
    // AB#PAM-10, FR-FLT-01 (AC3): the grant-level boxes narrow the grants in SQL first; the people boxes hold "Name (email)" labels and
    // are matched by name.
    const narrowScope: AssignmentAlertGrant[] = hasGrantLevelBox(filters)
      ? store
        .listGrants({ ...grantLevelFilters(filters), ...(tab === 'all' ? { status: [] } : {}) })
        .map((g) => ({ ...g, alerts: alertsByGrant.get(g.id) ?? [] }))
      : scope;
    const rows = assignmentAlertRows(narrowScope, namedPeopleFilters(filters)).filter((g) => reportRowMatches(assignmentCells(g), keyword));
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
        // AB#PAM-10, FR-FLT-01 (AC2): every box lists its values from the reference lists and people (not from the grid rows).
        options: reportChoices(store),
        paging,
        path: url.pathname,
        // AB#FIX-07, criterion 1: the Edit Assignment action is shown only while pam.feature.assignmentEdit is on.
        editAssignmentEnabled: isAssignmentEditEnabled(),
        controls: reportControls(store, user, REPORT_GRIDS.assignment, url),
      })
    );
    return send(200, htmlPage('Assignment Alerts', page, '/reports/assignment-alerts'));
  }

  // AB#ST-003, criteria 1-2 (FR-RPT-02, BR-ALR-20): the Carryover Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Rows are the not-closed grants with the Carryover Available alert; the tile and totals are over those rows.
  if (req.method === 'GET' && url.pathname === '/reports/carryover-alerts') {
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.carryover, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const today = new Date().toISOString().slice(0, 10);
    const alertsByGrant = grantAlertsByGrant(store);
    const linesOf = (grantId: number) => store.listFinancialLines(grantId);
    const portfolios = store.grantPortfolios();
    const allRows = carryoverAlertRows(store.listGrants({}), alertsByGrant, linesOf, today, portfolios);
    // AB#PAM-10, FR-FLT-01 (AC2, AC3): the filter boxes of the screen 15 (one value each). The grant-level boxes narrow the grants in
    // SQL (listGrants), so only the matching grants are read; the Alert box and the keyword search narrow the rows.
    const filters = carryoverFiltersFrom(url.searchParams);
    const keyword = reportKeywordFrom(url.searchParams);
    const boxValues = (v: string | undefined): string[] => (v === undefined ? [] : [v]);
    const grantBoxes: GrantLevelBoxes = namedPeopleFilters({
      portfolio: boxValues(filters.portfolio),
      region: boxValues(filters.region),
      grantProgram: boxValues(filters.grantProgram),
      programOffice: boxValues(filters.programOffice),
      recipient: boxValues(filters.recipient),
      gsModule: boxValues(filters.gsModule),
      gms: boxValues(filters.gms),
      gmo: boxValues(filters.gmo),
      po: boxValues(filters.po),
      pao: boxValues(filters.pao),
    });
    const narrowRows = hasGrantLevelBox(grantBoxes)
      ? carryoverAlertRows(store.listGrants(grantLevelFilters(grantBoxes)), alertsByGrant, linesOf, today, portfolios)
      : allRows;
    const rows = filterCarryoverRows(narrowRows, { alert: filters.alert })
      .filter((r) => reportRowMatches(carryoverCells(r), keyword));
    if (url.searchParams.get('export') === '1') return sendReportExport(ctx, REPORT_GRIDS.carryover, CARRYOVER_HEADERS, rows, carryoverCells);
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const page = renderToStaticMarkup(
      createElement(CarryoverAlertsReport, {
        rows,
        // AB#PAM-10, FR-FLT-01 (AC2): the choices come from the reference lists and people, not from the rows.
        options: reportChoices(store),
        filters,
        tile: carryoverTile(allRows, store.listActiveGrantAlerts(), today),
        totals: carryoverTotals(allRows),
        paging,
        controls: reportControls(store, user, REPORT_GRIDS.carryover, url),
      })
    );
    return send(200, htmlPage('Carryover Alerts', page, '/reports/carryover-alerts'));
  }

  // AB#ST-004, criteria 1-2 (FR-RPT-03, BR-ALR-21 to 23): the Closeout Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Rows are the not-closed grants with a closeout alert; the three tiles are counted over those rows, with their trends.
  if (req.method === 'GET' && url.pathname === '/reports/closeout-alerts') {
    const today = new Date().toISOString().slice(0, 10);
    const rows = closeoutAlertRows(store.listGrants({}), grantAlertsByGrant(store), today);
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const page = renderToStaticMarkup(
      createElement(CloseoutAlertsReport, {
        rows,
        tiles: closeoutTiles(rows, store.listActiveGrantAlerts(), today),
        paging,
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
    const linesOf = (grantId: number) => store.listFinancialLines(grantId);
    // An explicit empty status (status: []) keeps every status, closed grants included (the All tab).
    const scope = store.listGrants(tab === 'all' ? { status: [] } : {});
    const allRows = drawdownAlertRows(scope, linesOf, tab, store.grantPortfolios());
    // AB#PAM-10, FR-FLT-01 (AC3): the filter boxes narrow the rows (the people boxes match the names in their "Name (email)" values).
    const filters: DrawdownAlertFilters = {
      portfolio: multiParam(url.searchParams, 'portfolio'),
      region: multiParam(url.searchParams, 'region'),
      grantProgram: multiParam(url.searchParams, 'grantProgram'),
      programOffice: multiParam(url.searchParams, 'programOffice'),
      recipient: multiParam(url.searchParams, 'recipient'),
      gsModule: multiParam(url.searchParams, 'gsModule'),
      gms: multiParam(url.searchParams, 'gms'),
      gmo: multiParam(url.searchParams, 'gmo'),
      po: multiParam(url.searchParams, 'po'),
      pao: multiParam(url.searchParams, 'pao'),
      alert: multiParam(url.searchParams, 'alert'),
    };
    // AB#PAM-10, FR-GRID-01 / FR-EXP-01: the keyword search narrows the rows; the export holds the same rows (before paging).
    const keyword = reportKeywordFrom(url.searchParams);
    // AB#PAM-10, FR-FLT-01 (AC3): the grant-level boxes narrow the grants in SQL first; the rows are then built from those grants only.
    const narrowRows = hasGrantLevelBox(filters)
      ? drawdownAlertRows(store.listGrants({ ...grantLevelFilters(filters), ...(tab === 'all' ? { status: [] } : {}) }), linesOf, tab, store.grantPortfolios())
      : allRows;
    const rows = filterDrawdownRows(narrowRows, namedPeopleFilters(filters)).filter((r) => reportRowMatches(drawdownCells(r), keyword));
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
        tiles: drawdownTiles(allRows, store.listGrants({}), linesOf),
        tab,
        tabHref,
        filters,
        controls: reportControls(store, user, REPORT_GRIDS.drawdown, url),
        // AB#PAM-10, FR-FLT-01 (AC2): every choice comes from the reference lists and people, so each box lists its values.
        options: reportChoices(store),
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
    const allRows = amendmentAlertRows(
      store.listGrants({ status: [] }),
      (grantId) => store.listPostAwardAmendments(grantId),
      today
    );
    // AB#ST-006, criterion 3: an empty hidden Substatus value sent by the form clears the default (no substatus restriction).
    // AB#ST-006, AC4: a fresh Active open applies no substatus restriction, so the grid matches the Total Active Amendments tile.
    const filters: AmendmentAlertFilters = {
      paaType: multiParam(url.searchParams, 'paaType'),
      substatus: url.searchParams.has('substatus') ? multiParam(url.searchParams, 'substatus') : [],
      status: tab === 'all' ? multiParam(url.searchParams, 'status') : [],
      alert: multiParam(url.searchParams, 'alert'),
    };
    // AB#ST-006, criterion 3: the Substatus selection shown starts at Submitted (Post Award) on the Active tab (display only).
    const substatusShown = url.searchParams.has('substatus')
      ? filters.substatus
      : tab === 'active' ? [PAA_DEFAULT_SUBSTATUS] : [];
    // AB#PAM-10, FR-GRID-01 / FR-EXP-01: the keyword search narrows the rows; the export holds the same rows (before paging).
    const keyword = reportKeywordFrom(url.searchParams);
    const rows = filterAmendmentRows(allRows, tab, filters).filter((r) => reportRowMatches(amendmentCells(r), keyword));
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
    const page = renderToStaticMarkup(
      createElement(AmendmentAlertsReport, {
        rows,
        tiles: amendmentTiles(allRows),
        alertChart,
        substatusChart,
        tab,
        tabHref,
        filters: { ...filters, substatus: substatusShown },
        controls: reportControls(store, user, REPORT_GRIDS.amendment, url),
        options: {
          // AB#PAM-10, FR-FLT-01 (AC2): the PAA types and statuses stored on the amendments (read in SQL, not from the grid rows).
          paaType: store.listPaaTypes(),
          substatus: [...PAA_SUBSTATUSES],
          status: store.listPaaStatuses(),
          // AB#PAM-11, criterion 4 (AC4): every alert type, from the reference list.
          alert: reportFilterLists(store).alert,
        },
        paging,
        path: url.pathname,
      })
    );
    return send(200, htmlPage('Amendment (PAA) Alerts', page, '/reports/amendment-alerts'));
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
    const allRows = nccAlertRows(
      store.listGrants({ status: [] }),
      (grantId) => store.listNonCompetingContinuations(grantId),
      today,
      store.grantPortfolios()
    );
    // AB#PAM-10, FR-FLT-01 (AC1, AC3): the filter boxes of the screen 18 (see NccAlertFilters).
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
      alert: multiParam(url.searchParams, 'alert'),
      status: tab === 'all' ? multiParam(url.searchParams, 'status') : [],
    };
    // AB#PAM-10, FR-GRID-01 / FR-EXP-01: the keyword search narrows the rows; the export holds the same rows (before paging).
    const keyword = reportKeywordFrom(url.searchParams);
    // AB#PAM-10, FR-FLT-01 (AC3): the grant-level boxes narrow the grants in SQL first; the rows are then built from those grants only.
    const narrowRows = hasGrantLevelBox(filters)
      ? nccAlertRows(
        store.listGrants({ ...grantLevelFilters(filters), status: [] }),
        (grantId) => store.listNonCompetingContinuations(grantId),
        today,
        store.grantPortfolios()
      )
      : allRows;
    const rows = filterNccAlertRows(narrowRows, tab, namedPeopleFilters(filters)).filter((r) => reportRowMatches(nccCells(r, tab === 'all'), keyword));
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
    const page = renderToStaticMarkup(
      createElement(NccAlertsReport, {
        rows,
        tiles: nccAlertTiles(allRows),
        alertChart,
        substatusChart,
        tab,
        tabHref,
        filters,
        controls: reportControls(store, user, REPORT_GRIDS.ncc, url),
        options: {
          // AB#PAM-10, FR-FLT-01 (AC2): the reference choices (every alert type, portfolios, people); Substatus is the report's own list.
          ...reportChoices(store),
          substatus: [...NCC_SUBSTATUSES],
          // AB#PAM-10, FR-FLT-01 (AC2): the NCC statuses stored on the continuations (read in SQL, not from the grid rows).
          status: store.listNccStatuses(),
        },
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
    const allRows = sf425AlertRows(grants, store.grantPortfolios(), (grantId) => store.listFfrReports(grantId, true));
    const filters: Sf425AlertFilters = {
      q: (url.searchParams.get('q') ?? '').slice(0, 100),
      alert: multiParam(url.searchParams, 'alert'),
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
    // AB#PAM-10, FR-FLT-01 (AC3): the people boxes hold "Name (email)" labels; the rows are matched by name.
    const rows = filterSf425AlertRows(allRows, tab, namedPeopleFilters(filters));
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
    // AB#FIX-06, criterion 1 (SF-425 Delinquency Alert Trend): the daily counts of the SF-425 alerts over the 6-month window
    // (the alert metrics snapshot), one series per alert; the grid filters do not change the chart.
    const range = alertMetricRange(new Date());
    const trend: Sf425TrendSeries[] = alertMetricSeries(readAlertMetricRows(store.path, range), range.days, SF425_ALERT_NAMES)
      .filter((s) => SF425_ALERT_NAMES.includes(s.label))
      .map((s) => ({ alert: s.label, values: s.values }));
    const page = renderToStaticMarkup(
      createElement(Sf425AlertsReport, {
        rows,
        tiles: sf425AlertTiles(grants, store.listActiveGrantAlerts()),
        statusChart: sf425StatusBreakdown(allRows),
        trendDays: range.days,
        trend,
        tab,
        tabHref,
        filters,
        controls: reportControls(store, user, REPORT_GRIDS.sf425, url),
        // AB#PAM-11, criteria 2, 4 (AC2, AC4): the choices that come from the reference lists (every alert type).
        options: { ...sf425FilterOptions(allRows), ...sf425ReferenceOptions(store) },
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
    const today = new Date().toISOString().slice(0, 10);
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
        // AB#PAM-10, FR-FLT-01 (AC2): every choice of the UEI boxes (reference lists, and the grant values in SQL).
        options: recipientGridOptions(store),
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
    // AB#PAM-10, FR-FLT-01 (AC1, AC3): the filter boxes of the screen 20 (Recipient added); the archive's boxes apply on the All tab.
    const filters: PaymentRequestAlertFilters = {
      portfolio: multiParam(url.searchParams, 'portfolio'),
      region: multiParam(url.searchParams, 'region'),
      grantProgram: multiParam(url.searchParams, 'grantProgram'),
      programOffice: multiParam(url.searchParams, 'programOffice'),
      recipient: multiParam(url.searchParams, 'recipient'),
      gsModule: multiParam(url.searchParams, 'gsModule'),
      status: multiParam(url.searchParams, 'status'),
      gms: multiParam(url.searchParams, 'gms'),
      gmo: multiParam(url.searchParams, 'gmo'),
      alert: multiParam(url.searchParams, 'alert'),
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
    const rows = filterPaymentRequestAlertRows(allRows, tab, namedPeopleFilters(filters)).filter((r) => reportRowMatches(paymentCells(r, archive), keyword));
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
    const statusChart: ChartItem[] = paymentRequestStatusBreakdown(tabRows).map((item) => {
      const selected = selectedIn(filters.status ?? [], item.label);
      return { label: item.label, value: item.value, href: chartHref('status', item.label, selected, tab), selected };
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
        options: {
          // AB#PAM-10, FR-FLT-01 (AC2): the reference lists, Recipient and the people, so the choices show even when the report has no rows.
          ...reportChoices(store),
          status: readReferenceList(store.path, REFERENCE_LIST.paymentRequestStatus),
          decision: [...PR_ALERT_DECISIONS],
          // AB#PAM-10, FR-FLT-01 (AC2): the Decision By values stored on the requests (read in SQL, not from the grid rows).
          decisionBy: store.listPaymentDecisionUsers(),
        },
        paging,
        path: url.pathname,
      })
    );
    return send(200, htmlPage('Payment Request Alerts', page, '/reports/payment-request-alerts'));
  }

  // AB#ST-028, criterion 1 (FR-UI-14, spec 19-reports-notes.md): the Notes report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // The rows are the grant notes (grant_note) that match the keyword. The keyword is matched, and the rows paged, in SQL; the export
  // reads the same matching notes (up to the export limit + 1, so an oversized result is refused).
  // AB#PAM-10, FR-GRID-01 / FR-EXP-01 / FR-FLT-01 to FR-FLT-04 (AC1, AC2, AC3): the keyword, the export and the saved filters of the Notes grid.
  if (req.method === 'GET' && url.pathname === '/reports/notes') {
    const user = currentUser(req);
    const defaultHref = reportDefaultHref(store, user, REPORT_GRIDS.notes, url);
    if (defaultHref !== undefined) return send(303, '', { Location: defaultHref });
    const keyword = reportKeywordFrom(url.searchParams);
    // AB#PAM-10, FR-FLT-01 (AC1, AC3): the Notes filter boxes narrow the notes in SQL, with the keyword. The people boxes hold
    // "Name (email)" labels; the query matches their names (namedPeopleFilters).
    const filters = noteFiltersFrom(url.searchParams);
    const sqlFilters = namedPeopleFilters(filters);
    if (url.searchParams.get('export') === '1') {
      const exported = store.listGrantNoteRows(keyword, { limit: readExportMaxRows() + 1, offset: 0 }, sqlFilters).map(noteRowFrom);
      return sendReportExport(ctx, REPORT_GRIDS.notes, NOTES_HEADERS, exported, noteCells);
    }
    const total = store.countGrantNoteRows(keyword, sqlFilters);
    const paging = gridPaging(url.searchParams, url.pathname, total, defaultPageSize('other'));
    const rows = store.listGrantNoteRows(keyword, { limit: paging.pageSize, offset: paging.win.start }, sqlFilters).map(noteRowFrom);
    const page = renderToStaticMarkup(
      createElement(NotesReport, {
        rows,
        total,
        paging,
        controls: reportControls(store, user, REPORT_GRIDS.notes, url),
        filters,
        options: {
          // AB#PAM-10, FR-FLT-01 (AC2): the choices of each box. Task Status is the reference list; the people, the recipients and the
          // Note Tag and Note Created By values are read in SQL (not from the grid rows).
          ...reportChoices(store),
          tag: store.listGrantNoteTags(),
          createdBy: store.listGrantNoteCreators(),
          taskStatus: readReferenceList(store.path, REFERENCE_LIST.taskStatus),
        },
        path: url.pathname,
      })
    );
    return send(200, htmlPage('Notes', page, '/reports/notes'));
  }

  return NEXT;
}
