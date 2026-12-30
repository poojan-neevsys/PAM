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
  grantProgramFilterOptions,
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
  // email and domain). The list is the All Payment Review Inboxes grid; ?add=1 opens the Add Inbox dialog and
  // ?edit=<grant program> the Update Inbox Address dialog, both as modals over the grid (AB#PAM-14, G-MGT-43).
  type InboxFormState = { mode: 'add' | 'edit'; program: string; emails: string[]; errors: Record<string, string> };
  // AB#P-12b, criterion 4 (FR-GRID-03): one page of the grid, with its paging and the total number of programs.
  type GridView = { query: string; programs: string[]; paging: GridPaging; total: number; groups: PaymentReviewInboxGroup[] };

  // AB#R-75, criteria 1-3: the grid for the given query parameters (keyword q, GRANT PROGRAM filter as one or more program
  // names, page and size), filtered, counted and paged in SQL.
  const readGrid = (params: URLSearchParams): GridView => {
    const query = (params.get('q') ?? '').slice(0, 100);
    const programs = params
      .getAll('program')
      .map((p) => p.slice(0, 200))
      .filter((p) => p.trim() !== '')
      .slice(0, 100);
    const total = countPaymentReviewInboxGroups(store.path, query, programs);
    const paging = gridPaging(params, '/payment-review-inboxes', total, defaultPageSize('other'));
    const groups = readPaymentReviewInboxGroups(store.path, query, paging.win.start, paging.pageSize, programs);
    return { query, programs, paging, total, groups };
  };

  // AB#PAM-14, G-MGT-43: the grid page, with the Add Inbox or Update Inbox Address dialog over it when a form is given.
  // AB#PAM-14, G-MGT-40 / AC4: the grant program codes come from the grant-program reference list ("CODE - NAME").
  const inboxesPage = (notice: string, grid: GridView, canChange: boolean, form?: InboxFormState) => {
    // AB#R-75, criterion 1: the GRANT PROGRAM choices, from the grant-program reference list (CODE - NAME, A to Z).
    const programOptions = grantProgramFilterOptions(readReferenceList(store.path, REFERENCE_LIST.grantProgram));
    const dialog = form
      ? createElement(GrantProgramRoutingForm, {
          mode: form.mode,
          programs: form.mode === 'add' ? listAddableGrantPrograms(store.path) : [],
          program: form.program,
          emails: form.emails,
          errors: form.errors,
        })
      : undefined;
    return homeShell(
      'Payment Review Inboxes',
      renderToStaticMarkup(
        createElement(PaymentReviewInboxes, {
          groups: grid.groups,
          notice,
          canChange,
          query: grid.query,
          programs: grid.programs,
          programOptions,
          codes: grantProgramCodesByName(readReferenceList(store.path, REFERENCE_LIST.grantProgram)),
          paging: grid.paging,
          total: grid.total,
          dialog,
        })
      ),
      ''
    );
  };

  // AB#ST-008, criteria 1-2 and 5-6: the grid; ?add=1 opens the Add Inbox dialog; ?edit=<program> the Update Inbox Address dialog.
  if (req.method === 'GET' && url.pathname === '/payment-review-inboxes') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    // AB#ST-024, criterion 1: the grid is shown to viewers; the Add and Update controls only to FEATURE_MPA_ROUTING.
    const canChange = currentGroups(req).has(FEATURE_MPA_ROUTING_GROUP);
    if (url.searchParams.get('add') === '1') {
      return send(200, inboxesPage('', readGrid(url.searchParams), canChange, { mode: 'add', program: '', emails: [''], errors: {} }));
    }
    const editProgram = (url.searchParams.get('edit') ?? '').slice(0, 200);
    if (editProgram !== '') {
      const group = readPaymentReviewInboxGroup(store.path, editProgram);
      if (!group) return send(404, 'Not found');
      return send(
        200,
        inboxesPage('', readGrid(url.searchParams), canChange, { mode: 'edit', program: group.grantProgram, emails: group.emails, errors: {} })
      );
    }
    const notice = url.searchParams.get('notice');
    const statusNotice = notice === 'saved' ? 'Grant Program Routing saved.' : '';
    return send(200, inboxesPage(statusNotice, readGrid(url.searchParams), canChange));
  }

  // The former standalone Add page now opens the Add Inbox dialog.
  if (req.method === 'GET' && url.pathname === '/payment-review-inboxes/add') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    return send(303, '', { Location: '/payment-review-inboxes?add=1' });
  }

  // AB#ST-008, criteria 2-5 (FR-MGT-08, AC5): the Add / Update dialog. Add New Email and Delete change
  // the rows and re-show the dialog; Save validates every row on the server and saves them (nothing is saved on errors).
  if (req.method === 'POST' && url.pathname === '/payment-review-inboxes/save') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    if (!isSameSiteRequest(req)) return send(403, 'Forbidden');
    const body = await readBody(req, 20_000);
    const mode: 'add' | 'edit' = body.get('mode') === 'edit' ? 'edit' : 'add';
    const program = (body.get('grantProgram') ?? '').slice(0, 200);
    // The submitted rows are never truncated: a submission over the row limit is refused and the dialog is shown again
    // with its rows and an error (the body itself is capped by readBody).
    const submittedEmails = body.getAll('email');
    const rows = submittedEmails.length > 0 ? submittedEmails : [''];
    const step = body.get('step') ?? '';
    const canChange = currentGroups(req).has(FEATURE_MPA_ROUTING_GROUP);
    const showForm = (formRows: string[], errors: Record<string, string> = {}, code = 200) =>
      send(code, inboxesPage('', readGrid(new URLSearchParams()), canChange, { mode, program, emails: formRows, errors }));
    // AB#ST-008, criterion 4 / AB#PAM-14, G-MGT-45 / AC5: more rows than the form can hold is refused before anything is saved.
    // The dialog shows no row-limit text; it only asks for a change.
    if (submittedEmails.length > MAX_INBOX_EMAIL_ROWS) {
      return showForm(rows, { form: 'Remove some email addresses and try again.' }, 400);
    }
    // AB#ST-008, criterion 4 / AB#PAM-14, G-MGT-46: Add New Email adds a row up to the row limit; at the limit the rows are kept.
    if (step === 'add-email') {
      if (rows.length >= MAX_INBOX_EMAIL_ROWS) return showForm(rows);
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
