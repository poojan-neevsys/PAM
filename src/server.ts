import http from 'node:http';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ContactsPage } from './ContactsPage';
import { ContactStore, validateContact } from './contactStore';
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
  const store = new ContactStore(process.env.PAM_DB_PATH ?? 'pam.db');
  const port = Number(process.env.PORT ?? 3000);
  createServer(store).listen(port);
}
