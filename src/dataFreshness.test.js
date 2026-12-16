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

// AB#ST-027, criterion 2: date-times show in US Eastern time with "ET" (12:34 UTC is 7:34 AM EST).
test('data freshness formats configured timestamps as US Eastern date-times', () => {
  assert.equal(
    dataFreshnessText({ PAM_DATA_LOADED_AT: '2025-03-04T12:34:56Z' }),
    'Data loaded: 3/4/2025 7:34 AM ET'
  );
});

// AB#ST-027, criterion 1: dates show as M/D/YYYY (the US Eastern calendar date of the stored time).
test('grant last-updated timestamps display as M/D/YYYY dates', () => {
  assert.equal(formatStoredDate('2025-03-04T12:34:56Z'), '3/4/2025');
  assert.equal(formatStoredDate('2025-03-05T03:00:00Z'), '3/4/2025');
  assert.equal(formatStoredDate(''), '');
});
