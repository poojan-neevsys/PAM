import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ContactStore,
  EVENT_TYPE_UEI_DATA_PULLED,
  EVENT_TYPE_UEI_EXPIRATION_CHANGED,
  EVENT_TYPE_UEI_EXPIRED,
} from '../dist/contactStore.js';

function shiftDay(day, offset) {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + offset);
  return date.toISOString().slice(0, 10);
}

function createStore(uei, expirationDate) {
  const state = { uei, expirationDate };
  const events = [];
  const db = {
    exec() {},
    prepare(sql) {
      if (sql.startsWith('SELECT uei, uei_expiration_date')) {
        return { get: () => ({ uei: state.uei, exp: state.expirationDate }) };
      }
      if (sql.startsWith('UPDATE grant_record SET uei')) {
        return {
          run(nextUei, nextExpiration) {
            state.uei = nextUei;
            state.expirationDate = nextExpiration;
            return { changes: 1 };
          },
        };
      }
      if (sql.startsWith('INSERT INTO event_log')) {
        return {
          run(...args) {
            events.push({
              recordId: args[1],
              eventTypeId: args[2],
              eventType: args[3],
              field: args[5],
              oldValue: args[6],
              newValue: args[7],
            });
          },
        };
      }
      // AB#PAM-11, criterion 2: the UEI history (grant_uei) of a changed UEI; no rows are read back by these tests.
      if (sql.includes('grant_uei')) {
        return {
          run() {
            return { changes: 1 };
          },
          get() {
            return undefined;
          },
        };
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    },
  };
  const store = Object.create(ContactStore.prototype);
  store.db = db;
  return { store, state, events };
}

test('setGrantUei records changed UEI data and a newly expired UEI expiration', () => {
  const today = new Date().toISOString().slice(0, 10);
  const oldExpiration = shiftDay(today, 10);
  const expiredExpiration = shiftDay(today, -10);
  const { store, events } = createStore('OLD-UEI', oldExpiration);

  assert.equal(store.setGrantUei(7, 'NEW-UEI', expiredExpiration), true);
  assert.deepEqual(events.map((event) => [
    event.recordId,
    event.eventTypeId,
    event.eventType,
    event.field,
    event.oldValue,
    event.newValue,
  ]), [
    ['g-7', EVENT_TYPE_UEI_DATA_PULLED, 'UEI Data Pulled', 'UEI', 'OLD-UEI', 'NEW-UEI'],
    ['g-7', EVENT_TYPE_UEI_EXPIRATION_CHANGED, 'UEI Expiration Changed', 'UEI Expiration Date', oldExpiration, expiredExpiration],
    ['g-7', EVENT_TYPE_UEI_EXPIRED, 'UEI Expired', 'UEI Expiration Date', oldExpiration, expiredExpiration],
  ]);
});

test('setGrantUei does not record UEI events when the stored values are unchanged', () => {
  const expiration = shiftDay(new Date().toISOString().slice(0, 10), 10);
  const { store, events } = createStore('SAME-UEI', expiration);

  assert.equal(store.setGrantUei(7, 'SAME-UEI', expiration), true);
  assert.deepEqual(events, []);
});
