const { test } = require('node:test');
const assert = require('node:assert/strict');
const { isContactEditEnabled } = require('./dist/featureFlags.js');
const { ContactActions } = require('./dist/ContactActions.js');

function withEnvironment(values, callback) {
  const keys = Object.keys(values);
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    callback();
  } finally {
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
}

// AB#ST-029 (NFR-MNT-01): no environment-name branching. Unset means off in every environment; the development and test
// configurations turn the switch on by setting PAM_FEATURE_CONTACTEDIT=true.
test('contact edit switch is off unless configured on, whatever NODE_ENV says', () => {
  assert.equal(isContactEditEnabled({ NODE_ENV: 'production' }), false);
  assert.equal(isContactEditEnabled({ NODE_ENV: 'development' }), false);
  assert.equal(isContactEditEnabled({ NODE_ENV: 'test' }), false);
  assert.equal(isContactEditEnabled({ NODE_ENV: 'development', PAM_FEATURE_CONTACTEDIT: 'true' }), true);
  assert.equal(isContactEditEnabled({ NODE_ENV: 'test', PAM_FEATURE_CONTACTEDIT: 'true' }), true);
});

test('contact edit switch accepts explicit true and false environment overrides', () => {
  assert.equal(isContactEditEnabled({ NODE_ENV: 'production', PAM_FEATURE_CONTACTEDIT: ' true ' }), true);
  assert.equal(isContactEditEnabled({ NODE_ENV: 'development', PAM_FEATURE_CONTACTEDIT: 'FALSE' }), false);
});

test('ContactActions renders no actions when the switch is off', () => {
  withEnvironment({ NODE_ENV: 'production', PAM_FEATURE_CONTACTEDIT: undefined }, () => {
    assert.equal(ContactActions(), null);
  });
});

test('ContactActions renders both action labels when the switch is on', () => {
  withEnvironment({ NODE_ENV: 'test', PAM_FEATURE_CONTACTEDIT: 'true' }, () => {
    const element = ContactActions();
    const labels = element.props.children.map((button) => button.props.children);
    assert.deepEqual(labels, ['Add Recipient Contact', 'Edit Contact']);
  });
});
