import http from 'node:http';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsPage } from './ContactsPage';
import { ContactsByGrant } from './ContactsByGrant';
import { ContactsByRecipient } from './ContactsByRecipient';
import { ContactsByContact } from './ContactsByContact';
import { ContactDetail } from './ContactDetail';
import { AddRecipientContact, POP_11_MESSAGE } from './AddRecipientContact';
import type { AddRecipientContactProps, WizardState } from './AddRecipientContact';
import { EditRecipientContact } from './EditRecipientContact';
import type { EditRecipientContactProps } from './EditRecipientContact';
import { ContactStore, validateContact, validateRecipientContact } from './contactStore';
import { demoTablesEmpty, seedDemoData } from './seed';
import { isContactEditEnabled } from './featureFlags';

function render(
  store: ContactStore,
  props: { mode?: 'add' | 'edit'; selectedId?: number; error?: string }
): string {
  const page = renderToStaticMarkup(
    createElement(ContactsPage, { contacts: store.list(), ...props })
  );
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Contacts</title></head><body>${page}</body></html>`;
}

// ST-007 AC1: type-ahead for step 1; builds the suggestion list with DOM text nodes (no raw HTML).
const TYPE_AHEAD_SCRIPT = `(function(){
var i=document.getElementById('f-q'),box=document.getElementById('suggestions'),s=document.querySelector('input[name=start]');
if(!i||!box)return;var t,n=0;
function hid(f,k,v){var e=document.createElement('input');e.type='hidden';e.name=k;e.value=v;f.appendChild(e);}
function show(list){box.textContent='';
if(!list.length){var p=document.createElement('p');p.textContent='No matching contacts found.';box.appendChild(p);return;}
var ul=document.createElement('ul');ul.setAttribute('aria-label','Matching contacts');
list.forEach(function(c){var li=document.createElement('li'),f=document.createElement('form');f.method='post';f.action='/recipient-contacts/new';
hid(f,'step','1');hid(f,'action','choose');hid(f,'start',s?s.value:'');hid(f,'q',i.value);hid(f,'name',c.name);hid(f,'email',c.email);
f.appendChild(document.createTextNode(c.name+' ('+c.email+') - Source: '+c.source+' '));
var b=document.createElement('button');b.type='submit';b.textContent='Choose '+c.name;f.appendChild(b);li.appendChild(f);ul.appendChild(li);});
box.appendChild(ul);}
function go(){var q=i.value.trim(),k=++n;if(!q){box.textContent='';return;}
fetch('/recipient-contacts/search?q='+encodeURIComponent(q)).then(function(r){return r.ok?r.json():[];}).then(function(l){if(k===n)show(l);}).catch(function(){});}
i.addEventListener('input',function(){clearTimeout(t);t=setTimeout(go,200);});
})();`;

function readBody(req: http.IncomingMessage): Promise<URLSearchParams> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (chunk) => {
      data += chunk;
      if (data.length > 10_000) {
        reject(new Error('too large'));
        req.destroy();
      }
    });
    req.on('end', () => resolve(new URLSearchParams(data)));
    req.on('error', reject);
  });
}

export function createServer(store: ContactStore): http.Server {
  return http.createServer(async (req, res) => {
    const send = (status: number, body: string, headers: Record<string, string> = {}) => {
      res.writeHead(status, { 'Content-Type': 'text/html; charset=utf-8', ...headers });
      res.end(body);
    };
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');

      if (req.method === 'GET' && url.pathname === '/') {
        const mode = url.searchParams.get('mode');
        const id = Number(url.searchParams.get('id'));
        return send(
          200,
          render(store, {
            mode: mode === 'add' || mode === 'edit' ? mode : undefined,
            selectedId: Number.isInteger(id) && id > 0 ? id : undefined,
          })
        );
      }

      // ST-002: read-only By Grant view and Assignments panel.
      if (req.method === 'GET' && url.pathname === '/grants') {
        const q = (k: string) => (url.searchParams.get(k) ?? '').slice(0, 100);
        const filters = {
          region: q('region'),
          grantProgram: q('grantProgram'),
          programOffice: q('programOffice'),
          gms: q('gms'),
          gmo: q('gmo'),
          po: q('po'),
          pao: q('pao'),
          ao: q('ao'),
          pipd: q('pipd'),
        };
        const gid = Number(url.searchParams.get('grant'));
        const selected = Number.isInteger(gid) && gid > 0 ? store.getGrant(gid) : undefined;
        const page = renderToStaticMarkup(
          createElement(ContactsByGrant, {
            grants: store.listGrants(filters),
            filters,
            selected,
            assignments: selected ? store.listAssignments(selected.id) : [],
          })
        );
        return send(
          200,
          `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Contacts By Grant</title></head><body>${page}</body></html>`
        );
      }

      // ST-003: read-only By Recipient view and Assignments panel.
      if (req.method === 'GET' && url.pathname === '/recipients') {
        const q = (k: string) => (url.searchParams.get(k) ?? '').slice(0, 100);
        const filters = {
          recipient: q('recipient'),
          region: q('region'),
          grantProgram: q('grantProgram'),
          programOffice: q('programOffice'),
        };
        const recipients = store.listRecipients(filters);
        const names = new Set(recipients.map((r) => r.name));
        const expanded = url.searchParams.getAll('expand').filter((e) => names.has(e));
        const open = url.searchParams.get('recipient_open') ?? '';
        const selected = names.has(open) ? open : undefined;
        const page = renderToStaticMarkup(
          createElement(ContactsByRecipient, {
            recipients,
            filters,
            expanded,
            selected,
            assignmentsByFain: selected ? store.listRecipientAssignments(selected) : [],
          })
        );
        return send(
          200,
          `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Contacts By Recipient</title></head><body>${page}</body></html>`
        );
      }

      // ST-004: read-only By Contact view with statistics.
      if (req.method === 'GET' && url.pathname === '/contacts-by-contact') {
        const q = (k: string) => (url.searchParams.get(k) ?? '').slice(0, 100);
        const filters = {
          portfolio: q('portfolio'),
          region: q('region'),
          grantProgram: q('grantProgram'),
          programOffice: q('programOffice'),
          contactType: q('contactType'),
          recipient: q('recipient'),
          organization: q('organization'),
          source: q('source'),
        };
        const scope = url.searchParams.get('scope') === 'all' ? 'all' : 'active';
        const page = renderToStaticMarkup(
          createElement(ContactsByContact, { result: store.listContacts(filters, scope), filters, scope })
        );
        return send(
          200,
          `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Contacts By Contact</title></head><body>${page}</body></html>`
        );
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
        const page = renderToStaticMarkup(createElement(ContactDetail, { detail, scope, grantor }));
        return send(
          200,
          `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Contact Detail</title></head><body>${page}</body></html>`
        );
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
        const wrap = (props: AddRecipientContactProps, status = 200) =>
          send(
            status,
            `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Add Recipient Contact</title></head><body>${renderToStaticMarkup(
              createElement(AddRecipientContact, props)
            )}${props.step === 1 ? `<script>${TYPE_AHEAD_SCRIPT}</script>` : ''}</body></html>`
          );
        const blank: WizardState = {
          start: '', q: '', existing: false, name: '', organization: '', jobTitle: '', department: '',
          email: '', phone: '', roles: [], portalAccess: false, comment: '', grants: [],
        };
        if (req.method === 'GET') {
          const gid = Number(url.searchParams.get('grant'));
          const grant = Number.isInteger(gid) && gid > 0 ? store.getGrant(gid) : undefined;
          const org = (url.searchParams.get('recipient') ?? '').slice(0, 200);
          return wrap({
            step: 1,
            state: {
              ...blank,
              start: grant ? String(grant.id) : '',
              organization: grant ? grant.recipient : org,
              grants: grant ? [grant.id] : [],
            },
          });
        }
        const body = await readBody(req);
        // AC5: validated fields are not truncated here, so over-limit values get a validation message
        // (the request body itself is capped by readBody).
        const s = (k: string) => body.get(k) ?? '';
        const state: WizardState = {
          start: s('start').slice(0, 20),
          q: s('q').slice(0, 100),
          existing: body.get('existing') === '1',
          name: s('name'),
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
          const errors = validateRecipientContact(input());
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
            const r = store.associateExistingContact(state.name, state.email, state.grants);
            if (r === 'notPam') return wrap({ step: 1, state, notice: POP_11_MESSAGE });
            if (r === 'invalid') return wrap({ step: 4, state, grantChoices: choicesFor(), errors: { grants: 'Choose at least one valid grant.' } }, 400);
          } else {
            const r = store.addRecipientContact(input(), state.grants);
            if (!r.ok) {
              if (r.errors.grants) return wrap({ step: 4, state, grantChoices: choicesFor(), errors: r.errors }, 400);
              return wrap({ step: 2, state, errors: r.errors }, 400);
            }
          }
          return wrap({ step: 5, state, savedCount: new Set(state.grants).size });
        }
        return send(400, 'Bad request');
      }

      // ST-008: Edit Recipient Contact; refused while pam.feature.contactEdit is off.
      if (url.pathname === '/recipient-contacts/edit' && (req.method === 'GET' || req.method === 'POST')) {
        if (!isContactEditEnabled()) return send(404, 'Not found');
        const page = (props: EditRecipientContactProps, status = 200) =>
          send(
            status,
            `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Edit Recipient Contact</title></head><body>${renderToStaticMarkup(
              createElement(EditRecipientContact, props)
            )}</body></html>`
          );
        if (req.method === 'GET') {
          const contact = store.getEditableContact(
            (url.searchParams.get('name') ?? '').slice(0, 200),
            (url.searchParams.get('email') ?? '').slice(0, 254)
          );
          if (!contact) return send(404, 'Not found');
          return page({ contact });
        }
        const body = await readBody(req);
        const name = body.get('origName') ?? '';
        const email = body.get('origEmail') ?? '';
        const current = store.getEditableContact(name, email);
        if (!current) return send(404, 'Not found');
        // Fields a non-PAM contact may not change are ignored by the store.
        const input = {
          name: body.get('name') ?? current.name,
          phone: body.get('phone') ?? '',
          jobTitle: body.get('jobTitle') ?? '',
          department: body.get('department') ?? '',
          portalAccess: body.get('portalAccess') === '1',
          comment: body.get('comment') ?? '',
          roles: body.getAll('roles').slice(0, 10),
          organization: body.get('organization') ?? undefined,
        };
        const r = store.updateRecipientContact(name, email, input);
        if (!r.ok) {
          if (r.notFound) return send(404, 'Not found');
          return page({ contact: { ...current, ...input, organization: input.organization ?? current.organization, roles: current.pamCreated ? input.roles : current.roles, name: current.pamCreated ? input.name : current.name }, errors: r.errors }, 400);
        }
        const saved = store.getEditableContact(input.name.trim() || name, email) ?? current;
        return page({ contact: current.pamCreated ? saved : (store.getEditableContact(name, email) ?? current), saved: true });
      }

      const exportMatch =/^\/grants\/(\d+)\/export$/.exec(url.pathname);
      if (req.method === 'GET' && exportMatch) {
        const grant = store.getGrant(Number(exportMatch[1]));
        if (!grant) return send(404, 'Not found');
        // Prefix formula characters to avoid spreadsheet injection.
        const cell = (v: string) => {
          const t = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
          return `"${t.replace(/"/g, '""')}"`;
        };
        const lines = [['Role', 'Name', 'Phone', 'Email', 'Start Date', 'End Date'].map(cell).join(',')];
        for (const a of store.listAssignments(grant.id)) {
          lines.push([a.role, a.name, a.phone, a.email, a.startDate, a.endDate].map(cell).join(','));
        }
        return send(200, lines.join('\r\n') + '\r\n', {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="assignments.csv"',
        });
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
          return send(400, render(store, { mode: id ? 'edit' : 'add', selectedId: id, error }));
        }
        // ST-001 AC2: contact is saved to the PAM database.
        if (id === undefined) store.add(input);
        else if (!store.update(id, input)) return send(404, 'Not found');
        return send(303, '', { Location: '/' });
      }

      return send(404, 'Not found');
    } catch {
      return send(500, 'Something went wrong.');
    }
  });
}

if (require.main === module) {
  const dbPath = process.env.PAM_DB_PATH ?? 'pam.db';
  const store = new ContactStore(dbPath);
  if (demoTablesEmpty(dbPath)) seedDemoData(dbPath);
  const port = Number(process.env.PORT ?? 3000);
  createServer(store).listen(port);
}
