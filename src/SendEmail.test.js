const assert = require('node:assert/strict');
const test = require('node:test');

const { convertEmailTemplateToEmailText, obligationPeriod } = require('../dist/SendEmail.js');

test('obligationPeriod uses the earliest start and latest end', () => {
  assert.equal(
    obligationPeriod({ budgetStarts: ['2025-04-01', '2024-10-01'], budgetEnds: ['2025-09-30', '2026-03-31'] }),
    '2024-10-01 to 2026-03-31'
  );
  assert.equal(obligationPeriod({ budgetStarts: [], budgetEnds: ['2026-03-31'] }), '');
});

test('convertEmailTemplateToEmailText replaces supplied tokens and preserves unknown ones', () => {
  const output = convertEmailTemplateToEmailText(
    '###FAIN###|###RecipientName###|###UEINumber###|###NumOfDays###|###ExpirationDate###|###DocumentNumber###|###ObligationPeriod###|###FFRItems###|###Unknown###',
    {
      fain: 'FAIN-1',
      recipientName: 'Recipient',
      ueiNumber: 'UEI-1',
      numOfDays: '10',
      expirationDate: '2026-01-31',
      documentNumber: 'DOC-1',
      budgetStarts: ['2025-10-01'],
      budgetEnds: ['2026-09-30'],
      ffrItems: [{ awardNumber: 'DOC-1', reportingPeriod: '2025', reportingFrequency: 'Annual', dueDate: '2026-01-30' }],
    }
  );

  assert.equal(
    output,
    'FAIN-1|Recipient|UEI-1|10|2026-01-31|DOC-1|2025-10-01 to 2026-09-30|Award Number | Reporting Period | Reporting Frequency | Report Due Date\nDOC-1 | 2025 | Annual | 2026-01-30|###Unknown###'
  );
});
