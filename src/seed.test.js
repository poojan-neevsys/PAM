import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SF425_OVERDUE_TEMPLATE } from './seed.ts';

test('SF-425 Submission Overdue template contains the required text and closing', () => {
  const requiredText =
    'your Federal Financial Report (FFR) SF-425 for grant ###FAIN### is overdue. ' +
    'Please submit your financial report as soon as possible through Payment Management Services (PMS) to resolve compliance issues. ' +
    'The following FFR SF-425 submission(s) is/are overdue: ###FFRItems###';

  assert.equal(SF425_OVERDUE_TEMPLATE.name, 'SF-425 Submission Overdue');
  assert.ok(SF425_OVERDUE_TEMPLATE.body.includes(requiredText));
  assert.ok(
    SF425_OVERDUE_TEMPLATE.body.endsWith(
      'If you have any questions, please contact your Grants Management Team.\n\nThank you,'
    )
  );
});
