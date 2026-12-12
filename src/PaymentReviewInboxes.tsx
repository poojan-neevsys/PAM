import { createElement } from 'react';
import type { PaymentReviewInbox } from './paymentReviewInbox';

// AB#ST-031 (BR-MPA-80): the Payment Review Inboxes list and the Add Payment Review Inbox form.
// Every value is rendered by React (escaped); no raw HTML is used.

export interface AddPaymentReviewInboxProps {
  // Grant programs with no active inbox (the only programs the pop-up lists).
  programs: string[];
  values: { grantProgram: string; email: string };
  // Field errors keyed by field name ("grantProgram", "email"), or "form" for a general error.
  errors: Record<string, string>;
  // ACF agency domain the email must be in ("" when not configured).
  domain: string;
}

export interface PaymentReviewInboxesProps {
  inboxes: PaymentReviewInbox[];
  // Status message after a change ("" when none).
  notice: string;
  // AB#ST-031, criterion 3: the Add pop-up, shown over the list when set (opened by ?add=1 or a refused add).
  add?: AddPaymentReviewInboxProps;
}

export function PaymentReviewInboxes({ inboxes, notice, add }: PaymentReviewInboxesProps) {
  return createElement(
    'main',
    null,
    createElement('h1', null, 'Payment Review Inboxes'),
    notice !== '' ? createElement('p', { role: 'status' }, notice) : null,
    createElement('p', null, createElement('a', { href: '/payment-review-inboxes?add=1' }, 'Add Payment Review Inbox')),
    add !== undefined ? AddPaymentReviewInbox(add) : null,
    inboxes.length === 0
      ? createElement('p', null, 'No Payment Review Inboxes are active.')
      : createElement(
          'table',
          null,
          createElement('caption', null, 'Active Payment Review Inboxes'),
          createElement(
            'thead',
            null,
            createElement(
              'tr',
              null,
              createElement('th', { scope: 'col' }, 'Grant Program'),
              createElement('th', { scope: 'col' }, 'Email'),
              createElement('th', { scope: 'col' }, 'Action')
            )
          ),
          createElement(
            'tbody',
            null,
            inboxes.map((inbox) =>
              createElement(
                'tr',
                { key: inbox.id },
                createElement('td', null, inbox.grantProgram),
                createElement('td', null, inbox.email),
                createElement(
                  'td',
                  null,
                  createElement(
                    'form',
                    { method: 'post', action: '/payment-review-inboxes/remove' },
                    createElement('input', { type: 'hidden', name: 'id', value: inbox.id }),
                    createElement(
                      'button',
                      { type: 'submit', 'aria-label': `Remove ${inbox.email} from ${inbox.grantProgram}` },
                      'Remove'
                    )
                  )
                )
              )
            )
          )
        )
  );
}

// AB#ST-031, criterion 3: the Add pop-up (a modal dialog over the list). Without JavaScript it is still a form posted
// to the server, which checks the program eligibility and the email again.
export function AddPaymentReviewInbox({ programs, values, errors, domain }: AddPaymentReviewInboxProps) {
  const errorKeys = Object.keys(errors);
  // The first field with an error takes focus when the pop-up is shown again with errors; otherwise the program list does.
  const firstError = errorKeys.length > 0 ? (errorKeys.includes('grantProgram') ? 'grantProgram' : 'email') : 'grantProgram';
  const programError = errors.grantProgram;
  const emailError = errors.email;
  const formError = errorKeys.filter((k) => k !== 'grantProgram' && k !== 'email').map((k) => errors[k]);
  const emailHint = domain !== '' ? `Use an address in the ${domain} domain.` : '';
  const overlayStyle = {
    position: 'fixed' as const,
    inset: 0,
    background: 'rgba(0, 0, 0, 0.4)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  };
  const dialogStyle = { background: '#fff', padding: '1.5rem', maxWidth: '32rem', width: '100%', borderRadius: '4px' };
  return createElement(
    'div',
    { style: overlayStyle },
    createElement(
      'section',
      { role: 'dialog', 'aria-modal': true, 'aria-labelledby': 'pri-add-title', style: dialogStyle },
    createElement('h2', { id: 'pri-add-title' }, 'Add Payment Review Inbox'),
    formError.length > 0 ? createElement('p', { role: 'alert' }, formError.join(' ')) : null,
    programs.length === 0
      ? createElement('p', null, 'Every grant program already has an active Payment Review Inbox.')
      : createElement(
          'form',
          { method: 'post', action: '/payment-review-inboxes/add', noValidate: true },
          createElement(
            'div',
            null,
            createElement('label', { htmlFor: 'pri-program' }, 'Grant Program'),
            createElement(
              'select',
              {
                id: 'pri-program',
                name: 'grantProgram',
                required: true,
                defaultValue: values.grantProgram,
                'aria-invalid': programError !== undefined ? true : undefined,
                'aria-describedby': programError !== undefined ? 'pri-program-error' : undefined,
                autoFocus: firstError === 'grantProgram',
              },
              createElement('option', { value: '' }, 'Choose a grant program'),
              programs.map((p) => createElement('option', { key: p, value: p }, p))
            ),
            programError !== undefined
              ? createElement('p', { id: 'pri-program-error', role: 'alert' }, programError)
              : null
          ),
          createElement(
            'div',
            null,
            createElement('label', { htmlFor: 'pri-email' }, 'Email'),
            createElement('input', {
              id: 'pri-email',
              name: 'email',
              type: 'email',
              required: true,
              defaultValue: values.email,
              'aria-invalid': emailError !== undefined ? true : undefined,
              'aria-describedby': [emailHint !== '' ? 'pri-email-hint' : '', emailError !== undefined ? 'pri-email-error' : '']
                .filter((s) => s !== '')
                .join(' ') || undefined,
              autoFocus: firstError === 'email',
            }),
            emailHint !== '' ? createElement('p', { id: 'pri-email-hint' }, emailHint) : null,
            emailError !== undefined ? createElement('p', { id: 'pri-email-error', role: 'alert' }, emailError) : null
          ),
          createElement(
            'div',
            null,
            createElement('button', { type: 'submit' }, 'Add'),
            ' ',
            createElement('a', { href: '/payment-review-inboxes' }, 'Cancel')
          )
        ),
    programs.length === 0
      ? createElement('p', null, createElement('a', { href: '/payment-review-inboxes' }, 'Close'))
      : null
    )
  );
}
