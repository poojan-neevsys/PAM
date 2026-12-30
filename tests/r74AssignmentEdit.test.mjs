import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AssignmentAlertsReport } from '../dist/AssignmentAlertsReport.js';
import { BulkEditGrantorAssignment } from '../dist/EditGrantorAssignment.js';
import { gridPaging } from '../dist/Pager.js';

const rows = [
  { id: 101, fain: 'FAIN-MGM', gsModule: 'MGM', alerts: [], recipient: 'Recipient A', grantProgram: 'Program', programOffice: 'Office', recipientState: 'CA', people: { GMS: [], GMO: [], PO: [], PAO: [] } },
  { id: 202, fain: 'FAIN-GMM', gsModule: 'GMM', alerts: [], recipient: 'Recipient B', grantProgram: 'Program', programOffice: 'Office', recipientState: 'NY', people: { GMS: [], GMO: [], PO: [], PAO: [] } },
];

function reportMarkup() {
  const path = '/reports/assignment-alerts';
  const filters = { portfolio: [], region: [], grantProgram: [], programOffice: [], recipient: [], gsModule: [], gms: [], gmo: [], po: [], pao: [], alert: [] };
  const options = Object.fromEntries(Object.keys(filters).map((key) => [key, []]));
  return renderToStaticMarkup(createElement(AssignmentAlertsReport, {
    rows,
    tiles: [],
    tab: 'all',
    tabHref: (tab) => `${path}?tab=${tab}`,
    filters,
    options,
    paging: gridPaging(new URLSearchParams(), path, rows.length, 20),
    path,
    editAssignmentEnabled: true,
    controls: { returnTo: `${path}?tab=all&portfolio=P1` },
  }));
}

test('AC2: the report selection form submits MGM checkboxes and retains the report URL', () => {
  const html = reportMarkup();
  assert.match(html, /action="\/grants\/edit-assignments"/);
  assert.match(html, /name="returnTo" value="\/reports\/assignment-alerts\?tab=all&amp;portfolio=P1"/);
  assert.match(html, /name="grants" value="101"[^>]*form="assignment-edit-form"/);
  assert.doesNotMatch(html, /name="grants" value="202"/);
});

test('AC4: the editor Cancel link and form preserve the report filters', () => {
  const returnTo = '/reports/assignment-alerts?tab=all&portfolio=P1';
  const html = renderToStaticMarkup(createElement(BulkEditGrantorAssignment, {
    grants: [{ id: 101, fain: 'FAIN-MGM' }],
    returnTo,
  }));
  assert.match(html, /href="\/reports\/assignment-alerts\?tab=all&amp;portfolio=P1">Cancel</);
  assert.match(html, /name="returnTo" value="\/reports\/assignment-alerts\?tab=all&amp;portfolio=P1"/);
});
