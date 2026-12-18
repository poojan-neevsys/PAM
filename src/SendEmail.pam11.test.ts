import { test } from 'node:test';
import assert from 'node:assert/strict';
import { convertEmailTemplateToEmailText, hasPlaceholderText } from './SendEmail';

test('replaces the single-brace FAIN placeholder used in the example subject', () => {
  assert.equal(
    convertEmailTemplateToEmailText('ACF Grant {FAIN} SF-425 Report Submission is Overdue', { fain: 'FAIN-123' }),
    'ACF Grant FAIN-123 SF-425 Report Submission is Overdue',
  );
});

test('recognizes an unresolved single-brace placeholder so it cannot be sent', () => {
  assert.equal(hasPlaceholderText('ACF Grant {FAIN}'), true);
});
