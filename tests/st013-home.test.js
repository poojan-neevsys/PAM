import test from 'node:test';
import assert from 'node:assert/strict';
import { HomePage } from '../dist/Home.js';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

test('Home renders the assigned request and grant cards with the specified controls and column order', async () => {
  {
    const filters = {
      q: '', portfolio: '', region: '', grantProgram: '', programOffice: '', recipient: '',
      gmo: '', budgetEnd: '', projectEnd: '', noteTag: '', alert: '',
    };
    const html = renderToStaticMarkup(React.createElement(HomePage, {
      assignedCount: 0,
      paymentRequests: [],
      allGrants: [],
      grants: [],
      filters,
      sort: 'fain',
      dir: 'asc',
      showNav: false,
    }));

    assert.match(html, /My Assigned Payment Requests \(0\)/);
    assert.match(html, /href="\/payment-requests"[^>]*>See All<\/a>/);
    assert.match(html, /My Assigned Grants/);
    assert.match(html, /Add PAM Note to Selected Grants/);

    const filterStart = html.indexOf('name="q"');
    const filterEnd = html.indexOf('</form>', filterStart);
    const filterMarkup = html.slice(filterStart, filterEnd);
    const filterLabels = [
      'Portfolio', 'Region', 'Grant Program', 'Program Office', 'GMM/MGM',
      'Budget Period End Date', 'Project Period End Date', 'Note Tag', 'Alert',
    ];
    let previous = -1;
    for (const label of filterLabels) {
      const position = filterMarkup.indexOf(label);
      assert.ok(position > previous, `filter ${label} should appear after the prior filter`);
      previous = position;
    }

    const grantsTable = html.slice(html.indexOf('id="home-grants"'));
    const columnLabels = ['FAIN', 'Alerts', 'Recipient', 'Grant Program', 'Program Office', 'GMM/MGM', 'Budget Period End Date', 'Project Period End Date'];
    previous = -1;
    for (const label of columnLabels) {
      const position = grantsTable.indexOf(label);
      assert.ok(position > previous, `column ${label} should appear after the prior column`);
      previous = position;
    }
  }
});
