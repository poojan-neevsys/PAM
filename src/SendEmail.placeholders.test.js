const assert = require('node:assert/strict');
const test = require('node:test');

const { convertEmailTemplateToEmailText } = require('../dist/SendEmail.js');

test('No Drawdown uses the current document number when the obligation period is empty', () => {
  assert.equal(
    convertEmailTemplateToEmailText('###ObligationPeriod###', {
      templateName: 'No Drawdown',
      documentNumber: 'DOC-42',
      budgetStarts: [],
      budgetEnds: [],
    }),
    'DOC-42'
  );
});

test('other templates leave an empty obligation period empty', () => {
  assert.equal(
    convertEmailTemplateToEmailText('###ObligationPeriod###', {
      templateName: 'Standard Alert',
      documentNumber: 'DOC-42',
      budgetStarts: [],
      budgetEnds: [],
    }),
    ''
  );
});
