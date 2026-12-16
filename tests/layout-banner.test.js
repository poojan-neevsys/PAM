const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

function loadLayout(environment) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'layout.ts'), 'utf8');
  const compiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
    },
  }).outputText;
  const exports = {};
  vm.runInNewContext(compiled, {
    exports,
    process: { env: { PAM_DEPLOYMENT_ENVIRONMENT: environment } },
  });
  return exports;
}

test('page shells show the test banner before the top bar outside Production', () => {
  const layout = loadLayout('staging');
  const html = layout.htmlPage('Example', '<p>Page</p>', '/example');
  const bannerIndex = html.indexOf('<div class="test-banner">ACF TEST ENVIRONMENT</div>');
  const topBarIndex = html.indexOf('<header class="topbar">');

  assert.notEqual(bannerIndex, -1);
  assert.ok(topBarIndex > bannerIndex);
  assert.match(layout.PAM_CSS, /\.test-banner\{height:8px[^}]*background:var\(--test-banner\)/);
  assert.match(layout.PAM_CSS, /--test-banner:#008000/);
});

test('page shells omit the test banner in Production', () => {
  const layout = loadLayout(' Production ');
  const html = layout.htmlPage('Example', '<p>Page</p>', '/example');

  assert.equal(html.includes('ACF TEST ENVIRONMENT'), false);
});
