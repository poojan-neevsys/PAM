const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  DATA_LOADED_AT_UNAVAILABLE,
  dataFreshnessText,
  formatStoredDate,
  readDataLoadedAtSetting,
} = require('../dist/dataFreshness.js');

test('settings reader returns the configured data-load timestamp', () => {
  assert.equal(
    readDataLoadedAtSetting({ PAM_DATA_LOADED_AT: '2025-03-04T12:34:56Z' }),
    '2025-03-04T12:34:56Z'
  );
});

test('data freshness reports when the load time is unavailable', () => {
  assert.equal(dataFreshnessText({}), DATA_LOADED_AT_UNAVAILABLE);
});

test('data freshness formats configured timestamps as UTC date-times', () => {
  assert.equal(
    dataFreshnessText({ PAM_DATA_LOADED_AT: '2025-03-04T12:34:56Z' }),
    'Data loaded: 2025-03-04 12:34 (UTC)'
  );
});

test('grant last-updated timestamps display as yyyy-mm-dd dates', () => {
  assert.equal(formatStoredDate('2025-03-04T12:34:56Z'), '2025-03-04');
  assert.equal(formatStoredDate(''), '');
});
