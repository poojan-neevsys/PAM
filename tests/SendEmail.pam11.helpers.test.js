const { test } = require('node:test');
const assert = require('node:assert/strict');
const { templateBodyToHtml } = require('../dist/SendEmail.js');

test('templateBodyToHtml renders overdue FFR rows as an escaped HTML table', () => {
  const html = templateBodyToHtml('Reports for ###FAIN###:\n###FFRItems###', {
    fain: 'FAIN-123',
    ffrItems: [{
      awardNumber: 'AWD-1',
      reportingPeriod: '2025-01-01 to 2025-03-31',
      reportingFrequency: 'Quarterly',
      dueDate: '<2025-04-30>',
    }],
  });

  assert.match(html, /Reports for FAIN-123/);
  assert.match(html, /<table>/);
  assert.match(html, /<th>Award Number<\/th>/);
  assert.match(html, /<td>AWD-1<\/td>/);
  assert.match(html, /&lt;2025-04-30&gt;/);
  assert.doesNotMatch(html, /###/);
});
