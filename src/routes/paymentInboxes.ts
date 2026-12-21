import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { FEATURE_MPA_ROUTING_GROUP, homeShell } from '../layout';
import { GrantProgramRoutingForm, PaymentReviewInboxes } from '../PaymentReviewInboxes';
import { defaultPageSize, gridPaging } from '../Pager';
import type { GridPaging } from '../Pager';
import { REFERENCE_LIST, readReferenceList } from '../configTables';
import {
  MAX_INBOX_EMAIL_ROWS,
  countPaymentReviewInboxGroups,
  grantProgramCodesByName,
  listAddableGrantPrograms,
  readInboxEmailDomain,
  readPaymentReviewInboxGroup,
  readPaymentReviewInboxGroups,
  saveGrantProgramInboxes,
} from '../paymentReviewInbox';
import type { PaymentReviewInboxGroup } from '../paymentReviewInbox';
import { currentGroups, currentUser, isSameSiteRequest } from './access';
import { NEXT, RouteContext, readBody } from './context';

export async function paymentInboxRoutes({ req, url, send, store }: RouteContext): Promise<unknown> {
  // AB#ST-008 (FR-MGT-08, PF-07) / AB#ST-031 (BR-MPA-80): Payment Review Inboxes. The group check is in ACTION_POLICY
  // (FEATURE_MPA); each POST is same-site checked and validated again in paymentReviewInbox.ts (program eligibility,
  // email and domain). The list is the All Payment Review Inboxes grid; ?add=1 opens Add Grant Program Routing and
  // ?edit=<grant program> opens Update Grant Program Routing.
  type InboxFormState = { mode: 'add' | 'edit'; program: string; emails: string[]; errors: Record<string, string> };
  // AB#P-12b, criterion 4 (FR-GRID-03): one page of the grid, with its paging and the total number of programs.
  type GridView = { query: string; program: string; paging: GridPaging; total: number; groups: PaymentReviewInboxGroup[] };

  // AB#P-12b, criterion 4: the owner emails must be in PAM_ALLOWED_EMAIL_DOMAIN (the same setting sign-in uses).
  const inboxesPage = (notice: string, form?: InboxFormState, canChange = true, grid?: GridView) => {
    if (form) {
      const title = form.mode === 'add' ? 'Add Inbox' : 'Update Inbox Address';
      return homeShell(
        title,
        renderToStaticMarkup(
          createElement(GrantProgramRoutingForm, {
            mode: form.mode,
            programs: form.mode === 'add' ? listAddableGrantPrograms(store.path) : [],
            program: form.program,
            emails: form.emails,
            errors: form.errors,
            domain: readInboxEmailDomain(),
          })
        ),
        ''
      );
    }
    return homeShell(
      'Payment Review Inboxes',
      renderToStaticMarkup(
        createElement(PaymentReviewInboxes, {
          groups: grid?.groups ?? [],
          notice,
          canChange,
          query: grid?.query ?? '',
          program: grid?.program ?? '',
          // AB#PAM-14, G-MGT-40 / AC4: the grant program codes, from the grant-program reference list ("CODE - NAME").
          codes: grantProgramCodesByName(readReferenceList(store.path, REFERENCE_LIST.grantProgram)),
          paging: grid?.paging,
          total: grid?.total,
        })
      ),
      ''
    );
  };

  // AB#ST-008, criteria 1-2 and 5-6: the grid; ?add=1 opens the Add Grant Program Routing form; ?edit=<program> the update form.
  if (req.method === 'GET' && url.pathname === '/payment-review-inboxes') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    if (url.searchParams.get('add') === '1') {
      return send(200, inboxesPage('', { mode: 'add', program: '', emails: [''], errors: {} }));
    }
    const editProgram = (url.searchParams.get('edit') ?? '').slice(0, 200);
    if (editProgram !== '') {
      const group = readPaymentReviewInboxGroup(store.path, editProgram);
      if (!group) return send(404, 'Not found');
      return send(200, inboxesPage('', { mode: 'edit', program: group.grantProgram, emails: group.emails, errors: {} }));
    }
    const notice = url.searchParams.get('notice');
    const statusNotice = notice === 'saved' ? 'Grant Program Routing saved.' : '';
    // AB#P-12b, criterion 1 and keyword search: the grid is filtered, counted and paged in SQL (q, page, size).
    const query = (url.searchParams.get('q') ?? '').slice(0, 100);
    // AB#PAM-14, G-MGT-38: the GRANT PROGRAM filter (program) narrows the grid in SQL too.
    const program = (url.searchParams.get('program') ?? '').slice(0, 100);
    const total = countPaymentReviewInboxGroups(store.path, query, program);
    const paging = gridPaging(url.searchParams, '/payment-review-inboxes', total, defaultPageSize('other'));
    const groups = readPaymentReviewInboxGroups(store.path, query, paging.win.start, paging.pageSize, program);
    // AB#ST-024, criterion 1: the grid is shown to viewers; the Add and Update controls only to FEATURE_MPA_ROUTING.
    return send(
      200,
      inboxesPage(statusNotice, undefined, currentGroups(req).has(FEATURE_MPA_ROUTING_GROUP), { query, program, paging, total, groups })
    );
  }

  // The former standalone Add page now opens the Add Grant Program Routing form.
  if (req.method === 'GET' && url.pathname === '/payment-review-inboxes/add') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    return send(303, '', { Location: '/payment-review-inboxes?add=1' });
  }

  // AB#ST-008, criteria 2-5 (FR-MGT-08, AC5): the Add / Update Grant Program Routing form. Add New Email and Delete change
  // the rows and re-show the form; Save validates every row on the server and saves them (nothing is saved on errors).
  if (req.method === 'POST' && url.pathname === '/payment-review-inboxes/save') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req, 20_000);
    const mode: 'add' | 'edit' = body.get('mode') === 'edit' ? 'edit' : 'add';
    const program = (body.get('grantProgram') ?? '').slice(0, 200);
    // The submitted rows are never truncated: a submission over the row limit is refused and the form is shown again
    // with its rows and an error (the body itself is capped by readBody).
    const submittedEmails = body.getAll('email');
    const rows = submittedEmails.length > 0 ? submittedEmails : [''];
    const step = body.get('step') ?? '';
    const showForm = (formRows: string[], errors: Record<string, string> = {}, code = 200) =>
      send(code, inboxesPage('', { mode, program, emails: formRows, errors }));
    // AB#ST-008, criterion 4: more rows than the form can hold is refused before anything is saved.
    if (submittedEmails.length > MAX_INBOX_EMAIL_ROWS) {
      return showForm(rows, { form: `A grant program can have up to ${MAX_INBOX_EMAIL_ROWS} email addresses.` }, 400);
    }
    // AB#ST-008, criterion 4: at the row limit Add New Email is refused with a message; the rows are kept.
    if (step === 'add-email') {
      if (rows.length >= MAX_INBOX_EMAIL_ROWS) {
        return showForm(rows, { form: `A grant program can have up to ${MAX_INBOX_EMAIL_ROWS} email addresses.` });
      }
      return showForm([...rows, '']);
    }
    const removeRow = /^remove:(\d{1,3})$/.exec(step);
    if (removeRow) {
      // A form keeps at least one Email row.
      const index = Number(removeRow[1]);
      const kept = rows.filter((_, i) => i !== index);
      return showForm(kept.length > 0 ? kept : rows);
    }
    if (step !== 'save') return send(400, 'Bad request');
    const result = saveGrantProgramInboxes(store.path, mode, { grantProgram: program, emails: rows }, { name: user.name, email: user.email }, readInboxEmailDomain(), new Date());
    if (!result.ok) return showForm(rows, result.errors, 400);
    return send(303, '', { Location: '/payment-review-inboxes?notice=saved' });
  }

  return NEXT;
}
