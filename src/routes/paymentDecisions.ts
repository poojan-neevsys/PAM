import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { htmlPage } from '../layout';
import { formatAmountValue } from '../PaymentRequestDetail';
import { DECISION_SOURCE_IN_APP, isAlreadySubmittedError, recordPaymentRequestDecision, recordPaymentRequestUpdate } from '../mpaDecision';
import { extractAddress } from '../mpaIntake';
import { isDecidedRequest, validateRejectReason, validateUpdateRequestValues } from '../paymentRequestAlerts';
import type { UpdateRequestValues } from '../paymentRequestAlerts';
import { ApproveConfirmDialog } from '../ApproveDialog';
import { RejectConfirmDialog, RejectReasonDialog } from '../RejectDialog';
import { CancelDialog } from '../CancelDialog';
import { issueApproveConfirmToken, issueRejectConfirmToken, verifyApproveConfirmToken, verifyRejectConfirmToken } from '../approveConfirmAck';
import { UPDATE_REQUEST_SCRIPT, UpdateRequestDialog } from '../UpdateRequestDialog';
import { EMAIL_NOT_SENT_NOTICE } from '../UpdateRoutingDialog';
import { currentUser, isSameSiteRequest } from './access';
import { NEXT, RouteContext, readBody } from './context';
import { alreadySubmittedPage } from './payments';

// Message thrown by recordPaymentRequestDecision and recordPaymentRequestUpdate after the change is committed and its email
// could not be sent (the email stays in the outbox for a retry).
const SAVED_EMAIL_NOT_SENT_MESSAGE = 'The decision was saved, but the email to PMS could not be sent. It will be retried.';

// AB#PAM-15 R-25, criteria 1-3: true when the change was saved but its email failed. The failure is written to the log; the
// caller then returns the user to the request page with the "Saved. The notification email could not be sent." notice.
export function isSavedEmailNotSent(err: unknown, requestRef: string): boolean {
  if (!(err instanceof Error) || err.message !== SAVED_EMAIL_NOT_SENT_MESSAGE) return false;
  console.error(`Payment request ${requestRef}: change saved, notification email not sent (it stays in the outbox for a retry).`);
  return true;
}

// AB#PAM-15 R-25, criterion 1: the request page location that carries the saved-but-not-sent notice.
export function savedEmailNotSentLocation(requestRef: string): string {
  return `/payment-requests/${requestRef}?notice=${EMAIL_NOT_SENT_NOTICE}`;
}

export async function paymentDecisionRoutes({ req, url, send, store, mailer }: RouteContext): Promise<unknown> {
  // AB#ST-016 (FR-MPA-08, POP-01, VAL-01, VAL-02, BR-MPA-22): Approve. GET shows the Update Request form first when the
  // Request Reason or Requested Amount is empty (criterion 1), otherwise the Confirm Approval pop-up (criterion 2).
  // POST step=update saves the form (Next); POST step=confirm records the approval (criterion 3) through
  // recordPaymentRequestDecision, which checks the request state, the grant scope and the PMS email on the server.
  const prApprove = /^\/payment-requests\/(PA-\d{8}-\d{8})\/approve$/.exec(url.pathname);

  if (prApprove && (req.method === 'GET' || req.method === 'POST')) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const requestRef = prApprove[1];
    // AB#PAM-15 R-24 (D-002): any payment approval group member may act on any open request (no grant or owner scope).
    const row = store.listAllPaymentRequestQueue().find((r) => r.requestNumber === requestRef);
    if (!row) return send(404, 'Not found');
    const workflow = store.getPaymentRequestWorkflow(requestRef);
    // ST-028 AC4: a decided request takes no further action.
    // AB#ST-065, criterion 6: a POST on a decided request is a second decision, shown as "already submitted".
    if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) {
      return req.method === 'POST' ? send(409, alreadySubmittedPage(requestRef)) : send(403, 'Forbidden');
    }
    const actor = { name: user.name, email: user.email };
    const stored: UpdateRequestValues = {
      requestReason: workflow?.requestReason ?? '',
      otherDetail: workflow?.otherDetail ?? '',
      requestedAmount: workflow?.requestedAmount ?? '',
    };
    // AB#ST-016, criterion 1 (VAL-01, VAL-02, BR-MPA-22): the stored Request Reason and Requested Amount must pass the
    // shared Update Request validation before Approve. An empty value gives "A value is required"; a stored amount that
    // is not a number of 0 or more (or a reason outside the list) is reported as well. Used for the form (GET) and the
    // authoritative confirm (POST step=confirm), so a stored invalid value is never approved.
    const missingValues = (v: UpdateRequestValues): Record<string, string> => {
      const { errors } = validateUpdateRequestValues(v);
      const approveErrors: Record<string, string> = {};
      if (errors.requestReason) approveErrors.requestReason = errors.requestReason;
      if (errors.requestedAmount) approveErrors.requestedAmount = errors.requestedAmount;
      return approveErrors;
    };
    const showUpdate = (values: UpdateRequestValues, errors: Record<string, string>, code = 200) =>
      send(
        code,
        htmlPage(
          'Update Request',
          renderToStaticMarkup(
            createElement(UpdateRequestDialog, {
              requestRef,
              values,
              errors,
              action: `/payment-requests/${requestRef}/approve`,
              step: 'update',
              submitLabel: 'Next',
            })
          ),
          `/payment-requests/${requestRef}`,
          `<script>${UPDATE_REQUEST_SCRIPT}</script>`
        )
      );
    const sendApproveFailure = (err: unknown) => {
      // AB#ST-065, criterion 6: a second decision gets "A Decision Has Already Been Submitted".
      if (isAlreadySubmittedError(err)) return send(409, alreadySubmittedPage(requestRef));
      // Fixed messages only: database and mail details are not shown to the user.
      const message = err instanceof Error ? err.message : '';
      if (message === 'Payment request not found.') return send(404, 'Not found');
      if (message === 'Action not allowed.') return send(403, 'Forbidden');
      if (
        message === 'Invalid decision.' ||
        message === 'Invalid action.' ||
        message === 'Invalid payment request.' ||
        message === 'Invalid intake message.' ||
        message === 'Invalid decision note.' ||
        message === 'A value is required.'
      ) {
        return send(400, 'Bad request');
      }
      return send(502, 'The approval could not be completed. Try again later.');
    };

    if (req.method === 'GET') {
      const missing = missingValues(stored);
      if (Object.keys(missing).length > 0) {
        // AB#ST-016, criterion 1: the Update Request form opens first, with "A value is required" on each empty field.
        return showUpdate({ ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) }, missing);
      }
      // AB#ST-016, criterion 2 (POP-01); AB#PAM-14, U-18.2 G-PRD-32 (AC5): with both values set, the Confirm Approval
      // pop-up opens directly (no Update Request form first).: the Confirm Approval pop-up names the PMS requester address.
      const requesterEmail = extractAddress(store.getPaymentRequestOriginalEmail(requestRef)?.senderEmail ?? '');
      // AB#ST-016, criterion 3: the Confirm POST must carry the token issued with this pop-up.
      const confirmToken = issueApproveConfirmToken(requestRef, user.email);
      return send(
        200,
        htmlPage(
          'Confirm Approval',
          renderToStaticMarkup(createElement(ApproveConfirmDialog, { requestRef, requesterEmail, confirmToken })),
          `/payment-requests/${requestRef}`
        )
      );
    }

    // CSRF: a POST must come from this site.
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    const step = body.get('step') ?? '';
    if (step === 'update') {
      const submitted: UpdateRequestValues = {
        requestReason: (body.get('requestReason') ?? '').trim(),
        otherDetail: (body.get('otherDetail') ?? '').trim(),
        requestedAmount: (body.get('requestedAmount') ?? '').trim(),
      };
      // AB#ST-014, criteria 3-4 (VAL-01 to VAL-03): field messages are shown on the form; nothing is saved.
      const { errors, values } = validateUpdateRequestValues(submitted);
      if (Object.keys(errors).length > 0) return showUpdate(submitted, errors, 400);
      try {
        await recordPaymentRequestUpdate(
          store.path,
          requestRef,
          'Update Request',
          actor,
          {
            requestReason: values.requestReason,
            otherDetail: values.otherDetail,
            requestedAmount: values.requestedAmount,
            // The subaccount and payee account numbers are not part of this form; they are kept as stored.
            subaccountNumber: workflow?.subaccountNumber ?? '',
            payeeAccountNumber: workflow?.payeeAccountNumber ?? '',
          },
          process.env,
          mailer
        );
      } catch (err) {
        return sendApproveFailure(err);
      }
      // Next: the Confirm Approval pop-up opens (criterion 2).
      return send(303, '', { Location: `/payment-requests/${requestRef}/approve?step=confirm` });
    }
    if (step === 'confirm') {
      // AB#ST-016, criterion 1: the approval needs both values stored; otherwise the Update Request form is shown again.
      const missing = missingValues(stored);
      if (Object.keys(missing).length > 0) {
        return showUpdate({ ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) }, missing, 400);
      }
      // AB#ST-016, criterion 3: a Confirm without a token issued by the Confirm Approval pop-up (a direct POST) is not
      // recorded; the pop-up is opened again, which issues a fresh token.
      if (!verifyApproveConfirmToken(body.get('confirmToken') ?? '', requestRef, user.email)) {
        return send(303, '', { Location: `/payment-requests/${requestRef}/approve?step=confirm` });
      }
      try {
        // AB#ST-016, criterion 3 (AC1, AC2): the status, source, user, time and PMS amounts are stored and the decision
        // email to PMS is queued in recordPaymentRequestDecision, which also checks the request state on the server.
        // AB#PAM-11, criterion 5: the Decision Note of the Confirm Approval pop-up is saved and shown in History.
        await recordPaymentRequestDecision(
          store.path,
          requestRef,
          'Approve',
          actor,
          process.env,
          mailer,
          undefined,
          undefined,
          '',
          body.get('decisionNote') ?? ''
        );
      } catch (err) {
        // AB#PAM-15 R-25, criteria 1-2: the approval is saved; the user sees the request page with the notice.
        if (isSavedEmailNotSent(err, requestRef)) return send(303, '', { Location: savedEmailNotSentLocation(requestRef) });
        return sendApproveFailure(err);
      }
      return send(303, '', { Location: `/payment-requests/${requestRef}` });
    }
    return send(400, 'Bad request');
  }

  // AB#ST-018 (FR-MPA-09, POP-02, VAL-04, BR-MPA-22, BR-MPA-23): Reject. The steps are the same as Approve: the Update
  // Request form first (Next), then the Reason for Rejection (Next, 8-255 characters), then the Confirm Rejection pop-up
  // (Confirm). The Confirm POST records the rejection with the reason in recordPaymentRequestDecision.
  const prReject = /^\/payment-requests\/(PA-\d{8}-\d{8})\/reject$/.exec(url.pathname);

  if (prReject && (req.method === 'GET' || req.method === 'POST')) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const requestRef = prReject[1];
    // AB#PAM-15 R-24 (D-002): any payment approval group member may act on any open request (no grant or owner scope).
    const row = store.listAllPaymentRequestQueue().find((r) => r.requestNumber === requestRef);
    if (!row) return send(404, 'Not found');
    const workflow = store.getPaymentRequestWorkflow(requestRef);
    // ST-028 AC4: a decided request takes no further action.
    // AB#ST-065, criterion 6: a POST on a decided request is a second decision, shown as "already submitted".
    if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) {
      return req.method === 'POST' ? send(409, alreadySubmittedPage(requestRef)) : send(403, 'Forbidden');
    }
    const actor = { name: user.name, email: user.email };
    const stored: UpdateRequestValues = {
      requestReason: workflow?.requestReason ?? '',
      otherDetail: workflow?.otherDetail ?? '',
      requestedAmount: workflow?.requestedAmount ?? '',
    };
    // AB#ST-018, criterion 1 (BR-MPA-22, VAL-01, VAL-02): the stored Request Reason and Requested Amount must pass the
    // shared Update Request validation before Reject, as for Approve. Used for the form and for each later step.
    const missingValues = (v: UpdateRequestValues): Record<string, string> => {
      const { errors } = validateUpdateRequestValues(v);
      const rejectErrors: Record<string, string> = {};
      if (errors.requestReason) rejectErrors.requestReason = errors.requestReason;
      if (errors.requestedAmount) rejectErrors.requestedAmount = errors.requestedAmount;
      return rejectErrors;
    };
    const showUpdate = (values: UpdateRequestValues, errors: Record<string, string>, code = 200) =>
      send(
        code,
        htmlPage(
          'Update Request',
          renderToStaticMarkup(
            createElement(UpdateRequestDialog, {
              requestRef,
              values,
              errors,
              action: `/payment-requests/${requestRef}/reject`,
              step: 'update',
              submitLabel: 'Next',
            })
          ),
          `/payment-requests/${requestRef}`,
          `<script>${UPDATE_REQUEST_SCRIPT}</script>`
        )
      );
    const showReason = (reason: string, error: string | undefined, code = 200) =>
      send(
        code,
        htmlPage(
          'Reject Payment Request',
          renderToStaticMarkup(createElement(RejectReasonDialog, { requestRef, reason, error })),
          `/payment-requests/${requestRef}`
        )
      );
    const showConfirm = (reason: string) => {
      const requesterEmail = extractAddress(store.getPaymentRequestOriginalEmail(requestRef)?.senderEmail ?? '');
      // AB#ST-018, criterion 3: the Confirm POST must carry the token issued with this pop-up.
      const confirmToken = issueRejectConfirmToken(requestRef, user.email);
      return send(
        200,
        htmlPage(
          'Confirm Rejection',
          renderToStaticMarkup(createElement(RejectConfirmDialog, { requestRef, requesterEmail, reason, confirmToken })),
          `/payment-requests/${requestRef}`
        )
      );
    };
    const sendRejectFailure = (err: unknown) => {
      // AB#ST-065, criterion 6: a second decision gets "A Decision Has Already Been Submitted".
      if (isAlreadySubmittedError(err)) return send(409, alreadySubmittedPage(requestRef));
      // Fixed messages only: database and mail details are not shown to the user.
      const message = err instanceof Error ? err.message : '';
      if (message === 'Payment request not found.') return send(404, 'Not found');
      if (message === 'Action not allowed.') return send(403, 'Forbidden');
      if (
        message === 'Invalid decision.' ||
        message === 'Invalid action.' ||
        message === 'Invalid payment request.' ||
        message === 'Invalid intake message.' ||
        message === 'Invalid rejection reason.' ||
        message === 'Invalid decision note.' ||
        message === 'A value is required.'
      ) {
        return send(400, 'Bad request');
      }
      return send(502, 'The rejection could not be completed. Try again later.');
    };

    if (req.method === 'GET') {
      const missing = missingValues(stored);
      const formValues = { ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) };
      // AB#ST-018, criterion 1: the Update Request form opens first, with "A value is required" on each empty field.
      if (Object.keys(missing).length > 0) return showUpdate(formValues, missing);
      // AB#PAM-14, U-18.2 G-PRD-32 (AC5): with both values set, the Reason for Rejection pop-up opens directly.
      return showReason('', undefined);
    }

    // CSRF: a POST must come from this site.
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    const step = body.get('step') ?? '';
    if (step === 'update') {
      const submitted: UpdateRequestValues = {
        requestReason: (body.get('requestReason') ?? '').trim(),
        otherDetail: (body.get('otherDetail') ?? '').trim(),
        requestedAmount: (body.get('requestedAmount') ?? '').trim(),
      };
      // AB#ST-014, criteria 3-4 (VAL-01 to VAL-03): field messages are shown on the form; nothing is saved.
      const { errors, values } = validateUpdateRequestValues(submitted);
      if (Object.keys(errors).length > 0) return showUpdate(submitted, errors, 400);
      try {
        await recordPaymentRequestUpdate(
          store.path,
          requestRef,
          'Update Request',
          actor,
          {
            requestReason: values.requestReason,
            otherDetail: values.otherDetail,
            requestedAmount: values.requestedAmount,
            // The subaccount and payee account numbers are not part of this form; they are kept as stored.
            subaccountNumber: workflow?.subaccountNumber ?? '',
            payeeAccountNumber: workflow?.payeeAccountNumber ?? '',
          },
          process.env,
          mailer
        );
      } catch (err) {
        return sendRejectFailure(err);
      }
      // Next: the Reason for Rejection pop-up opens.
      return send(303, '', { Location: `/payment-requests/${requestRef}/reject?step=reason` });
    }
    if (step === 'reason') {
      // AB#ST-018, criterion 2 (VAL-04): the reason is required and 8-255 characters; otherwise it is shown again with the message.
      const reason = (body.get('rejectionReason') ?? '').trim();
      const reasonError = validateRejectReason(reason);
      if (reasonError !== undefined) return showReason(reason, reasonError, 400);
      const missing = missingValues(stored);
      if (Object.keys(missing).length > 0) {
        return showUpdate({ ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) }, missing, 400);
      }
      // AB#ST-018, criterion 3 (POP-02): the Confirm Rejection pop-up names the PMS requester address.
      return showConfirm(reason);
    }
    if (step === 'confirm') {
      // AB#ST-018, criterion 4: the reason is checked again on the server before any write.
      const reason = (body.get('rejectionReason') ?? '').trim();
      if (validateRejectReason(reason) !== undefined) return send(400, 'Bad request');
      const missing = missingValues(stored);
      if (Object.keys(missing).length > 0) {
        return showUpdate({ ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) }, missing, 400);
      }
      // AB#ST-018, criterion 3: a Confirm without a token issued by the Confirm Rejection pop-up (a direct POST) is not
      // recorded; the pop-up is shown again with a fresh token.
      if (!verifyRejectConfirmToken(body.get('confirmToken') ?? '', requestRef, user.email)) return showConfirm(reason);
      try {
        // AB#ST-018, criterion 4 (AC4, BR-MPA-23): the status Rejected, the reason, the user and time are stored, and the
        // decision email to PMS is queued in recordPaymentRequestDecision, which also checks the request state on the server.
        // AB#PAM-11, criterion 5: the Decision Note of the Confirm Rejection pop-up is saved and shown in History.
        await recordPaymentRequestDecision(
          store.path,
          requestRef,
          'Reject',
          actor,
          process.env,
          mailer,
          new Date(),
          DECISION_SOURCE_IN_APP,
          reason,
          body.get('decisionNote') ?? ''
        );
      } catch (err) {
        // AB#PAM-15 R-25, criteria 1-2: the rejection is saved; the user sees the request page with the notice.
        if (isSavedEmailNotSent(err, requestRef)) return send(303, '', { Location: savedEmailNotSentLocation(requestRef) });
        return sendRejectFailure(err);
      }
      return send(303, '', { Location: `/payment-requests/${requestRef}` });
    }
    return send(400, 'Bad request');
  }

  // AB#ST-019 (FR-MPA-10, POP-03, VAL-05, BR-MPA-23): Cancel a payment request. GET shows the Confirm Cancellation pop-up.
  // POST checks the Reason for Cancellation (8-255 characters, on the server) and records the cancellation through
  // recordPaymentRequestDecision: status Cancelled, reason, user, time and decision source, and no email to PMS.
  const prCancel = /^\/payment-requests\/(PA-\d{8}-\d{8})\/cancel$/.exec(url.pathname);

  if (prCancel && (req.method === 'GET' || req.method === 'POST')) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const requestRef = prCancel[1];
    // AB#PAM-14, G-PRD-35 (D-002), AC6-AC7: anyone in the payment approval group may cancel an open request, including an
    // overdue Needs Routing request, so the lookup is not limited to the actor's grants (no owner-only check either).
    const row = store.listAllPaymentRequestQueue().find((r) => r.requestNumber === requestRef);
    if (!row) return send(404, 'Not found');
    const workflow = store.getPaymentRequestWorkflow(requestRef);
    // ST-028 AC4: a decided request takes no further action.
    // AB#ST-065, criterion 6: a POST on a decided request is a second decision, shown as "already submitted".
    if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) {
      return req.method === 'POST' ? send(409, alreadySubmittedPage(requestRef)) : send(403, 'Forbidden');
    }
    const showCancel = (reason: string, error: string | undefined, code = 200) =>
      send(
        code,
        htmlPage(
          'Confirm Cancellation',
          renderToStaticMarkup(createElement(CancelDialog, { requestRef, reason, error })),
          `/payment-requests/${requestRef}`
        )
      );
    if (req.method === 'GET') return showCancel('', undefined);

    // CSRF: a POST must come from this site.
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    // AB#ST-019, criterion 2 (VAL-05): the reason is required and 8-255 characters; otherwise the pop-up is shown again.
    const reason = (body.get('cancelReason') ?? '').trim();
    const reasonError = validateRejectReason(reason);
    if (reasonError !== undefined) return showCancel(reason, reasonError, 400);
    try {
      // AB#ST-019, criterion 3: the Cancelled status, reason, user, time and source are stored; no email to PMS is queued.
      await recordPaymentRequestDecision(
        store.path,
        requestRef,
        'Cancel',
        { name: user.name, email: user.email },
        process.env,
        mailer,
        new Date(),
        DECISION_SOURCE_IN_APP,
        reason
      );
    } catch (err) {
      // AB#ST-065, criterion 6: a second decision gets "A Decision Has Already Been Submitted".
      if (isAlreadySubmittedError(err)) return send(409, alreadySubmittedPage(requestRef));
      // Fixed messages only: database and mail details are not shown to the user.
      const message = err instanceof Error ? err.message : '';
      if (message === 'Payment request not found.') return send(404, 'Not found');
      if (message === 'Action not allowed.') return send(403, 'Forbidden');
      if (
        message === 'Invalid decision.' ||
        message === 'Invalid payment request.' ||
        message === 'Invalid rejection reason.' ||
        message === 'A value is required.'
      ) {
        return send(400, 'Bad request');
      }
      return send(502, 'The cancellation could not be completed. Try again later.');
    }
    return send(303, '', { Location: `/payment-requests/${requestRef}` });
  }

  return NEXT;
}
