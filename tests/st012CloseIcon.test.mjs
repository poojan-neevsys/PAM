import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const require = createRequire(import.meta.url);
const ts = require('typescript');
const { renderToStaticMarkup } = require('react-dom/server');
const jsxRuntime = require('react/jsx-runtime');
const here = dirname(fileURLToPath(import.meta.url));

function loadCloseIconLink() {
  const source = readFile(resolve(here, '../src/ContactsByGrant.tsx'), 'utf8');
  return source.then((text) => {
    const compiled = ts.transpileModule(text, {
      compilerOptions: {
        jsx: ts.JsxEmit.ReactJSX,
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2020,
      },
    }).outputText;
    const module = { exports: {} };
    const mockRequire = (name) => {
      if (name === 'react/jsx-runtime') return jsxRuntime;
      return {};
    };
    new Function('require', 'module', 'exports', compiled)(mockRequire, module, module.exports);
    return module.exports.CloseIconLink;
  });
}

test('CloseIconLink renders an accessible close link to the supplied return URL', async () => {
  const CloseIconLink = await loadCloseIconLink();
  const markup = renderToStaticMarkup(CloseIconLink({ href: '/contacts-by-recipient?region=West' }));

  assert.match(markup, /href="\/contacts-by-recipient\?region=West"/);
  assert.match(markup, /aria-label="Close"/);
  assert.match(markup, /title="Close"/);
  assert.match(markup, /<svg[^>]*aria-hidden="true"/);
});
