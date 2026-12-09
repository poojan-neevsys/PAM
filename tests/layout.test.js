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
const { htmlPage } = moduleRecord.exports;

test('htmlPage renders the shared shell and highlights the current navigation link', () => {
  const html = htmlPage('By Grant', '<main>Grant content</main>', '/grants');

  assert.match(html, /<header class="topbar"><a class="brand" href="\/">PAM<\/a><\/header>/);
  assert.match(html, /href="\/grants" aria-current="page" class="active">By Grant<\/a>/);
  assert.match(html, /href="\/">Contacts<\/a>/);
  assert.match(html, /href="\/recipients">By Recipient<\/a>/);
  assert.match(html, /href="\/contacts-by-contact">By Contact<\/a>/);
  assert.equal((html.match(/aria-current="page"/g) || []).length, 1);
  assert.match(html, /href="\/pam\.css"/);
  assert.match(html, /<main>Grant content<\/main>/);
});
