import test from 'node:test';
import assert from 'node:assert/strict';
import { sendRoutingEmails } from '../dist/mpaRouting.js';

test('sendRoutingEmails calls onSent after each successful send and before the next send', async () => {
  const events = [];
  const emails = [{ subject: 'first' }, { subject: 'second' }];

  await sendRoutingEmails(
    emails,
    async (email) => events.push(`sent:${email.subject}`),
    (email) => events.push(`logged:${email.subject}`)
  );

  assert.deepEqual(events, [
    'sent:first',
    'logged:first',
    'sent:second',
    'logged:second',
  ]);
});

test('sendRoutingEmails does not call onSent for a failed send or continue to later emails', async () => {
  const events = [];
  const emails = [{ subject: 'first' }, { subject: 'second' }];

  await assert.rejects(
    sendRoutingEmails(
      emails,
      async (email) => {
        events.push(`attempt:${email.subject}`);
        throw new Error('send failed');
      },
      (email) => events.push(`logged:${email.subject}`)
    ),
    /send failed/
  );

  assert.deepEqual(events, ['attempt:first']);
});
