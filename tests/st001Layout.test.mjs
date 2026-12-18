import { createRequire } from 'node:module';
import test from 'node:test';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const layout = require('../dist/layout.js');

function withDeploymentEnvironment(value, fn) {
  const original = process.env.PAM_DEPLOYMENT_ENVIRONMENT;
  if (value === undefined) delete process.env.PAM_DEPLOYMENT_ENVIRONMENT;
  else process.env.PAM_DEPLOYMENT_ENVIRONMENT = value;
  try {
    return fn();
  } finally {
    if (original === undefined) delete process.env.PAM_DEPLOYMENT_ENVIRONMENT;
    else process.env.PAM_DEPLOYMENT_ENVIRONMENT = original;
  }
}

function navFor(userName) {
  layout.setNavContextSource(() => ({ path: '/home', userName, groups: [] }));
  try {
    return layout.topNav('/home');
  } finally {
    layout.setNavContextSource(() => undefined);
  }
}

test('the shared shell defines the top navigation and caret menu styling', () => {
  assert.ok(layout.PAM_CSS.includes('.topnav summary::after{content:""'));
  assert.ok(layout.PAM_CSS.includes('.topnav details[open]>summary::after'));
  assert.ok(layout.PAM_CSS.includes('.topnav summary.active{font-weight:700;border-bottom-color:#fff}'));
});

test('the user menu includes an initials avatar and the signed-in user name', () => {
  const nav = navFor('ada lovelace');
  assert.ok(nav.includes('class="avatar" aria-hidden="true">AL</span>'));
  assert.ok(nav.includes('class="visually-hidden">ada lovelace</span>'));

  const escaped = navFor('<b>Bo</b> Smith');
  assert.ok(escaped.includes('class="avatar" aria-hidden="true">&lt;S</span>'));
  assert.ok(escaped.includes('class="visually-hidden">&lt;b&gt;Bo&lt;/b&gt; Smith</span>'));
});

test('the environment banner is omitted for production and styled as an 8px green strip', () => {
  assert.equal(withDeploymentEnvironment(' Production ', () => layout.isProductionDeployment()), true);
  assert.equal(withDeploymentEnvironment('staging', () => layout.isProductionDeployment()), false);
  assert.equal(withDeploymentEnvironment(undefined, () => layout.isProductionDeployment()), false);
  assert.doesNotMatch(withDeploymentEnvironment('production', () => layout.htmlPage('T', '', '/home')), /class="test-banner"/);
  assert.match(withDeploymentEnvironment('staging', () => layout.htmlPage('T', '', '/home')), /class="test-banner"/);
  assert.ok(layout.PAM_CSS.includes('.test-banner{height:8px;line-height:8px;background:var(--test-banner)'));
});
