const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ContactActions } = require('./dist/ContactActions.js');

test('enabled contact action buttons invoke their supplied handlers', () => {
  const previousNodeEnv = process.env.NODE_ENV;
  const previousOverride = process.env.PAM_FEATURE_CONTACTEDIT;
  process.env.NODE_ENV = 'test';
  process.env.PAM_FEATURE_CONTACTEDIT = 'true';

  try {
    let added = 0;
    let edited = 0;
    const element = ContactActions({
      onAddRecipientContact: () => { added += 1; },
      onEditContact: () => { edited += 1; },
    });
    const [addButton, editButton] = element.props.children;

    addButton.props.onClick();
    editButton.props.onClick();

    assert.equal(added, 1);
    assert.equal(edited, 1);
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
    if (previousOverride === undefined) delete process.env.PAM_FEATURE_CONTACTEDIT;
    else process.env.PAM_FEATURE_CONTACTEDIT = previousOverride;
  }
});
