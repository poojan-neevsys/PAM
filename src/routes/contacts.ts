import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CONTACTS_BY_GRANT_PATH } from '../ContactsByGrant';
import { readExportMaxRows } from '../xlsxExport';
import type { XlsxCell } from '../xlsxExport';
import { recordUserActivity } from '../userActivity';
import { BY_CONTACT_PAGE_SIZE, ContactsByContact, contactMatchesKeyword } from '../ContactsByContact';
import { ContactDetail, arrangeContactDetail } from '../ContactDetail';
import { AddRecipientContact, POP_11_MESSAGE } from '../AddRecipientContact';
import type { AddRecipientContactProps, WizardOrigin, WizardState } from '../AddRecipientContact';
import { EditRecipientContact } from '../EditRecipientContact';
import type { EditRecipientContactProps } from '../EditRecipientContact';
import { ContactStore, validateContact, validateRecipientContact } from '../contactStore';
import type { ByContactResult, ContactFilters } from '../contactStore';
import { CONTACT_SORT_KEYS, DEFAULT_CONTACT_SORT } from '../stores/contacts';
import type { ContactSort, ContactSortKey } from '../stores/contacts';
import { isContactEditEnabled } from '../featureFlags';
import { htmlPage } from '../layout';
import { LOAD_MORE_STEP, gridPaging, parseLoadMoreShown } from '../Pager';
import { currentUser, navContextStorage } from './access';
import { reportFilterLists } from './grantHelpers';
import { NEXT, RouteContext, exportTooLargePage, multiParam, readBody, sendWorkbook, textOrDash } from './context';

// Sort order from "order=<column>:<asc|desc>" (header buttons); anything else falls back to First Name A-Z.
function parseOrder(p: URLSearchParams): { sort: 'firstName' | 'lastName' | 'email'; dir: 'asc' | 'desc' } {
  const [col, d] = (p.get('order') ?? '').split(':');
  const sort = col === 'lastName' || col === 'email' ? col : p.get('sort') === 'email' && !col ? 'email' : 'firstName';
  return { sort, dir: d === 'desc' ? 'desc' : 'asc' };
}

// ST-007 AC1: type-ahead for step 1; builds the suggestion list with DOM text nodes (no raw HTML).
const TYPE_AHEAD_SCRIPT = `(function(){
var i=document.getElementById('f-q'),box=document.getElementById('suggestions'),s=document.querySelector('input[name=start]'),o=document.querySelector('input[name=origin]');
if(!i||!box)return;var t,n=0;
function hid(f,k,v){var e=document.createElement('input');e.type='hidden';e.name=k;e.value=v;f.appendChild(e);}
function show(list){box.textContent='';
if(!list.length){var p=document.createElement('p');p.textContent='No matching contacts found.';box.appendChild(p);return;}
var ul=document.createElement('ul');ul.setAttribute('aria-label','Matching contacts');
list.forEach(function(c){var li=document.createElement('li'),f=document.createElement('form');f.method='post';f.action='/recipient-contacts/new';
hid(f,'step','1');hid(f,'action','choose');hid(f,'origin',o?o.value:'');hid(f,'start',s?s.value:'');hid(f,'q',i.value);hid(f,'name',c.name);hid(f,'email',c.email);
f.appendChild(document.createTextNode(c.name+' ('+c.email+') - Source: '+c.source+' '));
var b=document.createElement('button');b.type='submit';b.textContent='Choose '+c.name;f.appendChild(b);li.appendChild(f);ul.appendChild(li);});
box.appendChild(ul);}
function go(){var q=i.value.trim(),k=++n;if(!q){box.textContent='';return;}
fetch('/recipient-contacts/search?q='+encodeURIComponent(q)).then(function(r){return r.ok?r.json():[];}).then(function(l){if(k===n)show(l);}).catch(function(){});}
i.addEventListener('input',function(){clearTimeout(t);t=setTimeout(go,200);});
})();`;

// AB#R-84, criterion 5: AO and PI/PD are not offered on Add or Edit; a contact that already has one of them keeps it on save.
const RETIRED_CONTACT_ROLES = ['AO', 'PI/PD'];
function withKeptRoles(posted: string[], current: string[]): string[] {
  const offered = posted.filter((r) => !RETIRED_CONTACT_ROLES.includes(r));
  return [...new Set([...offered, ...current.filter((r) => RETIRED_CONTACT_ROLES.includes(r))])];
}

// AB#PAM-16, criterion 4: the By Contact sort from "sort" (a listed column) and "dir" (asc or desc); an unknown column uses the
// default, Name A to Z.
function contactSortFrom(p: URLSearchParams): ContactSort {
  const key = p.get('sort') ?? '';
  if (!(CONTACT_SORT_KEYS as readonly string[]).includes(key)) return DEFAULT_CONTACT_SORT;
  return { key: key as ContactSortKey, dir: p.get('dir') === 'desc' ? 'desc' : 'asc' };
}

// The By Contact filters and scope of a request (the same rules as the grid).
function contactFiltersFrom(p: URLSearchParams): { filters: ContactFilters; scope: 'active' | 'all' } {
  const q = (k: string) => multiParam(p, k);
  return {
    filters: {
      portfolio: q('portfolio'),
      region: q('region'),
      grantProgram: q('grantProgram'),
      programOffice: q('programOffice'),
      contactType: q('contactType'),
      recipient: q('recipient'),
      organization: q('organization'),
      source: q('source'),
    },
    scope: p.get('scope') === 'all' ? 'all' : 'active',
  };
}

// AB#PAM-15, criterion 1 (G-CON-32): the choices of the By Contact filter boxes. Portfolio, Region, Grant Program and Program Office
// come from the reference lists; Recipient from the grant recipients; Contact Type is the two contact kinds; Source and Organization
// are the single values of the contacts listed.
// AB#pam-24 R-93, criterion 1-3: a picked filter limits the other filter lists (linkedFilters.ts). With nothing picked the lists are
// the same as before.
function contactFilterOptions(
  store: ContactStore,
  filters: ContactFilters,
  scope: 'active' | 'all',
  choices: ByContactResult['choices']
): Record<string, string[]> {
  const lists = reportFilterLists(store);
  const base: Record<string, string[]> = {
    portfolio: lists.portfolio,
    region: lists.region,
    grantProgram: lists.grantProgram,
    programOffice: lists.programOffice,
    contactType: ['Grantor', 'Recipient'],
    recipient: store.listGrantRecipients(),
    ...choices,
  };
  return store.linkedContactFilterOptions(filters, base, scope);
}

// AB#R-85, criteria 2 and 5: the Delete Contact and Restore pop-ups. Navy title with an x at the top right, CANCEL outlined on the
// left, the main button navy on the right.
const POPUP_NAVY = '#264A64';
const POPUP_OUTLINE_STYLE = {
  background: '#FFFFFF', border: `1px solid ${POPUP_NAVY}`, color: POPUP_NAVY, padding: '6px 16px', fontFamily: 'inherit',
  fontWeight: 700, cursor: 'pointer', textDecoration: 'none',
};
const POPUP_MAIN_STYLE = {
  background: POPUP_NAVY, border: `1px solid ${POPUP_NAVY}`, color: '#FFFFFF', padding: '6px 16px', fontFamily: 'inherit',
  fontWeight: 700, cursor: 'pointer',
};

function contactPopup(opts: {
  title: string; message: string; action: string; fields: Record<string, string>; mainLabel: string; cancelHref: string;
}) {
  return createElement(
    'section',
    { className: 'card', 'aria-labelledby': 'contact-popup-title' },
    createElement(
      'div',
      { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' } },
      createElement('h1', { id: 'contact-popup-title', style: { color: POPUP_NAVY, margin: 0 } }, opts.title),
      createElement('a', { href: opts.cancelHref, 'aria-label': 'Close', style: { color: POPUP_NAVY, fontWeight: 700, textDecoration: 'none' } }, 'x')
    ),
    createElement('p', null, opts.message),
    createElement(
      'div',
      { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 } },
      createElement('a', { href: opts.cancelHref, style: POPUP_OUTLINE_STYLE }, 'CANCEL'),
      createElement(
        'form',
        { method: 'post', action: opts.action },
        ...Object.entries(opts.fields).map(([k, v]) => createElement('input', { key: k, type: 'hidden', name: k, value: v })),
        createElement('button', { type: 'submit', style: POPUP_MAIN_STYLE }, opts.mainLabel)
      )
    )
  );
}

// AB#R-85, criterion 6: the Add Contact form found an inactive contact with this email; it offers RESTORE.
function restoreOfferPopup(name: string, email: string) {
  return contactPopup({
    title: 'Restore Contact',
    message: `${name} (${email}) was deleted. Restore this contact instead of adding a new one? Its old grant links are not restored.`,
    action: '/recipient-contacts/restore',
    fields: { name, email },
    mainLabel: 'RESTORE',
    cancelHref: '/contacts-by-contact',
  });
}

// AB#R-85, criterion 1: a POST must come from this site (same check as the Edit save).
function isSameSitePost(req: RouteContext['req']): boolean {
  const src = [req.headers.origin, req.headers.referer].find((v) => typeof v === 'string' && v !== '') as string | undefined;
  if (!src) return req.headers['sec-fetch-site'] === 'same-origin';
  try {
    return new URL(src).host.toLowerCase() === String(req.headers.host ?? '').toLowerCase();
  } catch {
    return false;
  }
}

function contactDetailLocation(name: string, email: string, scope: 'active' | 'all'): string {
  return `/contact-detail?${new URLSearchParams({ name, email, scope }).toString()}`;
}

export async function contactRoutes({ req, res, url, send, store, upstream }: RouteContext): Promise<unknown> {
  // AB#PAM-10, criterion 1: the leftover first/last/email Contacts page is gone; the Contacts menu opens Contacts By Grant.
  if (req.method === 'GET' && url.pathname === '/') {
    return send(303, '', { Location: CONTACTS_BY_GRANT_PATH });
  }

  // AB#ST-025, criteria 1-4, 6 (FR-EXP-01): the By Contact grid exported to .xlsx (every contact that matches the filters and scope).
  if (req.method === 'GET' && url.pathname === '/contacts-by-contact/export') {
    const user = currentUser(req);
    if (!user) return send(401, 'Sign in required.');
    const { filters, scope } = contactFiltersFrom(url.searchParams);
    const rows = store.listContacts(filters, scope).rows;
    const maxRows = readExportMaxRows();
    if (rows.length > maxRows) return send(422, exportTooLargePage(maxRows, '/contacts-by-contact'));
    // AB#ST-025, criterion 6 (FR-MGT-05): the export is recorded as a user activity event.
    recordUserActivity(store.path, 'export', `Contacts By Contact: ${rows.length} rows (Excel)`, user.email);
    const table: XlsxCell[][] = [
      ['Name', 'Phone', 'Email', 'Job Title', 'Contact Type', 'Organization', 'Source', 'Status'],
      ...rows.map((c) => [
        textOrDash(c.name),
        textOrDash(c.phone),
        textOrDash(c.email),
        textOrDash(c.jobTitle),
        textOrDash(c.contactType),
        textOrDash(c.organization),
        textOrDash(c.source),
        textOrDash(c.status),
      ]),
    ];
    sendWorkbook(res, 'Contacts By Contact', table);
    return;
  }

  // ST-004: read-only By Contact view with statistics.
  if (req.method === 'GET' && url.pathname === '/contacts-by-contact') {
    const { filters, scope } = contactFiltersFrom(url.searchParams);
    const keyword = (url.searchParams.get('q') ?? '').slice(0, 100);
    // AB#PAM-16, criteria 1, 4: the full list is sorted in the store, then paged below.
    const sort = contactSortFrom(url.searchParams);
    const all = store.listContacts(filters, scope, new Date().toISOString().slice(0, 10), sort);
    // AB#PAM-10, criterion 9 (FR-GRID-01): the keyword search narrows the rows; the stats keep every contact.
    const result = keyword.trim() === '' ? all : { ...all, rows: all.rows.filter((c) => contactMatchesKeyword(c, keyword)) };
    // AB#ST-013, FR-GRID-03: the contacts grid pages 25 rows at a time (AB#PAM-14, U-09.6 G-CON-40, AC5/AC7): there is no
    // rows-per-page choice, so any size in the query is ignored.
    const pagingQuery = new URLSearchParams(url.searchParams);
    pagingQuery.delete('size');
    const paging = gridPaging(pagingQuery, url.pathname, result.rows.length, BY_CONTACT_PAGE_SIZE);
    const page = renderToStaticMarkup(
      createElement(ContactsByContact, { result, filters, scope, paging, keyword, sort, options: contactFilterOptions(store, filters, scope, all.choices) })
    );
    return send(200, htmlPage('Contacts By Contact', page, '/contacts-by-contact'));
  }

  // ST-005: read-only recipient Contact Detail.
  if (req.method === 'GET' && url.pathname === '/contact-detail') {
    const name = (url.searchParams.get('name') ?? '').slice(0, 200);
    const email = (url.searchParams.get('email') ?? '').slice(0, 254);
    const scope = url.searchParams.get('scope') === 'all' ? 'all' : 'active';
    const grantor = url.searchParams.get('type') === 'grantor';
    const detail = store.getContactDetail(
      name,
      email,
      scope,
      new Date().toISOString().slice(0, 10),
      grantor ? 'Grantor' : 'Recipient'
    );
    if (!detail) return send(404, 'Not found');
    // AB#R-59, criteria 3, 5-6: the lists are sorted by Role and narrowed by the search text before the Load More steps are cut.
    const q = (url.searchParams.get('q') ?? '').slice(0, 100);
    const arranged = arrangeContactDetail(detail, q);
    // AB#ST-013, AC4: each Load More list starts with one step of rows; Load More asks for more (up to 500).
    const assignmentLimit = parseLoadMoreShown(url.searchParams.get('assignLimit'), LOAD_MORE_STEP);
    const associationLimit = parseLoadMoreShown(url.searchParams.get('assocLimit'), LOAD_MORE_STEP);
    // AB#ST-014, criterion 2: the page gets only the rows of the requested steps (the rest is counted, not rendered);
    // the full counts keep Load More correct.
    const shownDetail = {
      ...arranged,
      assignments: arranged.assignments.slice(0, assignmentLimit),
      grantAssociations: arranged.grantAssociations.slice(0, associationLimit),
    };
    const page = renderToStaticMarkup(
      createElement(ContactDetail, {
        detail: shownDetail,
        scope,
        grantor,
        q,
        assignmentLimit,
        associationLimit,
        assignmentTotal: arranged.assignments.length,
        associationTotal: arranged.grantAssociations.length,
        // AB#R-85, criterion 5: an inactive contact shows RESTORE instead of DELETE.
        inactive: store.isInactiveContact(name, email),
      })
    );
    return send(200, htmlPage('Contact Detail', page, '/contacts-by-contact'));
  }

  // ST-007 AC1: type-ahead suggestions (JSON); same gate as the wizard.
  if (req.method === 'GET' && url.pathname === '/recipient-contacts/search') {
    if (!isContactEditEnabled()) return send(404, 'Not found');
    const q = (url.searchParams.get('q') ?? '').slice(0, 100);
    return send(200, JSON.stringify(store.searchContacts(q)), { 'Content-Type': 'application/json; charset=utf-8' });
  }

  // ST-007: Add Recipient Contact wizard; refused while pam.feature.contactEdit is off.
  if (url.pathname === '/recipient-contacts/new' && (req.method === 'GET' || req.method === 'POST')) {
    if (!isContactEditEnabled()) return send(404, 'Not found');
    // AB#ST-002, criterion 4: where the wizard was opened from (grant, recipient or Contacts); set from the query on GET
    // and from the posted origin on every later step, so the redisplays keep the originating item underlined.
    let origin: WizardOrigin = '';
    const wrap = (props: AddRecipientContactProps, status = 200) =>
      send(
        status,
        htmlPage(
          'Add Recipient Contact',
          renderToStaticMarkup(createElement(AddRecipientContact, { ...props, origin })),
          '/',
          props.step === 1 ? `<script>${TYPE_AHEAD_SCRIPT}</script>` : ''
        )
      );
    const blank: WizardState = {
      start: '', q: '', existing: false, name: '', organization: '', jobTitle: '', department: '',
      email: '', phone: '', roles: [], portalAccess: false, comment: '', grants: [],
    };
    if (req.method === 'GET') {
      // Same rule as sectionFor in layout.ts: a grant query wins over a recipient query.
      origin = url.searchParams.has('grant') ? 'grants' : url.searchParams.has('recipient') ? 'recipients' : '';
      const gid = Number(url.searchParams.get('grant'));
      const grant = Number.isInteger(gid) && gid > 0 ? store.getGrant(gid) : undefined;
      const org = (url.searchParams.get('recipient') ?? '').slice(0, 200);
      // AB#R-84, criterion 4: from Grant Detail the grant and its recipient are filled in; from Recipient Detail the recipient is.
      const organization = grant ? grant.recipient : org;
      const recipient = store.resolveRecipient(organization);
      return wrap({
        step: 'popup',
        showGrants: grant !== undefined,
        grantChoices: recipient === undefined ? [] : store.listGrantChoices(recipient),
        state: {
          ...blank,
          start: grant ? String(grant.id) : '',
          organization,
          grants: grant ? [grant.id] : [],
        },
      });
    }
    const body = await readBody(req);
    // AB#ST-002, criterion 4: the POST has no query string, so the origin comes from the posted field. Only the two
    // known values are accepted; anything else is treated as Contacts (the page's default section).
    const postedOrigin = body.get('origin');
    origin = postedOrigin === 'grants' || postedOrigin === 'recipients' ? postedOrigin : '';
    const navCtx = navContextStorage.getStore();
    if (navCtx) navCtx.section = origin === '' ? 'contacts' : origin;
    // AC5: validated fields are not truncated here, so over-limit values get a validation message
    // (the request body itself is capped by readBody).
    const s = (k: string) => body.get(k) ?? '';
    const state: WizardState = {
      start: s('start').slice(0, 20),
      q: s('q').slice(0, 100),
      existing: body.get('existing') === '1',
      name: s('name'),
      // AB#PAM-10, criterion 8: the first and last name come in their own fields (step 2).
      firstName: s('firstName'),
      lastName: s('lastName'),
      organization: s('organization'),
      jobTitle: s('jobTitle'),
      department: s('department'),
      email: s('email'),
      phone: s('phone'),
      roles: body.getAll('roles').slice(0, 10),
      portalAccess: body.get('portalAccess') === '1',
      comment: s('comment'),
      grants: body.getAll('grants').map(Number).filter((n) => Number.isInteger(n) && n > 0).slice(0, 500),
    };
    const startId = Number(state.start);
    if (state.grants.length === 0 && Number.isInteger(startId) && startId > 0 && body.get('step') === '1') {
      state.grants = [startId];
      const g = store.getGrant(startId);
      if (g && state.organization === '') state.organization = g.recipient;
    }
    const step = body.get('step');
    const choicesFor = () =>
      store.listGrantChoices(state.existing ? undefined : store.resolveRecipient(state.organization));
    const toGrantsStep = (errors?: Record<string, string>) => {
      const choices = choicesFor();
      // AC4: the grant the user started from stays pre-selected when it is a valid choice.
      state.grants = state.grants.filter((id) => choices.some((c) => c.id === id));
      return wrap({ step: 3, state, grantChoices: choices, errors });
    };
    const input = () => ({ ...state });

    // AB#R-84, criteria 1-3, 5: the one Add Contact pop-up. ADD GRANTS TO CONTACT only shows the grant choices; SAVE validates, saves
    // the contact (a grant is optional) and returns the confirmation.
    if (step === 'popup') {
      // AB#R-84, criterion 5: only the offered roles are taken; AO and PI/PD are not offered on Add.
      state.roles = withKeptRoles(body.getAll('roles').slice(0, 10), []);
      const showGrants = body.get('action') === 'grants' || body.get('grantsShown') === '1';
      const popup = (errors?: Record<string, string>, status = 200) =>
        wrap({ step: 'popup', state, showGrants, grantChoices: choicesFor(), errors }, status);
      if (body.get('action') !== 'save') return popup();
      // AB#R-84, criterion 2: a required field left empty is an error on that field and nothing is saved.
      const errors: Record<string, string> = { ...validateRecipientContact(input()) };
      if (state.roles.length === 0) errors.roles = 'A value is required';
      if (Object.keys(errors).length > 0) return popup(errors, 400);
      // AB#R-85, criterion 6: an inactive contact with this email is offered for restore instead of a new add.
      const deleted = store.findInactiveContactByEmail(state.email);
      if (deleted) return send(409, htmlPage('Restore Contact', renderToStaticMarkup(restoreOfferPopup(deleted.name, deleted.email)), '/'));
      // AB#R-84, criterion 3: SAVE works without a grant; any grants picked are associated.
      const r = store.addRecipientContact(input(), state.grants, currentUser(req)?.name ?? '');
      if (!r.ok) return popup(r.errors, 400);
      return wrap({ step: 5, state, grantChoices: choicesFor(), savedCount: new Set(state.grants).size });
    }

    if (step === '1') {
      const action = body.get('action');
      if (action === 'new') return wrap({ step: 2, state: { ...state, existing: false } });
      if (action === 'choose') {
        // AC1/AC2: only contacts created in PAM can be associated.
        const found = store
          .searchContacts(state.email !== '' ? state.email : state.name)
          .find((c) => c.name === state.name && c.email === state.email);
        if (!found) return wrap({ step: 1, state: { ...state, name: '', email: '' }, searched: true });
        if (found.source !== 'PAM') {
          return wrap({ step: 1, state, results: store.searchContacts(state.q), searched: true, notice: POP_11_MESSAGE });
        }
        state.existing = true;
        return toGrantsStep();
      }
      return wrap({ step: 1, state, results: store.searchContacts(state.q), searched: true });
    }
    if (step === '2') {
      // AB#PAM-10, criterion 8: the contact name is the first and last name joined; each missing part is an error on its field.
      const firstName = (state.firstName ?? '').trim();
      const lastName = (state.lastName ?? '').trim();
      state.name = [firstName, lastName].filter((p) => p !== '').join(' ');
      const errors: Record<string, string> = { ...validateRecipientContact(input()) };
      if (errors.name !== undefined) {
        errors.lastName = errors.lastName ?? errors.name;
        delete errors.name;
      }
      if (firstName === '') errors.firstName = 'Enter a first name.';
      if (lastName === '') errors.lastName = 'Enter a last name.';
      if (!errors.organization && store.resolveRecipient(state.organization) === undefined) {
        errors.organization = 'Enter a recipient name or UEI that exists.';
      }
      if (Object.keys(errors).length > 0) return wrap({ step: 2, state, errors }, 400);
      return toGrantsStep();
    }
    if (step === '3') {
      if (state.grants.length === 0) return toGrantsStep({ grants: 'Choose at least one grant.' });
      return wrap({ step: 4, state, grantChoices: choicesFor() });
    }
    if (step === '4') {
      // Upstream writeback (pam.feature.upstreamWriteback) is off: no upstream call is made on save.
      if (state.existing) {
        // AB#ST-009, criterion 1: the history row records the signed-in user.
        const r = store.associateExistingContact(state.name, state.email, state.grants, currentUser(req)?.name ?? '');
        if (r === 'notPam') return wrap({ step: 1, state, notice: POP_11_MESSAGE });
        if (r === 'invalid') return wrap({ step: 4, state, grantChoices: choicesFor(), errors: { grants: 'Choose at least one valid grant.' } }, 400);
      } else {
        // AB#R-85, criterion 6: an inactive contact with this email is offered for restore instead of a new add.
        const deleted = store.findInactiveContactByEmail(state.email);
        if (deleted) return send(409, htmlPage('Restore Contact', renderToStaticMarkup(restoreOfferPopup(deleted.name, deleted.email)), '/'));
        // AB#ST-009, criterion 1: the history row records the signed-in user.
        const r = store.addRecipientContact(input(), state.grants, currentUser(req)?.name ?? '');
        if (!r.ok) {
          if (r.errors.grants) return wrap({ step: 4, state, grantChoices: choicesFor(), errors: r.errors }, 400);
          return wrap({ step: 2, state, errors: r.errors }, 400);
        }
      }
      // ST-043 (MSG-02), criterion 1: the confirmation screen lists the saved grants.
      return wrap({ step: 5, state, grantChoices: choicesFor(), savedCount: new Set(state.grants).size });
    }
    return send(400, 'Bad request');
  }

  // ST-008: Edit Recipient Contact; refused while pam.feature.contactEdit is off.
  if (url.pathname === '/recipient-contacts/edit' && (req.method === 'GET' || req.method === 'POST')) {
    if (!isContactEditEnabled()) return send(404, 'Not found');
    const page = (props: EditRecipientContactProps, status = 200) =>
      send(
        status,
        htmlPage('Edit Recipient Contact', renderToStaticMarkup(createElement(EditRecipientContact, props)), '/')
      );
    if (req.method === 'GET') {
      const contact = store.getEditableContact(
        (url.searchParams.get('name') ?? '').slice(0, 200),
        (url.searchParams.get('email') ?? '').slice(0, 254)
      );
      if (!contact) return send(404, 'Not found');
      return page({ contact });
    }
    // CSRF: a POST must come from this site (Origin/Referer host matches, or Sec-Fetch-Site says same-origin).
    {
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
    }
    const body = await readBody(req);
    const name = body.get('origName') ?? '';
    const email = body.get('origEmail') ?? '';
    const current = store.getEditableContact(name, email);
    if (!current) return send(404, 'Not found');
    // ST-021 AC2 (PERM-15): a non-PAM contact accepts a Comment change only; any submitted
    // value for another field that differs from the stored one is rejected.
    if (!current.pamCreated) {
      const differs = (k: string, cur: string) => body.has(k) && (body.get(k) ?? '') !== cur;
      const rolesSent = body.getAll('roles');
      // Unchecked checkboxes are omitted from a form post, so omitted roles/portalAccess count as
      // empty/false and are compared with the stored values.
      const rolesChanged =
        [...new Set(rolesSent)].sort().join('|') !== [...current.roles].sort().join('|');
      if (
        differs('name', current.name) ||
        differs('email', current.email) ||
        differs('organization', current.organization) ||
        differs('jobTitle', current.jobTitle) ||
        differs('department', current.department) ||
        differs('phone', current.phone) ||
        rolesChanged ||
        (body.get('portalAccess') === '1') !== current.portalAccess
      ) {
        return send(403, 'Forbidden');
      }
    }
    // Fields a non-PAM contact may not change are ignored by the store.
    // For non-PAM contacts every non-comment field is taken from the stored record, so omitted
    // fields can never turn into a change.
    const input = current.pamCreated
      ? {
          name: body.get('name') ?? current.name,
          phone: body.get('phone') ?? '',
          jobTitle: body.get('jobTitle') ?? '',
          department: body.get('department') ?? '',
          portalAccess: body.get('portalAccess') === '1',
          comment: body.get('comment') ?? '',
          roles: withKeptRoles(body.getAll('roles').slice(0, 10), current.roles),
          organization: body.get('organization') ?? undefined,
        }
      : {
          name: current.name,
          phone: current.phone,
          jobTitle: current.jobTitle,
          department: current.department,
          portalAccess: current.portalAccess,
          comment: body.get('comment') ?? '',
          roles: [...current.roles],
          organization: current.organization as string | undefined,
        };
    // AB#ST-009, criterion 1: the history rows record the signed-in user.
    const r = store.updateRecipientContact(name, email, input, currentUser(req)?.name ?? '');
    if (!r.ok) {
      if (r.notFound) return send(404, 'Not found');
      return page({ contact: { ...current, ...input, organization: input.organization ?? current.organization, roles: current.pamCreated ? input.roles : current.roles, name: current.pamCreated ? input.name : current.name }, errors: r.errors }, 400);
    }
    const saved = store.getEditableContact(input.name.trim() || name, email) ?? current;
    return page({ contact: current.pamCreated ? saved : (store.getEditableContact(name, email) ?? current), saved: true });
  }

  // AB#R-85, criteria 1-3 (AC1-AC2): DELETE opens the Delete Contact pop-up (GET); its DELETE posts here. Refused while contact
  // edit is off. Only a PAM contact can be deleted; the record is kept.
  if (url.pathname === '/recipient-contacts/delete' && (req.method === 'GET' || req.method === 'POST')) {
    if (!isContactEditEnabled()) return send(404, 'Not found');
    if (req.method === 'GET') {
      const name = (url.searchParams.get('name') ?? '').slice(0, 200);
      const email = (url.searchParams.get('email') ?? '').slice(0, 254);
      const detail = store.getContactDetail(name, email, 'all');
      if (!detail) return send(404, 'Not found');
      // AB#R-85, criterion 2: the grant count in the message is the distinct grants of the contact.
      const grantCount = new Set([...detail.assignments.map((a) => a.fain), ...detail.grantAssociations.map((g) => g.fain)]).size;
      const page = renderToStaticMarkup(contactPopup({
        title: 'Delete Contact',
        message: `Delete ${detail.name}? This contact is linked to ${grantCount} ${grantCount === 1 ? 'grant' : 'grants'}. The record is kept and can be restored.`,
        action: '/recipient-contacts/delete',
        fields: { name, email },
        mainLabel: 'DELETE',
        cancelHref: contactDetailLocation(name, email, 'active'),
      }));
      return send(200, htmlPage('Delete Contact', page, '/contacts-by-contact'));
    }
    if (!isSameSitePost(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    const name = (body.get('name') ?? '').slice(0, 200);
    const email = (body.get('email') ?? '').slice(0, 254);
    // AB#R-85, criterion 1 (AC1): the server refuses a contact that is not from PAM.
    const r = store.deleteRecipientContact(name, email, currentUser(req)?.name ?? '');
    if (r === 'notFound') return send(404, 'Not found');
    if (r === 'notPam') return send(403, 'Forbidden');
    return send(303, '', { Location: contactDetailLocation(name, email, 'all') });
  }

  // AB#R-85, criteria 5-6 (AC3-AC4): RESTORE makes the contact active again; its old grant links are not brought back.
  if (url.pathname === '/recipient-contacts/restore' && req.method === 'POST') {
    if (!isContactEditEnabled()) return send(404, 'Not found');
    if (!isSameSitePost(req)) return send(403, 'Forbidden');
    const body = await readBody(req);
    const name = (body.get('name') ?? '').slice(0, 200);
    const email = (body.get('email') ?? '').slice(0, 254);
    const r = store.restoreRecipientContact(name, email, currentUser(req)?.name ?? '');
    if (r === 'notFound') return send(404, 'Not found');
    // AB#R-85, criterion 1: only a PAM contact can be restored (the same source rule as delete).
    if (r === 'notPam') return send(403, 'Forbidden');
    return send(303, '', { Location: contactDetailLocation(name, email, 'active') });
  }

  const match = /^\/contacts(?:\/(\d+))?$/.exec(url.pathname);

  if (req.method === 'POST' && match) {
    // ST-001 AC1: writes are refused while pam.feature.contactEdit is off.
    if (!isContactEditEnabled()) return send(404, 'Not found');
    const body = await readBody(req);
    const input = { name: body.get('name') ?? '', email: body.get('email') ?? '' };
    const id = match[1] ? Number(match[1]) : undefined;
    const error = validateContact(input);
    if (error) {
      // AB#PAM-14, U-09.1 G-CON-07 (AC6): a refused POST shows its message on Contacts By Grant, not on a separate page.
      return send(303, '', { Location: `${CONTACTS_BY_GRANT_PATH}?contactError=${encodeURIComponent(error)}` });
    }
    // ST-001 AC2: contact is saved to the PAM database.
    // AB#ST-009, criterion 1: the contact history row records the signed-in user.
    const actorName = currentUser(req)?.name ?? '';
    if (id === undefined) store.add(input, actorName);
    else if (!store.update(id, input, actorName)) return send(404, 'Not found');
    return send(303, '', { Location: '/' });
  }

  return NEXT;
}
