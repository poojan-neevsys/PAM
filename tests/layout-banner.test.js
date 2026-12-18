const test = require('node:test');
const assert = require('node:assert/strict');

const layoutPath = require.resolve('../dist/layout.js');

// Loads the built layout module with PAM_DEPLOYMENT_ENVIRONMENT set; htmlPage reads it at call time, so the caller renders
// inside the callback while the value is still set.
function withLayout(environment, render) {
  const prior = process.env.PAM_DEPLOYMENT_ENVIRONMENT;
  process.env.PAM_DEPLOYMENT_ENVIRONMENT = environment;
  try {
    return render(require(layoutPath));
  } finally {
    if (prior === undefined) delete process.env.PAM_DEPLOYMENT_ENVIRONMENT;
    else process.env.PAM_DEPLOYMENT_ENVIRONMENT = prior;
  }
}

test('page shells show the test banner before the top bar outside Production', () => {
  const { layout, html } = withLayout('staging', (layout) => ({ layout, html: layout.htmlPage('Example', '<p>Page</p>', '/example') }));
  const bannerIndex = html.indexOf('<div class="test-banner">ACF TEST ENVIRONMENT</div>');
  const topBarIndex = html.indexOf('<header class="topbar">');

  assert.notEqual(bannerIndex, -1);
  assert.ok(topBarIndex > bannerIndex);
  assert.match(layout.PAM_CSS, /\.test-banner\{height:8px[^}]*background:var\(--test-banner\)/);
  assert.match(layout.PAM_CSS, /--test-banner:#008000/);
});

test('page shells omit the test banner in Production', () => {
  const html = withLayout(' Production ', (layout) => layout.htmlPage('Example', '<p>Page</p>', '/example'));

  assert.equal(html.includes('ACF TEST ENVIRONMENT'), false);
});
