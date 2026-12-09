import http from 'node:http';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsPage } from './ContactsPage';
import { ContactsByGrant } from './ContactsByGrant';
import { ContactsByRecipient } from './ContactsByRecipient';
import { ContactsByContact } from './ContactsByContact';
import { ContactDetail } from './ContactDetail';
import { ContactStore, validateContact } from './contactStore';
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

      const exportMatch = /^\/grants\/(\d+)\/export$/.exec(url.pathname);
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
