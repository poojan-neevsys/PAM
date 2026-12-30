import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { htmlPage } from '../layout';
import { formatAmountValue } from '../PaymentRequestDetail';
import { recordPaymentRequestUpdate } from '../mpaDecision';
import { RETURN_OF_FUNDS_OPTIONS, RETURN_OF_FUNDS_REOPEN_OPTION, RETURN_OF_FUNDS_REQUIRED_MESSAGE, isDecidedRequest, validateUpdateRequestValues } from '../paymentRequestAlerts';
import type { UpdateRequestValues } from '../paymentRequestAlerts';
import { extractAddress } from '../mpaIntake';
import { RETURN_OF_FUNDS_SCRIPT, ReturnOfFundsDialog } from '../ReturnOfFundsDialog';
import type { ReturnOfFundsDialogProps } from '../ReturnOfFundsDialog';
import { UPDATE_REQUEST_SCRIPT, UpdateRequestDialog } from '../UpdateRequestDialog';
import type { UpdateRequestDialogProps } from '../UpdateRequestDialog';
import { ROUTING_UPDATED_NOTICE, UPDATE_ROUTING_SCRIPT, UpdateRoutingDialog } from '../UpdateRoutingDialog';
import type { UpdateRoutingDialogProps } from '../UpdateRoutingDialog';
import { matchUpdateRouting, readUpdateRoutingStored, validateUpdateRoutingValues } from '../mpaUpdateRouting';
import type { UpdateRoutingValues } from '../mpaUpdateRouting';
import { issueReopenAck, verifyReopenAck } from '../returnOfFundsAck';
import { currentUser, isSameSiteRequest } from './access';
import { NEXT, RouteContext, readBody } from './context';
import { isSavedEmailNotSent, savedEmailNotSentLocation } from './paymentDecisions';

export async function paymentUpdateRoutes({ req, url, send, store, mailer }: RouteContext): Promise<unknown> {
  // AB#ST-014 (FR-MPA-06, POP-08, VAL-01 to VAL-03, BR-MPA-30): the Update Request pop-up. GET shows it with the stored
  // values; POST validates them on the server and saves them through recordPaymentRequestUpdate, which checks the
  // request state and logs every changed field in the request history (AC5).
  const prUpdateRequest = /^\/payment-requests\/(PA-\d{8}-\d{8})\/update-request$/.exec(url.pathname);

  if (prUpdateRequest && (req.method === 'GET' || req.method === 'POST')) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const requestRef = prUpdateRequest[1];
    // AB#PAM-15 R-24 (D-002): any payment approval group member may act on any open request (no grant or owner scope).
    const row = store.listAllPaymentRequestQueue().find((r) => r.requestNumber === requestRef);
    if (!row) return send(404, 'Not found');
    const workflow = store.getPaymentRequestWorkflow(requestRef);
    // ST-028 AC4: a decided request takes no further action.
    if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) return send(403, 'Forbidden');
    const showUpdatePage = (props: UpdateRequestDialogProps, code = 200) =>
      send(
        code,
        htmlPage(
          'Update Request',
          renderToStaticMarkup(createElement(UpdateRequestDialog, props)),
          `/payment-requests/${requestRef}`,
          `<script>${UPDATE_REQUEST_SCRIPT}</script>`
        )
      );
    if (req.method === 'GET') {
      // AB#ST-014, criterion 4: the requested amount is shown as currency (the same format as the detail page).
      return showUpdatePage({
        requestRef,
        values: {
          requestReason: workflow?.requestReason ?? '',
          otherDetail: workflow?.otherDetail ?? '',
          requestedAmount: formatAmountValue(workflow?.requestedAmount ?? ''),
        },
      });
    }
    // CSRF: a POST must come from this site.
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    const submitted: UpdateRequestValues = {
      requestReason: (body.get('requestReason') ?? '').trim(),
      otherDetail: (body.get('otherDetail') ?? '').trim(),
      requestedAmount: (body.get('requestedAmount') ?? '').trim(),
    };
    // AB#ST-014, criteria 3-4 (VAL-01 to VAL-03): field messages are shown on the form; nothing is saved.
    const { errors, values } = validateUpdateRequestValues(submitted);
    if (Object.keys(errors).length > 0) return showUpdatePage({ requestRef, values: submitted, errors }, 400);
    try {
      await recordPaymentRequestUpdate(
        store.path,
        requestRef,
        'Update Request',
        { name: user.name, email: user.email },
        {
          requestReason: values.requestReason,
          otherDetail: values.otherDetail,
          requestedAmount: values.requestedAmount,
          // The subaccount and payee account numbers are not part of this pop-up; they are kept as stored.
          subaccountNumber: workflow?.subaccountNumber ?? '',
          payeeAccountNumber: workflow?.payeeAccountNumber ?? '',
        },
        process.env,
        mailer
      );
    } catch (err) {
      // Fixed messages only: database and mail details are not shown to the user.
      const message = err instanceof Error ? err.message : '';
      if (message === 'Payment request not found.') return send(404, 'Not found');
      if (message === 'Action not allowed.') return send(403, 'Forbidden');
      if (
        message === 'Invalid action.' ||
        message === 'Invalid payment request.' ||
        message === 'Invalid intake message.' ||
        message === 'A value is required.'
      ) {
        return send(400, 'Bad request');
      }
      return send(502, 'The request could not be updated. Try again later.');
    }
    return send(303, '', { Location: `/payment-requests/${requestRef}` });
  }

  // AB#ST-015 (FR-MPA-07, PF-05, POP-06, POP-07, VAL-07 to VAL-10, BR-MPA-65): the Update Routing Info pop-up. GET shows
  // the choice. POST steps: add-owner and remove:<row> change the owners list, back returns to the choice, next validates
  // the values and shows the match, confirm matches them again on the server and saves them through
  // recordPaymentRequestUpdate (routing re-run, In Review, history and owner emails).
  const prUpdateRouting = /^\/payment-requests\/(PA-\d{8}-\d{8})\/update-routing$/.exec(url.pathname);

  if (prUpdateRouting && (req.method === 'GET' || req.method === 'POST')) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const requestRef = prUpdateRouting[1];
    // AB#PAM-15 R-24 (D-002): any payment approval group member may act on any open request (no grant or owner scope).
    const row = store.listAllPaymentRequestQueue().find((r) => r.requestNumber === requestRef);
    if (!row) return send(404, 'Not found');
    const workflow = store.getPaymentRequestWorkflow(requestRef);
    // ST-028 AC4: a decided request takes no further action.
    if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) return send(403, 'Forbidden');
    const stored = readUpdateRoutingStored(store.path, requestRef);
    const showRouting = (props: UpdateRoutingDialogProps, code = 200) =>
      // AB#PAM-14, G-PRD-23: the page title is "Update Routing" (the pop-up title).
      // AB#PAM-14, G-PRD-25 (AC3): the choose view includes UPDATE_ROUTING_SCRIPT so selecting a radio reveals its fields.
      send(
        code,
        htmlPage(
          'Update Routing',
          renderToStaticMarkup(createElement(UpdateRoutingDialog, props)),
          `/payment-requests/${requestRef}`,
          props.view === 'choose' ? `<script>${UPDATE_ROUTING_SCRIPT}</script>` : ''
        )
      );
    if (req.method === 'GET') {
      // Both options start unselected; the owners list starts with the owners stored on the request.
      return showRouting({
        requestRef,
        view: 'choose',
        values: { routingOption: '', documentNumber: '', subaccountNumber: '', payeeAccountNumber: '', owners: stored.owners },
      });
    }
    // CSRF: a POST must come from this site.
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    const option = body.get('routingOption') ?? '';
    const submitted: UpdateRoutingValues = {
      routingOption: option === 'documentNumber' || option === 'subaccount' ? option : '',
      documentNumber: (body.get('documentNumber') ?? '').trim(),
      subaccountNumber: (body.get('subaccountNumber') ?? '').trim(),
      payeeAccountNumber: (body.get('payeeAccountNumber') ?? '').trim(),
      owners: body.getAll('owner').map((o) => o.trim()),
    };
    const showChoice = (values: UpdateRoutingValues, errors: Record<string, string> = {}, code = 200) =>
      showRouting({ requestRef, view: 'choose', values, errors }, code);
    const step = body.get('step') ?? '';
    if (step === 'add-owner') return showChoice({ ...submitted, owners: [...submitted.owners, ''] });
    const removeRow = /^remove:(\d{1,3})$/.exec(step);
    if (removeRow) {
      const index = Number(removeRow[1]);
      return showChoice({ ...submitted, owners: submitted.owners.filter((_, i) => i !== index) });
    }
    if (step === 'back') return showChoice(submitted);
    if (step === 'next' || step === 'confirm') {
      // AB#ST-015, criteria 1-4 (VAL-07 to VAL-10): the values are validated on the server before any match or write.
      const { errors, values } = validateUpdateRoutingValues(submitted);
      if (Object.keys(errors).length > 0) return showChoice(submitted, errors, 400);
      // AB#ST-015, criteria 2 and 5: no match gives blank details and a disabled Confirm.
      const match = matchUpdateRouting(store.path, values);
      if (step === 'next') return showRouting({ requestRef, view: 'confirm', values, match });
      // AB#ST-015, criterion 5: Confirm is refused without a match.
      if (match === null) return send(400, 'Bad request');
      try {
        await recordPaymentRequestUpdate(
          store.path,
          requestRef,
          'Update Routing',
          { name: user.name, email: user.email },
          {
            documentNumber: match.documentNumber,
            recipientName: [...new Set(match.grants.map((g) => g.recipient).filter((r) => r !== ''))].join(', '),
            // The amount is kept as stored; the routing does not change it.
            requestedAmount: stored.requestedAmount,
            // The subaccount and payee account numbers change only for the subaccount option.
            subaccountNumber: values.routingOption === 'subaccount' ? values.subaccountNumber : stored.subaccountNumber,
            payeeAccountNumber: values.routingOption === 'subaccount' ? values.payeeAccountNumber : stored.payeeAccountNumber,
            // AB#ST-015, criterion 2: Confirm saves the owners of the match, the same list the confirmation shows.
            ownerEmails: match.owners,
          },
          process.env,
          mailer
        );
      } catch (err) {
        // AB#PAM-15 R-25, criteria 1-2: the routing is saved; the user sees the request page with the notice.
        // AB#R-62, criterion 1: a saved routing whose email failed shows the updated request with the yellow notice.
        if (isSavedEmailNotSent(err, requestRef)) return send(303, '', { Location: savedEmailNotSentLocation(requestRef) });
        // AB#R-62, criterion 4: any other failure (the save itself) keeps the red error message below.
        // Fixed messages only: database and mail details are not shown to the user.
        const message = err instanceof Error ? err.message : '';
        if (message === 'Payment request not found.') return send(404, 'Not found');
        if (message === 'Action not allowed.') return send(403, 'Forbidden');
        if (message === 'Invalid action.' || message === 'Invalid payment request.' || message === 'Invalid intake message.') {
          return send(400, 'Bad request');
        }
        return send(502, 'The request could not be updated. Try again later.');
      }
      // AB#PAM-14, G-PRD-27 (AC7): the detail page shows the "Action completed" message after the update.
      return send(303, '', { Location: `/payment-requests/${requestRef}?notice=${ROUTING_UPDATED_NOTICE}` });
    }
    return send(400, 'Bad request');
  }

  // AB#ST-020 (FR-MPA-11, POP-04, POP-05, VAL-06, BR-MPA-22 to BR-MPA-26): the Confirm Return of Funds pop-ups.
  // The Update Request form comes first when the Request Reason or Requested Amount is empty; then the Return of
  // Funds pop-up; the reopen option shows the Action Required notice first. The response is recorded by
  // recordPaymentRequestUpdate, which checks the request state and the owners again on the server.
  const prConfirm = /^\/payment-requests\/(PA-\d{8}-\d{8})\/confirm-return-of-funds$/.exec(url.pathname);

  if (prConfirm && (req.method === 'GET' || req.method === 'POST')) {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const requestRef = prConfirm[1];
    // AB#PAM-14, G-PRD-35 (D-002): any payment approval group member may confirm on any open request (no grant scope).
    const row = store.listAllPaymentRequestQueue().find((r) => r.requestNumber === requestRef);
    if (!row) return send(404, 'Not found');
    const workflow = store.getPaymentRequestWorkflow(requestRef);
    // ST-028 AC4: a decided request takes no further action.
    if (isDecidedRequest({ status: workflow?.status ?? '', decision: row.decision })) return send(403, 'Forbidden');
    const actor = { name: user.name, email: user.email };
    const showPage = (props: ReturnOfFundsDialogProps, code = 200) =>
      send(
        code,
        htmlPage(
          'Confirm Return of Funds',
          renderToStaticMarkup(createElement(ReturnOfFundsDialog, props)),
          `/payment-requests/${requestRef}`,
          props.view === 'confirm' ? `<script>${RETURN_OF_FUNDS_SCRIPT}</script>` : ''
        )
      );
    // AB#PAM-14, U-18.2 G-PRD-31 (FR-MPA-08, FR-MPA-06, BR-MPA-22): the Update Request form comes first when the Request
    // Reason or Requested Amount is empty; it is the shared Update Request form, labelled Next.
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
              action: `/payment-requests/${requestRef}/confirm-return-of-funds`,
              step: 'update',
              submitLabel: 'Next',
            })
          ),
          `/payment-requests/${requestRef}`,
          `<script>${UPDATE_REQUEST_SCRIPT}</script>`
        )
      );
    // AB#ST-020, criterion 1 (VAL-06), AB#PAM-14 G-PRD-31: the Request Reason and Requested Amount are checked with the
    // shared Update Request validation; only their messages are used here.
    const missingValues = (v: UpdateRequestValues): Record<string, string> => {
      const { errors } = validateUpdateRequestValues(v);
      const rofErrors: Record<string, string> = {};
      if (errors.requestReason) rofErrors.requestReason = errors.requestReason;
      if (errors.requestedAmount) rofErrors.requestedAmount = errors.requestedAmount;
      return rofErrors;
    };
    const sendUpdateFailure = (err: unknown) => {
      // Fixed messages only: database and mail details are not shown to the user.
      const message = err instanceof Error ? err.message : '';
      if (message === 'Payment request not found.') return send(404, 'Not found');
      if (message === 'Action not allowed.') return send(403, 'Forbidden');
      if (
        message === 'Invalid action.' ||
        message === 'Invalid payment request.' ||
        message === 'Invalid intake message.' ||
        message === 'Invalid decision note.' ||
        message === 'A value is required.'
      ) {
        return send(400, 'Bad request');
      }
      return send(502, 'The request could not be updated. Try again later.');
    };

    if (req.method === 'GET') {
      const stored: UpdateRequestValues = {
        requestReason: workflow?.requestReason ?? '',
        otherDetail: workflow?.otherDetail ?? '',
        requestedAmount: workflow?.requestedAmount ?? '',
      };
      const missing = missingValues(stored);
      // AB#PAM-14, U-18.2 G-PRD-31 (AC3): the Update Request form opens first when a value is empty.
      if (Object.keys(missing).length > 0) {
        return showUpdate({ ...stored, requestedAmount: formatAmountValue(stored.requestedAmount) }, missing);
      }
      // AB#ST-020, criterion 4 (POP-05): choosing the reopen option (GET ?choice=reopen) shows the Action Required
      // notice first. Its OK returns here with ack=1, and the confirm view keeps the reopen option selected.
      // AB#ST-020, criterion 4: the OK of the notice must carry a token the server issued for this request and user.
      const reopenChosen = url.searchParams.get('choice') === 'reopen';
      const ackParam = (url.searchParams.get('ack') ?? '').slice(0, 100);
      const ackValid = reopenChosen && verifyReopenAck(ackParam, requestRef, user.email);
      if (reopenChosen && !ackValid) {
        return showPage({ requestRef, view: 'action-required', ackToken: issueReopenAck(requestRef, user.email) });
      }
      // AB#PAM-14, U-18.2 G-PRD-28 (AC1): the confirm view names the PMS requester address.
      const requesterEmail = extractAddress(store.getPaymentRequestOriginalEmail(requestRef)?.senderEmail ?? '');
      return showPage({
        requestRef,
        view: 'confirm',
        requesterEmail,
        selected: reopenChosen ? RETURN_OF_FUNDS_REOPEN_OPTION : '',
        ackToken: ackValid ? ackParam : '',
      });
    }

    // CSRF: a POST must come from this site.
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req, 20_000);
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
        return sendUpdateFailure(err);
      }
      return send(303, '', { Location: `/payment-requests/${requestRef}/confirm-return-of-funds` });
    }
    if (step === 'confirm') {
      // AB#ST-020, criterion 3 (BR-MPA-25): exactly one Response to Request is required; duplicate fields are refused.
      const responses = body.getAll('responseToRequest');
      const response = responses.length === 1 ? (responses[0] ?? '') : '';
      const ackValid = verifyReopenAck(body.get('ack') ?? '', requestRef, user.email);
      if (!RETURN_OF_FUNDS_OPTIONS.includes(response)) {
        return showPage({ requestRef, view: 'confirm', errors: { responseToRequest: RETURN_OF_FUNDS_REQUIRED_MESSAGE } }, 400);
      }
      // AB#ST-020, criterion 4 (POP-05): the reopen option is recorded only with a server-issued acknowledgement of the
      // Action Required notice; otherwise the notice is shown again.
      if (response === RETURN_OF_FUNDS_REOPEN_OPTION && !ackValid) {
        return showPage({ requestRef, view: 'action-required', ackToken: issueReopenAck(requestRef, user.email) });
      }
      try {
        // Only the validated option is passed on, never the raw form.
        await recordPaymentRequestUpdate(
          store.path,
          requestRef,
          'Confirm Return of Funds',
          actor,
          // AB#PAM-11, criterion 5: the Decision Note of the Confirm Return of Funds pop-up is saved and shown in History.
          { responseToRequest: response, decisionNote: body.get('decisionNote') ?? '' },
          process.env,
          mailer
        );
      } catch (err) {
        // AB#PAM-15 R-25, criteria 1-2: the return of funds is saved; the user sees the request page with the notice.
        if (isSavedEmailNotSent(err, requestRef)) return send(303, '', { Location: savedEmailNotSentLocation(requestRef) });
        return sendUpdateFailure(err);
      }
      return send(303, '', { Location: `/payment-requests/${requestRef}` });
    }
    return send(400, 'Bad request');
  }

  return NEXT;
}
