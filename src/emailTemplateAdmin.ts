// AB#ST-015 (FR-ADM-03): Email templates. Administrators view the email templates and turn each one on or off. Template text
// editing is not part of this screen (not needed for the first build). The on/off state is stored in gmpa_email_template.active.

import { htmlPage } from './layout';
import type { AdminEmailTemplate } from './contactStore';

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

export interface EmailTemplatesView {
  notice?: string; // 'saved' after a successful change
  error?: string; // a refused change
}

// AB#ST-015, criteria 1-2: the Email templates screen. Every template is listed with its alert type, subject, text and state; each row
// has its own On / Off choice and Save button. Every value is escaped and each choice has a visible label.
export function emailTemplatesPage(templates: AdminEmailTemplate[], view: EmailTemplatesView = {}): string {
  const alert = view.error ? `<p role="alert">${esc(view.error)}</p>` : '';
  const notice = view.notice === 'saved' ? '<p role="status">Email template saved.</p>' : '';
  const rows =
    templates.length === 0
      ? '<tr><td colspan="6">There are no email templates.</td></tr>'
      : templates
          .map((t, i) => {
            const id = `template-state-${i}`;
            const state = t.active ? 'On' : 'Off';
            return (
              `<tr><th scope="row">${esc(t.name)}</th>` +
              `<td>${esc(t.alertType)}</td>` +
              `<td>${esc(t.subject)}</td>` +
              // AB#ST-015, criterion 1: the template text, shown on request (escaped, never raw HTML).
              `<td><details><summary>View text of ${esc(t.name)}</summary><pre style="font-family:inherit">${esc(t.body)}</pre></details></td>` +
              `<td>${state}</td>` +
              `<td><form method="post" action="/admin/email-templates">` +
              `<input type="hidden" name="id" value="${t.id}">` +
              `<label for="${id}">State of ${esc(t.name)}</label> ` +
              `<select id="${id}" name="active">` +
              `<option value="true"${t.active ? ' selected' : ''}>On</option>` +
              `<option value="false"${t.active ? '' : ' selected'}>Off</option></select> ` +
              `<button type="submit">Save</button></form></td></tr>`
            );
          })
          .join('');
  const body =
    `<main><h1>Email templates</h1>${alert}${notice}` +
    `<table><caption>Email templates and whether each is on or off</caption>` +
    `<thead><tr><th scope="col">Template</th><th scope="col">Alert type</th><th scope="col">Subject</th><th scope="col">Text</th>` +
    `<th scope="col">State</th><th scope="col">Change state</th></tr></thead>` +
    `<tbody>${rows}</tbody></table></main>`;
  return htmlPage('Email templates', body, '/admin/email-templates');
}
