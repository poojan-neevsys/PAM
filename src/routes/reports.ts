import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReportsPage } from '../ReportsPage';
import { NotesReport } from '../NotesReport';
import { alertMetricRange, alertMetricSeries, readAlertMetricRows } from '../alertMetrics';
import { AssignmentAlertsReport } from '../AssignmentAlertsReport';
import { ASSIGNMENT_ALERT_TYPES, assignmentAlertRows, assignmentAlertTiles, parseAssignmentAlertTab } from '../assignmentAlerts';
import type { AssignmentAlertFilters, AssignmentAlertGrant, AssignmentAlertTab } from '../assignmentAlerts';
import { CarryoverAlertsReport } from '../CarryoverAlertsReport';
import { carryoverAlertRows, carryoverTile, carryoverTotals } from '../carryoverAlerts';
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
import type { RecipientAlertsView } from '../recipientAlerts';
import { trendDaysFor } from '../metricTrends';
import { PaymentRequestAlertsReport } from '../PaymentRequestAlertsReportView';
import { PR_ALERT_DECISIONS, dateFilterValue, filterPaymentRequestAlertRows, parsePaymentRequestAlertsTab, paymentRequestAlertRows, paymentRequestAlertTabRows, paymentRequestAlertTiles, paymentRequestDecisionBreakdown, paymentRequestStatusBreakdown } from '../paymentRequestAlertsReport';
import type { PaymentRequestAlertFilters, PaymentRequestAlertsTab } from '../paymentRequestAlertsReport';
import type { ChartItem } from '../AlertCharts';
import type { ContactStore, RecipientGridGrant } from '../contactStore';
import { isAssignmentEditEnabled } from '../featureFlags';
import { htmlPage } from '../layout';
import { Pager, defaultPageSize, gridPaging } from '../Pager';
import { currentGroups } from './access';
import { NEXT, RouteContext, distinctSorted, multiParam } from './context';
import { grantAlertsByGrant, reportFilterLists } from './grantHelpers';
import { REFERENCE_LIST, readReferenceList } from '../configTables';
import { recipientGridFiltersFrom } from './recipients';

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

// AB#ST-001, FR-RPT-01: the choices of each Assignment Alerts filter, from the grants of the tab.
// AB#PAM-11, criteria 2, 4 (AC2, AC4): Region, Grant Program, Program Office, GMM/MGM and Alert come from the reference lists.
function assignmentAlertOptions(grants: AssignmentAlertGrant[], lists: ReturnType<typeof reportFilterLists>): Record<string, string[]> {
  const values = (pick: (g: AssignmentAlertGrant) => string[]) => distinctSorted(grants.flatMap(pick));
  return {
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

export async function reportRoutes({ req, url, send, store }: RouteContext): Promise<unknown> {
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
    const tab: AssignmentAlertTab = parseAssignmentAlertTab(url.searchParams.get('tab'));
    const alertsByGrant = grantAlertsByGrant(store);
    // An explicit empty status (status: []) keeps every status, closed grants included (the All tab).
    const scope: AssignmentAlertGrant[] = store
      .listGrants(tab === 'all' ? { status: [] } : {})
      .map((g) => ({ ...g, alerts: alertsByGrant.get(g.id) ?? [] }));
    const filters = assignmentAlertFiltersFrom(url.searchParams);
    const rows = assignmentAlertRows(scope, filters);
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
        options: assignmentAlertOptions(scope, reportFilterLists(store)),
        paging,
        path: url.pathname,
        // AB#FIX-07, criterion 1: the Edit Assignment action is shown only while pam.feature.assignmentEdit is on.
        editAssignmentEnabled: isAssignmentEditEnabled(),
      })
    );
    return send(200, htmlPage('Assignment Alerts', page, '/reports/assignment-alerts'));
  }

  // AB#ST-003, criteria 1-2 (FR-RPT-02, BR-ALR-20): the Carryover Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Rows are the not-closed grants with the Carryover Available alert; the tile and totals are over those rows.
  if (req.method === 'GET' && url.pathname === '/reports/carryover-alerts') {
    const today = new Date().toISOString().slice(0, 10);
    const rows = carryoverAlertRows(
      store.listGrants({}),
      grantAlertsByGrant(store),
      (grantId) => store.listFinancialLines(grantId),
      today
    );
    const paging = gridPaging(url.searchParams, url.pathname, rows.length, defaultPageSize('other'));
    const page = renderToStaticMarkup(
      createElement(CarryoverAlertsReport, {
        rows,
        tile: carryoverTile(rows, store.listActiveGrantAlerts(), today),
        totals: carryoverTotals(rows),
        paging,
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
    const tab: DrawdownTab = parseDrawdownTab(url.searchParams.get('tab'));
    const linesOf = (grantId: number) => store.listFinancialLines(grantId);
    // An explicit empty status (status: []) keeps every status, closed grants included (the All tab).
    const scope = store.listGrants(tab === 'all' ? { status: [] } : {});
    const allRows = drawdownAlertRows(scope, linesOf, tab);
    const filters: DrawdownAlertFilters = {
      po: multiParam(url.searchParams, 'po'),
      pao: multiParam(url.searchParams, 'pao'),
    };
    const rows = filterDrawdownRows(allRows, filters);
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
        options: {
          po: distinctSorted(allRows.flatMap((r) => r.people.PO)),
          pao: distinctSorted(allRows.flatMap((r) => r.people.PAO)),
        },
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
    const rows = filterAmendmentRows(allRows, tab, filters);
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
        options: {
          paaType: distinctSorted(allRows.map((r) => r.paaType)),
          substatus: [...PAA_SUBSTATUSES],
          status: distinctSorted(allRows.map((r) => r.status)),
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
    const tab: NccAlertTab = parseNccAlertTab(url.searchParams.get('tab'));
    const today = new Date();
    // An explicit empty status (status: []) keeps every grant, closed grants included (an NCC is not closed with its grant).
    const allRows = nccAlertRows(
      store.listGrants({ status: [] }),
      (grantId) => store.listNonCompetingContinuations(grantId),
      today
    );
    const filters: NccAlertFilters = {
      alert: multiParam(url.searchParams, 'alert'),
      substatus: multiParam(url.searchParams, 'substatus'),
      status: tab === 'all' ? multiParam(url.searchParams, 'status') : [],
    };
    const rows = filterNccAlertRows(allRows, tab, filters);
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
        options: {
          // AB#PAM-11, criterion 4 (AC4): every alert type, from the reference list.
          alert: reportFilterLists(store).alert,
          substatus: [...NCC_SUBSTATUSES],
          status: distinctSorted(allRows.map((r) => r.status)),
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
    const rows = filterSf425AlertRows(allRows, tab, filters);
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
    const today = new Date().toISOString().slice(0, 10);
    const grants = store.listRecipientGridGrants();
    const filters = recipientGridFiltersFrom(url.searchParams);
    const view = ueiAlertView(grants, filters, today, trendDaysFor('uei'));
    // AB#ST-010, FR-RPT-09: the UEI view is shown unless ?view=new asks for the New Recipient view.
    const reportView = parseRecipientAlertsView(url.searchParams.get('view'));
    // AB#ST-030, AC1: the grid shows the rows of the selected tab (UEI or New Recipient).
    const viewRows = reportView === 'new' ? view.newRecipientRows : view.rows;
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
        options: { ...recipientGridOptions(grants), alert: reportFilterLists(store).alert },
        paging,
        path: url.pathname,
        viewHref: (v: RecipientAlertsView) => (v === 'new' ? `${url.pathname}?view=new` : url.pathname),
      })
    );
    return send(200, htmlPage('Recipient Alerts', page, '/reports/recipient-alerts'));
  }

  // AB#ST-009, criteria 1-4 (FR-RPT-08): the Payment Request Alerts report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Rows are the payment requests of the queue; payment request data is shown to FEATURE_MPA members only (PERM-01), so other
  // members see an empty report. Active tab = undecided requests; All tab = every request, with the decision filters.
  if (req.method === 'GET' && url.pathname === '/reports/payment-request-alerts') {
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
    const rows = filterPaymentRequestAlertRows(allRows, tab, filters);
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
      const selected = selectedIn(filters.status, item.label);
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
        statusChart,
        decisionChart,
        tab,
        tabHref,
        filters,
        options: {
          // AB#PAM-11, criteria 2, 4 (AC2, AC4): the reference lists, so the choices show even when the report has no rows.
          ...reportFilterLists(store),
          // AB#PAM-11, criterion 2 (AC2): the Status choices are the payment request status reference list (payment-request-status).
          status: readReferenceList(store.path, REFERENCE_LIST.paymentRequestStatus),
          gms: distinctSorted(allRows.flatMap((r) => r.gms)),
          gmo: distinctSorted(allRows.flatMap((r) => r.gmo)),
          decision: [...PR_ALERT_DECISIONS],
          decisionBy: distinctSorted(allRows.map((r) => r.decisionBy)),
        },
        paging,
        path: url.pathname,
      })
    );
    return send(200, htmlPage('Payment Request Alerts', page, '/reports/payment-request-alerts'));
  }

  // AB#ST-028, criterion 1 (FR-UI-14, spec 19-reports-notes.md): the Notes report, read-only, ALL_USERS (see ALL_USERS_PAGES).
  // Assumption: the repository has no note data source yet, so the report has no rows and shows "No items available" in its
  // All Notes card. The card and note-cell layout are in place for when the rows are supplied.
  if (req.method === 'GET' && url.pathname === '/reports/notes') {
    const page = renderToStaticMarkup(createElement(NotesReport, { rows: [] }));
    return send(200, htmlPage('Notes', page, '/reports/notes'));
  }

  return NEXT;
}
