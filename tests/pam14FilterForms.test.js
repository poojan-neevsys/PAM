const test = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { renderToStaticMarkup } = require('react-dom/server');
const { PaymentRequestsQueue } = require('../dist/PaymentRequestsQueue.js');
const { RecipientGrid } = require('../dist/RecipientGridView.js');
const { GrantFilterForm } = require('../dist/contactsByGrant/filterForm.js');

function render(element) {
  return renderToStaticMarkup(element);
}

function assertNoStandaloneClearOrApply(html) {
  const menu = html.match(/<details class="pam-filter-menu"[\s\S]*?<\/details>/);
  const outsideMenu = menu ? html.replace(menu[0], '') : html;
  assert.doesNotMatch(html, /<button[^>]*>\s*(?:Apply Filters|Filter)\s*<\/button>/i);
  assert.doesNotMatch(outsideMenu, /Clear Filters/);
}

test('Payment Requests queue has no Filter button or standalone Clear Filters link', () => {
  const emptyFilters = {
    portfolio: [], region: [], grantProgram: [], programOffice: [], recipient: [], gsModule: [], gms: [], gmo: [], alert: [],
    decision: [], decisionBy: [], decisionOn: [], keyword: [],
  };
  const html = render(React.createElement(PaymentRequestsQueue, {
    rows: [], tab: 'active', filters: emptyFilters, nowMs: 0,
  }));
  assertNoStandaloneClearOrApply(html);
});

test('Grants and Contacts By Grant forms omit Apply and standalone Clear links and Grants has no chips or links above its bar', () => {
  const grants = render(React.createElement(GrantFilterForm, {
    filters: {}, action: '/grants', fields: [], clearHref: '/grants',
    manageHref: '/saved-filters', saveAsHref: '/grants?saveFilter=1',
  }));
  assertNoStandaloneClearOrApply(grants);
  assert.doesNotMatch(grants, /id="saved-filters"|class="saved-filter/);
  const filterRow = grants.indexOf('pam-filter-row');
  assert.ok(filterRow >= 0);
  assert.ok(grants.indexOf('Save Filters As…') > filterRow);
  assert.ok(grants.indexOf('Manage My Filters') > filterRow);

  const recipientFilters = {
    portfolio: [], region: [], grantProgram: [], programOffice: [], recipientState: [], businessType: [],
    noteTag: [], taskStatus: [], alert: [],
  };
  const recipients = render(React.createElement(RecipientGrid, {
    rows: [], tab: 'active', tabHref: () => '/recipients', filters: recipientFilters, keyword: '', options: {},
  }));
  assertNoStandaloneClearOrApply(recipients);
});
