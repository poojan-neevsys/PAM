import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { RecipientDetailFrame, RecipientInformation } from '../dist/RecipientDetail.js';
import { stateName } from '../dist/GrantDetailRightRail.js';

function elements(node, out = []) {
  if (Array.isArray(node)) {
    for (const child of node) elements(child, out);
  } else if (React.isValidElement(node)) {
    out.push(node);
    elements(node.props.children, out);
  }
  return out;
}

function text(node) {
  if (Array.isArray(node)) return node.map(text).join('');
  if (React.isValidElement(node)) return text(node.props.children);
  return typeof node === 'string' || typeof node === 'number' ? String(node) : '';
}

function informationTree(overrides = {}) {
  const summary = {
    name: 'Example Recipient',
    uei: 'ABC123456789',
    recipientState: 'California',
    businessType: 'Other',
    ein: '',
    activeGrants: 1,
    closedGrants: 0,
    lastModified: '',
    ueiRegistrationStatus: 'Active',
    ueiExpirationDate: '2026-01-19',
  };
  return RecipientInformation({
    summary,
    today: '2026-01-01',
    grants: [{
      id: 1,
      fain: 'FAIN-1',
      recipient: summary.name,
      region: '',
      grantProgram: 'Program One',
      programOffice: 'Office One',
      gsModule: '',
      people: { GMS: [], GMO: [], PO: [], PAO: [], AO: [], 'PI/PD': [] },
      status: 'Open',
      projectPeriodStart: '2024-01-02',
      projectPeriodEnd: '2024-12-31',
    }],
    total: 1,
    paging: {},
    alertsByGrant: new Map(),
    statusFilter: ['Open', 'Pending', 'Reopened'],
    alertFilter: [],
    search: '',
    sort: 'asc',
    alertOptions: [],
    railAlerts: [],
    recentActivity: [],
    hiddenFields: { name: summary.name },
    path: '/recipient-detail',
    ...overrides,
  });
}

test('recipient detail title is the name only and state names are spelled out', () => {
  const frame = RecipientDetailFrame({ name: 'Example Recipient', active: 'info' });
  const heading = elements(frame).find((element) => element.type === 'h1');
  assert.ok(heading);
  assert.equal(text(heading), 'Example Recipient');
  assert.equal(stateName('CA'), 'California');
});

test('related grants offer the requested status defaults and Closed choice', () => {
  const tree = informationTree();
  const statusFilter = elements(tree).find((element) => element.props.name === 'status');
  assert.ok(statusFilter);
  assert.deepEqual(statusFilter.props.selected, ['Open', 'Pending', 'Reopened']);
  assert.ok(statusFilter.props.options.some((option) => option.value === 'Closed'));
});

test('related grants render the ten columns in order and both project dates', () => {
  const tree = informationTree();
  const headers = elements(tree)
    .filter((element) => element.type === 'th' && element.props.scope === 'col')
    .map(text);
  assert.deepEqual(headers, [
    'FAIN ▲', 'Alerts', 'Grant Program', 'Program Office', 'Project Period',
    'Status', 'GMS', 'GMO', 'PO', 'PAO',
  ]);
  const periodCell = elements(tree).find((element) => element.type === 'td' && text(element).includes(' – '));
  assert.ok(periodCell);
  assert.match(text(periodCell), /1\/2\/2024/);
  assert.match(text(periodCell), /12\/31\/2024/);
});

test('UEI expiration box shows the day count', () => {
  const tree = informationTree();
  assert.ok(elements(tree).some((element) => text(element).includes('Days from UEI Expiration: 18')));
});
