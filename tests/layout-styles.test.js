const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../src/layout.ts'), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;
const moduleRecord = { exports: {} };
vm.runInNewContext(compiled, { module: moduleRecord, exports: moduleRecord.exports });
const { PAM_CSS } = moduleRecord.exports;

test('shared CSS defines the requested page background, primary colour, and card styling', () => {
  assert.match(PAM_CSS, /--primary:#005FAA/);
  assert.match(PAM_CSS, /--bg:#F5F7FA/);
  assert.match(PAM_CSS, /body\{[^}]*background:var\(--bg\)/);
  assert.match(PAM_CSS, /main\{[^}]*background:#fff[^}]*border-radius:8px[^}]*box-shadow:/);
});

test('shared CSS styles table headers, alternating rows, and row hover', () => {
  assert.match(PAM_CSS, /thead th\{[^}]*background:var\(--primary\)/);
  assert.match(PAM_CSS, /tbody tr:nth-child\(even\)\{[^}]*background:/);
  assert.match(PAM_CSS, /tbody tr:hover\{[^}]*background:/);
});

test('shared CSS styles buttons and the assignments panel as a right-side overlay', () => {
  assert.match(PAM_CSS, /button,\.btn[^\{]*\{[^}]*background:var\(--primary\)[^}]*color:#fff/);
  assert.match(PAM_CSS, /\.btn-secondary\{background:#fff;color:var\(--primary\)\}/);
  assert.match(PAM_CSS, /aside\[role=dialog\]\{[^}]*position:fixed[^}]*right:0[^}]*box-shadow:/);
});
