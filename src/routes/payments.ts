import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readExportMaxRows } from '../xlsxExport';
import { recordUserActivity } from '../userActivity';
import { homeShell, htmlPage } from '../layout';
import { PaymentRequestsQueue, QUEUE_CHANGE_SCRIPT, QUEUE_SCRIPT, QUEUE_SORT_KEYS, RETURN_OF_FUNDS_DEFAULT_STATUS, defaultQueueTab, parseQueueTab, queueExportTable, queueRowsFor, sortQueueRows } from '../PaymentRequestsQueue';
import type { QueueFilters, QueueRow, QueueSortKey, QueueTab } from '../PaymentRequestsQueue';
import { defaultPageSize, parsePage, parsePageSize } from '../Pager';
import { PaymentRequestDetail, parseDetailTab } from '../PaymentRequestDetail';
import { ActionCompletedToast, EMAIL_NOT_SENT_NOTICE, EmailNotSentNotice, ROUTING_UPDATED_NOTICE } from '../UpdateRoutingDialog';
import { DECISION_ALREADY_SUBMITTED_SUBJECT, isAlreadySubmittedError, readRequestDecisionStamp, readRequestRejectionReason, readReturnOfFundsResponse, recordPaymentRequestDecision, recordPaymentRequestUpdate } from '../mpaDecision';
import { readPaymentRequestAttachments } from '../mpaIntake';
import { currentGroups, currentUser } from './access';
import { NEXT, RouteContext, exportTooLargePage, readBody, sendWorkbook } from './context';
import { queueFilterOptions } from './grantHelpers';

// AB#ST-065, criterion 6 (AC6): the in-app answer when a decision is made on a request that is already decided. The page
// shows "A Decision Has Already Been Submitted" to the user; no request detail beyond the Request ID is shown.
export function alreadySubmittedPage(requestRef: string): string {
  return htmlPage(
    DECISION_ALREADY_SUBMITTED_SUBJECT,
    renderToStaticMarkup(
      createElement(
        'main',
        null,
        createElement('h1', null, DECISION_ALREADY_SUBMITTED_SUBJECT),
        createElement('p', { role: 'status' }, `A decision has already been submitted for ${requestRef}. Only the first valid decision is recorded.`)
      )
    ),
    `/payment-requests/${requestRef}`
  );
}

// AB#R-66, criterion 1 (AC1, AC4): a tab name that is not a known tab opens Active; with no tab name the default tab is used.
function queueTabFrom(url: URL, rows: QueueRow[], filters: QueueFilters, nowMs: number): QueueTab {
  const name = url.searchParams.get('tab');
  if (name === null) return defaultQueueTab(rows, filters, nowMs);
  return parseQueueTab(name) ?? 'active';
}

// AB#R-66, criterion 2 (AC2): the Return of Funds tab starts with STATUS Open, Pending and Re-opened picked, when the URL names no STATUS.
function applyReturnOfFundsDefaults(url: URL, tab: QueueTab, filters: QueueFilters): void {
  if (tab === 'returnOfFunds' && !url.searchParams.has('status')) filters.status = [...RETURN_OF_FUNDS_DEFAULT_STATUS];
}

export async function paymentRoutes({ req, res, url, send, store, mailer }: RouteContext): Promise<unknown> {
  // AB#ST-025, criteria 1-4, 6 (FR-EXP-01): the Payment Requests Queue exported to .xlsx. The rows are those of the tab
  // after the filters, in the order the screen shows them; the columns are the screen's columns.
  if (req.method === 'GET' && url.pathname === '/payment-requests/export') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const qs = (k: string) => url.searchParams.getAll(k).map((v) => v.slice(0, 100)).filter((v) => v.trim() !== '').slice(0, 100);
    const filters: QueueFilters = {
      portfolio: qs('portfolio'), region: qs('region'), grantProgram: qs('grantProgram'), programOffice: qs('programOffice'),
      recipient: qs('recipient'), gsModule: qs('gsModule'), gms: qs('gms'), gmo: qs('gmo'), alert: qs('alert'),
      decision: qs('decision'), decisionBy: qs('decisionBy'),
      // AB#PAM-14, U-07 G-PRQ-27 (AC9): DECISION ON is a date range (inclusive).
      decisionOnFrom: qs('decisionOnFrom'), decisionOnTo: qs('decisionOnTo'),
      // AB#PAM-14, U-07 G-PRQ-08 (AC8): the SEARCH keyword narrows the grid.
      keyword: qs('keyword'),
      // AB#R-66, criterion 2 (AC2): STATUS (PMS status) and RETURN OF FUNDS STATUS, on the Return of Funds tab.
      status: qs('status'), returnOfFundsStatus: qs('returnOfFundsStatus'),
    };
    const nowMs = Date.now();
    // PERM-01: payment-request rows are data of FEATURE_MPA members; the export of an ALL_USERS member has none.
    // AB#ST-029, criterion 2: other pages are not limited to the user's assignments.
    const allRows = currentGroups(req).has('FEATURE_MPA') ? store.listAllPaymentRequestQueue() : [];
    const tab = queueTabFrom(url, allRows, filters, nowMs);
    applyReturnOfFundsDefaults(url, tab, filters);
    const [orderCol, orderDir] = (url.searchParams.get('order') ?? '').split(':');
    const sort = (QUEUE_SORT_KEYS as readonly string[]).includes(orderCol) ? (orderCol as QueueSortKey) : undefined;
    const matching = sortQueueRows(queueRowsFor(allRows, tab, filters, nowMs), sort, orderDir === 'desc' ? 'desc' : 'asc');
    // AB#ST-025, criterion 4 (pam.export.maxRows): a result over the limit is not exported; the user is asked to narrow it.
    const maxRows = readExportMaxRows();
    if (matching.length > maxRows) return send(422, exportTooLargePage(maxRows, `/payment-requests?tab=${tab}`));
    // AB#ST-025, criterion 6 (FR-MGT-05): every export is recorded as a user activity event.
    recordUserActivity(store.path, 'export', `Payment Requests Queue: ${matching.length} rows (Excel)`, user.email);
    sendWorkbook(res, 'Payment Requests Queue', queueExportTable(matching, tab === 'archive'));
    return;
  }

  // ST-010 (FR-MPA-03): Payment Requests Queue ("See All"); ?id= shows a single request.
  // Tabs (?tab=), filters and the default tab are resolved here; counts are recomputed on every read.
  if (req.method === 'GET' && url.pathname === '/payment-requests') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const id = url.searchParams.get('id');
    // AB#ST-012, FR-GRID-02: each filter may repeat its parameter (one per selected value); blanks are dropped and the list is capped.
    const qs = (k: string) => url.searchParams.getAll(k).map((v) => v.slice(0, 100)).filter((v) => v.trim() !== '').slice(0, 100);
    const filters: QueueFilters = {
      portfolio: qs('portfolio'), region: qs('region'), grantProgram: qs('grantProgram'), programOffice: qs('programOffice'),
      recipient: qs('recipient'), gsModule: qs('gsModule'), gms: qs('gms'), gmo: qs('gmo'), alert: qs('alert'),
      decision: qs('decision'), decisionBy: qs('decisionBy'),
      // AB#PAM-14, U-07 G-PRQ-27 (AC9): DECISION ON is a date range (inclusive).
      decisionOnFrom: qs('decisionOnFrom'), decisionOnTo: qs('decisionOnTo'),
      // AB#PAM-14, U-07 G-PRQ-08 (AC8): the SEARCH keyword narrows the grid.
      keyword: qs('keyword'),
      // AB#R-66, criterion 2 (AC2): STATUS (PMS status) and RETURN OF FUNDS STATUS, on the Return of Funds tab.
      status: qs('status'), returnOfFundsStatus: qs('returnOfFundsStatus'),
    };
    const nowMs = Date.now();
    // PERM-01: payment-request rows are data of FEATURE_MPA members; an ALL_USERS member without it sees an empty grid.
    // AB#ST-029, criterion 2: the Payment Requests Queue shows every request, not only the user's assignments.
    const allRows = currentGroups(req).has('FEATURE_MPA') ? store.listAllPaymentRequestQueue() : [];
    const rows = allRows.filter((r) => id === null || String(r.id) === id);
    const tab = queueTabFrom(url, rows, filters, nowMs);
    applyReturnOfFundsDefaults(url, tab, filters);
    // AB#ST-014, FR-GRID-04: "order=<column>:<asc|desc>" from the header links; an unknown column leaves the default order.
    const [orderCol, orderDir] = (url.searchParams.get('order') ?? '').split(':');
    const sort = (QUEUE_SORT_KEYS as readonly string[]).includes(orderCol) ? (orderCol as QueueSortKey) : undefined;
    // AB#ST-013, FR-GRID-03: the page and rows per page (default 10 on this grid).
    const page = renderToStaticMarkup(
      createElement(PaymentRequestsQueue, {
        rows,
        tab,
        filters,
        nowMs,
        // AB#PAM-11, criteria 2-4 (N-02): the filter choices come from the reference lists (Region narrows Program Office and
        // Grant Program; the Alert choices are the payment request alerts).
        filterChoices: queueFilterOptions(store, { region: filters.region, programOffice: filters.programOffice }),
        page: parsePage(url.searchParams.get('page')),
        pageSize: parsePageSize(url.searchParams.get('size'), defaultPageSize('paymentRequests')),
        sort,
        dir: orderDir === 'desc' ? 'desc' : 'asc',
        // AB#ST-010: a sort header keeps the single-request filter of this page.
        requestId: id ?? undefined,
      })
    );
    return send(200, homeShell('Payment Requests Queue', page, `<script>${QUEUE_SCRIPT}</script>`));
  }

  // ST-012 (FR-MPA-04): Payment Request Detail (read-only). The page is not limited to the user's assignments
  // (AB#ST-029, criterion 2), so any existing request is found; unknown requests answer 404. Tabs: ?tab=info (default) |
  // emails | history; ?email=<id> views one email.
  const prDetail = /^\/payment-requests\/(\d+|PA-\d{8}-\d{8})$/.exec(url.pathname);

  if (req.method === 'GET' && prDetail) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    // The path carries the numeric ID or the Request ID (see PAYMENT_REQUEST_DETAIL_PATH).
    const pathId = prDetail[1];
    const row = store
      .listAllPaymentRequestQueue()
      .find((r) => (/^\d+$/.test(pathId) ? r.id === Number(pathId) : r.requestNumber === pathId));
    if (!row) return send(404, 'Not found');
    const tab = parseDetailTab(url.searchParams.get('tab'));
    const grants = store.listAllPaymentRequestGrants(row.requestNumber);
    const workflow = store.getPaymentRequestWorkflow(row.requestNumber);
    // ST-012 AC4: every email received for the request and every email sent for it, oldest first.
    const received = store.listPaymentRequestReceivedEmails(row.requestNumber);
    const emails = [...received, ...store.listPaymentRequestSentEmails(row.requestNumber)]
      .sort((a, b) => (a.sentAt < b.sentAt ? -1 : a.sentAt > b.sentAt ? 1 : 0));
    const emailKey = (url.searchParams.get('email') ?? '').slice(0, 40);
    const selectedEmail = emails.find((e) => e.key === emailKey);
    // ST-012 AC5: History tab; the Request Information tab shows the PMS email the request was created from.
    const events = tab === 'history' ? store.listPaymentRequestHistory(row.requestNumber) : [];
    // AB#ST-016, criterion 3 (BAN-05): the user and time of the approval, read only for an Approved request.
    // AB#ST-018, criterion 4 (BAN-06): the same user and time, and the reason, for a Rejected request.
    const approved = (workflow?.status ?? '').trim().toLowerCase() === 'approved';
    const rejected = (workflow?.status ?? '').trim().toLowerCase() === 'rejected';
    // AB#ST-019, criterion 3 (BAN-07): the same user and time, and the reason, for a Cancelled request.
    const cancelledStatus = (workflow?.status ?? '').trim().toLowerCase() === 'cancelled';
    // AB#PAM-14, G-PRD-11 (AC5): the same user and time for a Return of Funds request ("By:" and "On:" lines of its banner).
    const returnOfFunds = (workflow?.status ?? '').trim().toLowerCase() === 'return of funds';
    const stamp =
      approved || rejected || cancelledStatus || returnOfFunds
        ? readRequestDecisionStamp(store.path, row.requestNumber)
        : { user: '', at: '' };
    const rejectionReason = rejected ? readRequestRejectionReason(store.path, row.requestNumber) : '';
    // The latest Reason history event: for a cancelled request this is its Reason for Cancellation (or "Decision via email").
    const cancellationReason = cancelledStatus ? readRequestRejectionReason(store.path, row.requestNumber) : '';
    // AB#PAM-14, G-PRD-17 (AC3-AC5): the PMS lines of the document number each grant is routed for (one set per grant, no repeats).
    const financialLines = [
      ...new Map(
        grants
          .filter((g) => g.documentNumber.trim() !== '')
          .flatMap((g) =>
            store
              .listFinancialLines(g.grantId)
              .filter((l) => l.documentNumber === g.documentNumber)
          )
          .map((l) => [`${l.documentNumber}|${l.fy}|${l.can}`, l] as const)
      ).values(),
    ];
    // The notes of the request, with the author's name when the email is a PAM user or contact.
    const noteRows = store.listPaymentRequestNotes(row.id);
    const authorNames = store.displayNamesByEmail(noteRows.map((n) => n.createdBy));
    const notes = noteRows.map((n) => ({ ...n, createdBy: authorNames.get(n.createdBy.trim().toLowerCase()) ?? n.createdBy }));
    const page = renderToStaticMarkup(
      createElement(PaymentRequestDetail, {
        row,
        grants,
        tab,
        emails,
        selectedEmail,
        events,
        status: workflow?.status ?? '',
        requestedAmount: workflow?.requestedAmount ?? '',
        ownerEmails: workflow?.ownerEmails ?? [],
        requestReason: workflow?.requestReason ?? '',
        otherDetail: workflow?.otherDetail ?? '',
        originalEmail: store.getPaymentRequestOriginalEmail(row.requestNumber),
        // AB#ST-020, criterion 7: the chosen response, read only for a Return of Funds request.
        returnOfFundsResponse:
          (workflow?.status ?? '').trim().toLowerCase() === 'return of funds'
            ? readReturnOfFundsResponse(store.path, row.requestNumber)
            : '',
        decisionUser: stamp.user,
        decisionAt: stamp.at,
        rejectionReason,
        cancellationReason,
        // AB#PAM-10, criterion 4: the attachments kept with the request (shown on the detail page and the Emails tab).
        attachments: readPaymentRequestAttachments(store.path, row.requestNumber),
        financialLines,
        notes,
      })
    );
    // ST-011 AC2: every action ends on this page, so it also tells open queues to refresh.
    // AB#PAM-14, G-PRD-01 (AC1): the page title is the Request ID only.
    // AB#PAM-14, G-PRD-27 (AC7): after Confirm Update Routing the page shows the "Action completed" message.
    // AB#PAM-15 R-25, criteria 1-2: a saved change whose email failed returns here with the "Saved..." notice.
    const noticeParam = url.searchParams.get('notice');
    const routingNotice =
      noticeParam === ROUTING_UPDATED_NOTICE
        ? renderToStaticMarkup(createElement(ActionCompletedToast))
        : noticeParam === EMAIL_NOT_SENT_NOTICE
          ? renderToStaticMarkup(createElement(EmailNotSentNotice))
          : '';
    return send(200, homeShell(row.requestNumber, routingNotice + page, `<script>${QUEUE_CHANGE_SCRIPT}</script>`));
  }

  // ST-017 (FR-MPA-08, N-04): Approve, Reject or Cancel a payment request. The actor is the signed-in user; the
  // request must be on one of that user's grants (checked in recordPaymentRequestDecision).
  const prDecision = /^\/payment-requests\/(PA-\d{8}-\d{8})\/decision$/.exec(url.pathname);

  if (req.method === 'POST' && prDecision) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    // CSRF: a POST must come from this site (Origin/Referer host matches, or Sec-Fetch-Site says same-origin).
    const src = [req.headers.origin, req.headers.referer].find((v) => typeof v === 'string' && v !== '') as string | undefined;
    let sameSite = false;
    if (src) {
      try {
        sameSite = new URL(src).host.toLowerCase() === String(req.headers.host ?? '').toLowerCase();
      } catch {
        sameSite = false;
      }
    } else {
      sameSite = req.headers['sec-fetch-site'] === 'same-origin';
    }
    if (!sameSite) return send(403, 'Forbidden');
    const body = await readBody(req);
    // AB#ST-016, criterion 3 (FR-MPA-08): an approval is recorded only through the Approve pop-ups (Next, then Confirm)
    // on /approve. This legacy route refuses Approve so that it cannot skip the Confirm Approval pop-up.
    if ((body.get('action') ?? '') === 'Approve') return send(403, 'Forbidden');
    // AB#ST-019, criterion 3 (BR-MPA-23): a cancellation needs its Reason for Cancellation, so it is recorded only through
    // the Confirm Cancellation pop-up (/cancel), never through this legacy route.
    if ((body.get('action') ?? '') === 'Cancel') return send(403, 'Forbidden');
    try {
      await recordPaymentRequestDecision(
        store.path,
        prDecision[1],
        body.get('action') ?? '',
        { name: user.name, email: user.email },
        process.env,
        mailer
      );
    } catch (err) {
      // Fixed messages only: database and mail details are not shown to the user.
      const message = err instanceof Error ? err.message : '';
      if (message === 'Payment request not found.') return send(404, 'Not found');
      // ST-028 AC4: an action the request state does not allow is refused (the button being hidden is not enough).
      // AB#ST-065, criterion 6: a second decision gets "A Decision Has Already Been Submitted".
      if (isAlreadySubmittedError(err)) return send(409, alreadySubmittedPage(prDecision[1]));
      if (message === 'Action not allowed.') return send(403, 'Forbidden');
      if (message === 'Invalid decision.' || message === 'Invalid payment request.' || message === 'Invalid rejection reason.') {
        return send(400, 'Bad request');
      }
      // AB#ST-016, criterion 1 (BR-MPA-22): an Approve with an empty or invalid Request Reason or Requested Amount.
      if (message === 'A value is required.') return send(400, 'Bad request');
      return send(502, 'The decision could not be completed. Try again later.');
    }
    return send(303, '', { Location: `/payment-requests/${prDecision[1]}` });
  }

  // ST-028 (PERM-17, PERM-18), criteria 1-2: Confirm Return of Funds, Update Request or Update Routing of a payment
  // request. The actor is the signed-in user; the request must be on one of that user's grants, and the request
  // state is checked in recordPaymentRequestUpdate before any write.
  const prUpdate = /^\/payment-requests\/(PA-\d{8}-\d{8})\/actions$/.exec(url.pathname);

  if (req.method === 'POST' && prUpdate) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    // CSRF: a POST must come from this site (Origin/Referer host matches, or Sec-Fetch-Site says same-origin).
    const src = [req.headers.origin, req.headers.referer].find((v) => typeof v === 'string' && v !== '') as string | undefined;
    let sameSite = false;
    if (src) {
      try {
        sameSite = new URL(src).host.toLowerCase() === String(req.headers.host ?? '').toLowerCase();
      } catch {
        sameSite = false;
      }
    } else {
      sameSite = req.headers['sec-fetch-site'] === 'same-origin';
    }
    if (!sameSite) return send(403, 'Forbidden');
    const body = await readBody(req, 20_000);
    try {
      await recordPaymentRequestUpdate(
        store.path,
        prUpdate[1],
        body.get('action') ?? '',
        { name: user.name, email: user.email },
        Object.fromEntries(body.entries()),
        process.env,
        mailer
      );
    } catch (err) {
      // Fixed messages only: database and mail details are not shown to the user.
      const message = err instanceof Error ? err.message : '';
      if (message === 'Payment request not found.') return send(404, 'Not found');
      // ST-028 AC4: an action the request state does not allow is refused (the button being hidden is not enough).
      if (message === 'Action not allowed.') return send(403, 'Forbidden');
      if (message === 'Invalid action.' || message === 'Invalid payment request.' || message === 'Invalid intake message.') {
        return send(400, 'Bad request');
      }
      return send(502, 'The request could not be updated. Try again later.');
    }
    return send(303, '', { Location: `/payment-requests/${prUpdate[1]}` });
  }

  return NEXT;
}
