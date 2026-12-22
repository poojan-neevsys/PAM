import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { CUSTOM_CLOSING, REQUIRED_MESSAGE, SEND_EMAIL_SCRIPT, SendEmail, TO_INVALID_MESSAGE, convertEmailTemplateToEmailText, endsWithClosing, fillPlaceholders, htmlToText, isValidAddress, parseAddresses, sanitizeHtml, templateBodyHtml } from '../SendEmail';
import type { EmailContact } from '../SendEmail';
import { grantDetailHref, recipientDetailHref } from '../RecordLinks';
import type { EmailTemplate } from '../contactStore';
import { SF425_OVERDUE_LEGACY_NAME, SF425_OVERDUE_TEMPLATE } from '../seed';
import { SentEmailView } from '../SentEmailView';
import { easternToday } from '../stores/sf425';
import { emailTestRecipientsRaw, isContactEditEnabled, isEmailTestModeOn } from '../featureFlags';
import { htmlPage } from '../layout';
import { currentGroups, currentUser, navContextStorage } from './access';
import { NEXT, RouteContext, escHtml, readBody } from './context';

export async function emailRoutes({ req, url, send, store, mailer }: RouteContext): Promise<unknown> {
  // AB#ST-016, criterion 3 (FR-HIS-01): "View Email" on a Sent Email history event opens the sent email (read-only, ALL_USERS).
  const sentEmailPath = /^\/sent-emails\/(\d{1,10})$/.exec(url.pathname);

  if (req.method === 'GET' && sentEmailPath) {
    const emailId = Number(sentEmailPath[1]);
    // Only an email linked to a grant history event (its Sent Email event's "View Email") is shown; any other id is 404.
    const access = store.sentEmailAccess(emailId);
    if (!access || !access.onGrantHistory) return send(404, 'Not found');
    // A payment request email follows the Payment Request Detail policy (FEATURE_MPA, PERM-01).
    if (access.paymentRequestRef !== '' && !currentGroups(req).has('FEATURE_MPA')) {
      return send(403, 'Forbidden');
    }
    const email = store.getSentEmail(emailId);
    if (!email) return send(404, 'Not found');
    return send(200, htmlPage('Sent Email', renderToStaticMarkup(createElement(SentEmailView, { email })), '/grants'));
  }

  // ST-009: Send Email form from Grant Detail (?grant=) or Recipient Detail (?recipient=).
  if (url.pathname === '/send-email' && (req.method === 'GET' || req.method === 'POST')) {
    const sender = currentUser(req);
    if (!sender) return send(401, 'Sign in required.');
    // CSRF: a POST must come from this site (Origin/Referer host matches, or Sec-Fetch-Site says same-origin).
    if (req.method === 'POST') {
      const src = [req.headers.origin, req.headers.referer].find((v) => typeof v === 'string' && v !== '') as string | undefined;
      let sameSite = false;
      if (src) {
        try {
          const h = new URL(src).host;
          const hostHdr = (n: string) => {
            const v = req.headers[n];
            return (Array.isArray(v) ? v[0] : v ?? '').toLowerCase();
          };
          sameSite = h.toLowerCase() === hostHdr('host') || (hostHdr('x-forwarded-host') !== '' && h.toLowerCase() === hostHdr('x-forwarded-host'));
        } catch {
          sameSite = false;
        }
      } else {
        sameSite = req.headers['sec-fetch-site'] === 'same-origin';
      }
      if (!sameSite) return send(403, 'Forbidden');
    }
    const posted = req.method === 'POST' ? await readBody(req, 200_000) : undefined;
    const param = (k: string) => (posted ? posted.get(k) : url.searchParams.get(k));
    const gid = Number(param('grant'));
    const recipientName = (param('recipient') ?? '').slice(0, 200);
    const grants =
      Number.isInteger(gid) && gid > 0
        ? [store.getGrant(gid)].filter((g): g is NonNullable<typeof g> => !!g)
        : recipientName !== ''
          ? store.listGrants().filter((g) => g.recipient === recipientName)
          : [];
    if (grants.length === 0) return send(404, 'Not found');
    const byGrant = grants.length === 1 && Number.isInteger(gid) && gid > 0;
    // AB#ST-002, criterion 4: the page belongs to Grants or Recipients by its posted context (grant or recipient), so a
    // redisplay after validation errors keeps the originating item underlined.
    const navCtx = navContextStorage.getStore();
    if (navCtx) navCtx.section = byGrant ? 'grants' : 'recipients';
    const assignments = grants.flatMap((g) => store.listAssignments(g.id));
    const pick = (keepRole: (role: string) => boolean) => {
      const seen = new Set<string>();
      const out: EmailContact[] = [];
      for (const a of assignments) {
        const k = a.email.trim().toLowerCase();
        if (!keepRole(a.role) || k === '' || seen.has(k)) continue;
        seen.add(k);
        out.push({ name: a.name, email: a.email.trim(), role: a.role });
      }
      return out;
    };
    // AB#PAM-14, G-EML-10 (AC4): the To pre-fill is every recipient contact of the grant's Contacts tab (any role that is not a
    // grantor role, so roles such as "Other" or none are included); the grantor roles form the CC list.
    const GRANTOR_ROLES = ['GMS', 'GMO', 'PO', 'PAO'];
    const recipientContacts = pick((role) => !GRANTOR_ROLES.includes(role));
    // AB#PAM-14, G-EML-13 (AC5): the Grantor picker lists every grantor staff of the grant (all grantor roles, including rows
    // that hold several roles), and the signed-in user is offered in CC (and starts checked) even when not a grantor contact.
    const grantorContacts = ((): EmailContact[] => {
      const seen = new Set<string>();
      const list: EmailContact[] = [];
      for (const a of grants.flatMap((g) => store.listGrantorAssignments(g.id))) {
        const k = a.email.trim().toLowerCase();
        if (k === '' || seen.has(k)) continue;
        seen.add(k);
        list.push({ name: a.name, email: a.email.trim(), role: a.role });
      }
      return list.some((c) => c.email.toLowerCase() === sender.email.toLowerCase())
        ? list
        : [{ name: sender.name, email: sender.email, role: 'Signed-in user' }, ...list];
    })();
    // AB#PAM-14, G-EML-04 (AC4): this grant's alert templates, each listed once under its current name. A database seeded before
    // the rename still holds the old SF-425 name, which is mapped here. "Custom" rows are not listed: Custom Blank is the blank option.
    const listedTemplateNames = new Set<string>();
    const templates: EmailTemplate[] = grants.flatMap((g) => store.listEmailTemplates(g.id)).flatMap((t) => {
      const name = t.name.trim().toLowerCase() === SF425_OVERDUE_LEGACY_NAME.toLowerCase() ? SF425_OVERDUE_TEMPLATE.name : t.name;
      const key = name.trim().toLowerCase();
      if (key.startsWith('custom') || listedTemplateNames.has(key)) return [];
      listedTemplateNames.add(key);
      return [{ ...t, name }];
    });
    // AB#PAM-14, G-EML-03 (AC3): no template is chosen until the user picks one ('' = the placeholder).
    const chosen = param('template') ?? '';
    const tpl = templates.find((t) => String(t.id) === chosen);
    // AB#PAM-12, criterion 3: test mode is the same switch the mailer applies (PAM_TEST_MODE, the user email switch, or a
    // non-production deployment). In test mode the email goes only to the MPA test recipients (PAM_MPA_TEST_RECIPIENTS,
    // or PAM_EMAIL_ADMINS when that is empty) and the body notes the intended recipients.
    const testMode = isEmailTestModeOn('user', process.env);
    const testRecipients = emailTestRecipientsRaw('mpa', process.env);
    const testList = parseAddresses(testRecipients.replace(/,/g, ';')).filter(isValidAddress);
    const bccAddress = (process.env.PAM_EMAIL_BCC ?? '').trim();
    const values = {
      GrantNumber: grants.map((g) => g.fain).join(', '),
      Recipient: grants[0].recipient,
      SenderName: sender.name,
      SenderEmail: sender.email,
    };
    // ST-026 / BR-EML-01 (AC1-AC3): ###...### placeholders filled from the alert's document and the grants' data.
    const today = new Date().toISOString().slice(0, 10);
    const alertGrant = tpl ? grants.find((g) => store.getAlertDocumentNumber(g.id, tpl.id) !== '') : undefined;
    // The grant whose alert supplies the document number; otherwise the first grant of the record.
    const ctxGrant = alertGrant ?? grants[0];
    const ueiExpiration = store.getGrantUeiExpiration(ctxGrant.id);
    const daysLeft = /^\d{4}-\d{2}-\d{2}$/.test(ueiExpiration)
      ? Math.round((Date.parse(ueiExpiration) - Date.parse(today)) / 86_400_000)
      : undefined;
    const documentNumber = tpl && alertGrant ? store.getAlertDocumentNumber(alertGrant.id, tpl.id) : '';
    const budgets = alertGrant && documentNumber !== '' ? store.listDocumentBudgets(alertGrant.id, documentNumber) : { starts: [], ends: [] };
    const tplContext = {
      fain: ctxGrant.fain,
      recipientName: ctxGrant.recipient,
      ueiNumber: store.getGrantUei(ctxGrant.id),
      numOfDays: daysLeft === undefined ? '' : String(daysLeft),
      expirationDate: ueiExpiration,
      documentNumber,
      budgetStarts: budgets.starts,
      budgetEnds: budgets.ends,
      // AB#PAM-14, U-19.4 G-EML-19 (AC3): SF-425 alerts are chosen on the Eastern calendar day, as the Grant Detail rows are.
      ffrItems: store.listOverdueFfrReports(ctxGrant.id, easternToday()),
      templateName: tpl?.name,
    };
    const fill = (t: string) => convertEmailTemplateToEmailText(fillPlaceholders(t, values), tplContext);
    // TPL-06: every template body ends with the closing (once) before the signature.
    const withClosing = (t: string) => {
      const b = t.trimEnd();
      return endsWithClosing(b) ? b : b === '' ? CUSTOM_CLOSING : `${b}\n\n${CUSTOM_CLOSING}`;
    };
    // AB#PAM-14, U-19.4 G-EML-17 (AC1) and G-EML-18 (AC2): the SF-425 template body is shown as paragraphs, the PMS link and the
    // bordered items table, followed by the sender's signature (the same bold signature the text body ends with).
    const senderSignatureHtml = `<p><strong>${escHtml(sender.name)}</strong><br><strong>${escHtml(sender.email)}</strong></p>`;
    const templateHtml = tpl && tpl.body.includes('###FFRItems###')
      ? `${templateBodyHtml(withClosing(fillPlaceholders(tpl.body, values)), tplContext)}${senderSignatureHtml}`
      : undefined;
    // ST-009 AC2/AC3: server-side validation, test-mode routing, send, log, history and confirmation.
    let formState: { to: string; cc: string; subject: string; body: string } | undefined;
    let formError: string | undefined;
    let bodyHtml: string | undefined;
    const fieldErrors: { to?: string; cc?: string; subject?: string; body?: string } = {};
    if (posted) {
      // Rich-text body: sanitized to a formatting whitelist; plain text derived for validation.
      bodyHtml = sanitizeHtml((posted.get('body') ?? '').slice(0, 100_000));
      formState = {
        to: (posted.get('to') ?? '').slice(0, 2000),
        cc: (posted.get('cc') ?? '').slice(0, 2000),
        subject: (posted.get('subject') ?? '').slice(0, 500),
        body: htmlToText(bodyHtml),
      };
      const toList = parseAddresses(formState.to);
      const ccList = parseAddresses(formState.cc);
      // ST-036 (VAL-13, VAL-14), criteria 2 and 3: field messages shown next to To, Subject and Body.
      if (toList.length === 0 || !toList.every(isValidAddress)) fieldErrors.to = TO_INVALID_MESSAGE;
      // AB#PAM-12, criterion 2: CC is required.
      if (ccList.length === 0) fieldErrors.cc = REQUIRED_MESSAGE;
      if (formState.subject.trim() === '') fieldErrors.subject = REQUIRED_MESSAGE;
      // AB#PAM-14, G-EML-15 (AC8): the signature alone (the Custom Blank starting text) is not a message.
      if (formState.body === '' || formState.body === `${sender.name}\n${sender.email}`) fieldErrors.body = REQUIRED_MESSAGE;
      if (Object.keys(fieldErrors).length > 0) formError = 'Correct the errors below and try again.';
      else if (!ccList.every(isValidAddress)) formError = 'Enter valid CC addresses.';
      // The PAM shared mailbox is always BCC'd, so sending requires it to be configured.
      else if (!testMode && !isValidAddress(bccAddress)) formError = 'The email could not be sent because the shared mailbox is not configured.';
      if (!formError) {
        if (testMode && testList.length === 0) {
          formError = 'Test mode is on but no test recipient address is configured.';
        } else {
          // ST-030 AC1: a body that already ends with the signature (template) is not signed twice.
          const signature = `${sender.name}\n${sender.email}`;
          const endsSigned = formState.body.trimEnd().endsWith(signature);
          // ST-035: a Custom Email always gets the closing right before the signature, even when the
          // typed body already carries the signature; that signature is removed and re-added after it.
          // TPL-06: named templates get the same closing; it is not added twice when already present.
          const customBody = endsSigned ? formState.body.trimEnd().slice(0, -signature.length).trimEnd() : formState.body;
          const hasClosing = endsWithClosing(customBody);
          const alreadySigned = endsSigned && hasClosing;
          // AB#PAM-14, U-19.4 G-EML-18 (AC2): a body with the SF-425 items table keeps its HTML; rebuilding it from text would lose the table.
          const signatureHtml = `<p><strong>${escHtml(sender.name)}</strong><br><strong>${escHtml(sender.email)}</strong></p>`;
          const keepsTable = endsSigned && bodyHtml !== undefined && bodyHtml.includes('<table') && bodyHtml.endsWith(signatureHtml);
          const customHtml = keepsTable
            ? (bodyHtml ?? '').slice(0, -signatureHtml.length)
            : endsSigned
              ? customBody.split(/\n{2,}/).map((p) => `<p>${escHtml(p).replace(/\n/g, '<br>')}</p>`).join('')
              : `${bodyHtml}`;
          const mail = {
            from: sender,
            // AB#PAM-12, criterion 3: the intended recipients are kept; the mailer sends only to testRecipients in test mode
            // and lists these addresses in the body.
            to: toList,
            // AB#PAM-14, G-EML-13 (AC6): the signed-in user is locked in CC, so it is always copied.
            cc: ccList.some((a) => a.toLowerCase() === sender.email.toLowerCase()) ? ccList : [...ccList, sender.email],
            // ST-010 AC3/AC4: the shared mailbox is BCC'd outside test mode.
            bcc: testMode ? [] : [bccAddress],
            // AB#PAM-12, criterion 3: the mailer uses the same validated MPA test list the confirmation names.
            testRecipients: testMode ? testList.join('; ') : undefined,
            subject: formState.subject.trim(),
            // The bold signature is appended here; it is not part of the validated message content.
            // ST-035: Custom Email gets the standard closing line before the signature.
            text: alreadySigned ? formState.body : `${customBody}\n\n${hasClosing ? '' : `${CUSTOM_CLOSING}\n\n`}${sender.name}\n${sender.email}`,
            html: alreadySigned ? `${bodyHtml}` : `${customHtml}${hasClosing ? '' : `<p>${escHtml(CUSTOM_CLOSING)}</p>`}<p><strong>${escHtml(sender.name)}</strong><br><strong>${escHtml(sender.email)}</strong></p>`,
          };
          // ST-028 / BR-EML-03, criterion 1: the audit entry is stored durably before sending, so a
          // sent email is always logged with its history event (completed or retried afterwards).
          let auditId: number | undefined;
          try {
            auditId = store.beginEmailAudit({
              grantIds: grants.map((g) => g.id),
              recipient: grants[0].recipient,
              senderName: sender.name,
              senderEmail: sender.email,
              to: mail.to.join('; '),
              cc: mail.cc.join('; '),
              bcc: mail.bcc.join('; '),
              subject: mail.subject,
              body: mail.text,
              templateType: tpl ? tpl.name : 'Custom Email',
              testMode,
            });
          } catch {
            formError = 'The email could not be sent. Try again later.';
          }
          if (!formError && auditId !== undefined) {
            try {
              await mailer(mail);
            } catch {
              formError = 'The email could not be sent. Try again later.';
              try {
                store.abandonEmailAudit(auditId);
              } catch {
                // an unconfirmed entry is never logged as sent
              }
            }
          }
          if (!formError && auditId !== undefined) {
            try {
              store.markEmailSent(auditId);
              store.completeEmailAudit(auditId);
            } catch {
              // The email is sent; the entry stays in the outbox and is completed on a later retry.
              try {
                store.flushEmailAudits();
              } catch {
                // retried again on the next send or restart
              }
            }
            // AB#PAM-14, U-19.4 G-EML-24 (AC7): display names, not addresses; CC names first, then To names.
            const displayNames = new Map<string, string>();
            for (const c of [...recipientContacts, ...grantorContacts, { name: sender.name, email: sender.email }]) {
              const k = c.email.trim().toLowerCase();
              if (k !== '' && c.name.trim() !== '' && !displayNames.has(k)) displayNames.set(k, c.name.trim());
            }
            // A typed address with no contact name is shown by its name part (before the @), never as the full address.
            const sentNames = (testMode ? testList : [...mail.cc, ...mail.to]).map((a) =>
              displayNames.get(a.trim().toLowerCase()) ?? (a.trim().split('@')[0] || a.trim()));
            // AB#PAM-14, U-19.4 G-EML-25 (AC8): CLOSE returns to the same Grant Detail (or Recipient Detail) page.
            const closeHref = byGrant ? grantDetailHref(grants[0].id) : recipientDetailHref(recipientName);
            const done = createElement('main', null,
              // AB#PAM-14, U-19.4 G-EML-23 (AC6): the "Action completed" toast at the top.
              createElement('div', { id: 'email-sent-toast', role: 'status', style: { padding: '8px 16px', marginBottom: 16, background: '#1b2a4a', color: '#fff', borderRadius: 4 } }, 'Action completed'),
              createElement('div', { id: 'email-sent-dialog', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'email-sent-title', style: { maxWidth: 480, margin: '0 auto', padding: 24, border: '1px solid #9B9C9B', borderRadius: 8, background: '#fff' } },
                // AB#PAM-14, U-19.4 G-EML-23 (AC6): a large green circle with a white thumbs-up.
                createElement('div', { style: { width: 96, height: 96, margin: '0 auto 16px', borderRadius: '50%', background: '#2e7d32', display: 'flex', alignItems: 'center', justifyContent: 'center' } },
                  createElement('svg', { width: 48, height: 48, viewBox: '0 0 24 24', fill: 'none', stroke: '#fff', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true', focusable: 'false' },
                    createElement('path', { d: 'M7 10v12 M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z' }))),
                createElement('h1', { id: 'email-sent-title', style: { textAlign: 'center' } }, 'Email Sent'),
                // AB#PAM-14, U-19.4 G-EML-24 (AC7): the sent names, CC first, ending with a period.
                createElement('p', { id: 'email-sent-addresses' }, `Your email was successfully sent to ${sentNames.join(', ')}.`),
                createElement('p', null, 'A copy has also been sent to your inbox.'),
                testMode ? createElement('p', null, 'Test mode: this email was sent to the test recipients only.') : null,
                createElement('hr', { style: { border: 0, borderTop: '1px solid #9B9C9B', margin: '16px 0' } }),
                // AB#PAM-14, U-19.4 G-EML-23 (AC6): CLOSE is the navy button at the bottom right.
                createElement('div', { style: { display: 'flex', justifyContent: 'flex-end' } },
                  createElement('a', { href: closeHref, id: 'email-sent-close', role: 'button', style: { display: 'inline-block', padding: '6px 16px', borderRadius: 4, background: '#1b2a4a', color: '#fff', textDecoration: 'none', textTransform: 'uppercase' } }, 'CLOSE'))));
            return send(200, htmlPage('Email sent', renderToStaticMarkup(done), '/grants'));
          }
        }
      }
    }
    const page = renderToStaticMarkup(
      createElement(SendEmail, {
        error: formError,
        fieldErrors,
        sender,
        recordQuery: byGrant ? { key: 'grant', value: String(grants[0].id) } : { key: 'recipient', value: recipientName },
        recordLabel: byGrant ? grants[0].fain : grants[0].recipient,
        // AB#PAM-14, G-EML-12 (AC2): picker titles name the recipient.
        recipientName: grants[0].recipient,
        recipientContacts,
        grantorContacts,
        templates,
        template: tpl ? String(tpl.id) : chosen === 'custom' ? 'custom' : '',
        to: formState ? formState.to : recipientContacts.map((c) => c.email).join('; '),
        // AB#PAM-12, criterion 2: CC starts with the signed-in user.
        cc: formState ? formState.cc : sender.email,
        subject: formState ? formState.subject : tpl ? fill(tpl.subject) : '',
        // ST-030 AC1: a template's filled Body ends with the sender's signature line.
        // AB#PAM-14, G-EML-15 (AC8): Custom Blank starts with the signed-in user's name and email (bold, inside the editor).
        body: formState ? formState.body : tpl ? `${withClosing(fill(tpl.body))}\n\n${sender.name}\n${sender.email}` : chosen === 'custom' ? `${sender.name}\n${sender.email}` : '',
        signed: !!formState,
        bodyHtml: bodyHtml ?? templateHtml ?? (chosen === 'custom' && !tpl ? `<p><strong>${escHtml(sender.name)}</strong><br><strong>${escHtml(sender.email)}</strong></p>` : undefined),
        bcc: bccAddress,
        testMode,
        // AB#PAM-14, G-EML-26 (AC5): the Add Recipient Contact links follow pam.feature.contactEdit (off unless set).
        contactEditEnabled: isContactEditEnabled(process.env),
      })
    );
    return send(200, htmlPage('Send Email', page, '/grants', `<script>${SEND_EMAIL_SCRIPT}</script>`));
  }

  return NEXT;
}
