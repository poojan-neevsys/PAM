import test from 'node:test';
import assert from 'node:assert/strict';
import { linkedFilterChoices } from '../dist/routes/grantHelpers.js';

const people = (name) => ({ GMS: [name], GMO: [name], PO: [name], PAO: [name], AO: [name], 'PI/PD': [name] });
const row = (id, region, office, program, recipient, name, status = 'Open') => ({
  id,
  region,
  programOffice: office,
  grantProgram: program,
  portfolio: `Portfolio ${region}`,
  recipient,
  gsModule: `Module ${region}`,
  status,
  noteTags: [`Tag ${region}`],
  people: people(name),
});
const base = () => ({
  region: ['North', 'South'],
  programOffice: ['OHS', 'EPA'],
  grantProgram: ['Program North', 'Program South'],
  portfolio: ['Portfolio North', 'Portfolio South'],
  gsModule: ['Module North', 'Module South'],
  alert: ['Alert North', 'Alert South'],
  status: ['Open', 'Closed'],
  noteTag: ['Tag North', 'Tag South'],
  gms: ['North Person', 'South Person'],
  gmo: ['North Person', 'South Person'],
  po: ['North Person', 'South Person'],
  pao: ['North Person', 'South Person'],
  ao: ['North Person', 'South Person'],
  pipd: ['North Person', 'South Person'],
});
const storeFor = (rows, onRead = () => {}) => ({
  listGrantFilterRows(scope) {
    onRead(scope);
    return rows;
  },
  listActiveGrantAlerts() {
    return [];
  },
  listGrantRecipients() {
    throw new Error('linked choices should use the shared filter rows');
  },
});

test('AC1: a picked Region limits the other grant filter choices but not its own list', () => {
  const rows = [
    row(1, 'North', 'OHS', 'Program North', 'North Recipient', 'North Person'),
    row(2, 'South', 'EPA', 'Program South', 'South Recipient', 'South Person'),
  ];
  const choices = linkedFilterChoices(storeFor(rows), base(), { region: ['North'], status: [] });
  assert.deepEqual(choices.region, ['North', 'South']);
  assert.deepEqual(choices.programOffice, ['OHS']);
  assert.deepEqual(choices.grantProgram, ['Program North']);
  assert.deepEqual(choices.portfolio, ['Portfolio North']);
});

test('AC2: people-role and Recipient choices are linked to the other picked filters', () => {
  const rows = [
    row(1, 'North', 'OHS', 'Program North', 'North Recipient', 'North Person'),
    row(2, 'South', 'EPA', 'Program South', 'South Recipient', 'South Person'),
  ];
  const choices = linkedFilterChoices(storeFor(rows), base(), { programOffice: ['OHS'], status: [] });
  assert.deepEqual(choices.gms, ['North Person']);
  assert.deepEqual(choices.gmo, ['North Person']);
  assert.deepEqual(choices.po, ['North Person']);
  assert.deepEqual(choices.pao, ['North Person']);
  assert.deepEqual(choices.recipient, ['North Recipient']);
});

test('AC3: all filter choices use one shared grant-filter-row read', () => {
  let reads = 0;
  const store = storeFor([row(1, 'North', 'OHS', 'Program North', 'North Recipient', 'North Person')], () => { reads += 1; });
  linkedFilterChoices(store, base(), { status: [] });
  assert.equal(reads, 1);
});

test('AC4: unpicked choices retain the old recipient list, including recipients on closed grants', () => {
  const rows = [
    row(1, 'North', 'OHS', 'Program North', 'Open Recipient', 'North Person', 'Open'),
    row(2, 'South', 'EPA', 'Program South', 'Closed-only Recipient', 'South Person', 'Closed'),
  ];
  const choices = linkedFilterChoices(storeFor(rows), base());
  assert.deepEqual(choices.programOffice, ['OHS', 'EPA']);
  assert.ok(choices.recipient.includes('Closed-only Recipient'));
});
