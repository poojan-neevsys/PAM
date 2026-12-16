import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import Module from 'node:module';
import test from 'node:test';
import ts from 'typescript';

const here = dirname(fileURLToPath(import.meta.url));
const filename = resolve(here, '../src/signIn.ts');
const source = readFileSync(filename, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    esModuleInterop: true,
  },
}).outputText;
const loaded = new Module(filename);
loaded.filename = filename;
loaded.paths = Module._nodeModulePaths(dirname(filename));
const realRequire = createRequire(filename);
loaded.require = (specifier) => {
  if (specifier === './layout') return { htmlPage: (_title, body) => body };
  return realRequire(specifier);
};
loaded._compile(compiled, filename);
const { azurePrincipalOf, isAllowedEmailDomain, isAzureAuthOn, readAdminEmails, readAllowedEmailDomain, readDefaultGroups } = loaded.exports;

 test('Azure auth is enabled only by a case-insensitive true setting', () => {
  assert.equal(isAzureAuthOn({ PAM_TRUST_AZURE_AUTH: ' TRUE ' }), true);
  assert.equal(isAzureAuthOn({ PAM_TRUST_AZURE_AUTH: 'yes' }), false);
  assert.equal(isAzureAuthOn({}), false);
});

test('allowed domain defaults and matches case-insensitively', () => {
  assert.equal(readAllowedEmailDomain({}), 'neevsys.com');
  assert.equal(readAllowedEmailDomain({ PAM_ALLOWED_EMAIL_DOMAIN: ' Example.COM ' }), 'example.com');
  assert.equal(isAllowedEmailDomain('Person@NEEVSYS.COM', 'neevsys.com'), true);
  assert.equal(isAllowedEmailDomain('Person@other.com', 'neevsys.com'), false);
});

test('admin and default group settings parse comma-separated values', () => {
  assert.deepEqual(readAdminEmails({ PAM_ADMIN_EMAILS: ' Admin@neevsys.com, ,second@neevsys.com ' }), [
    'admin@neevsys.com',
    'second@neevsys.com',
  ]);
  assert.deepEqual(readDefaultGroups({}), ['ALL_USERS']);
  assert.deepEqual(readDefaultGroups({ PAM_DEFAULT_GROUPS: 'TEAM_A, TEAM_B,TEAM_A' }), ['TEAM_A', 'TEAM_B']);
});

test('Azure principal reads the email header and name claim', () => {
  const principal = Buffer.from(JSON.stringify({ claims: [{ typ: 'name', val: 'Taylor Example' }] })).toString('base64');
  assert.deepEqual(azurePrincipalOf(' Taylor@neevsys.com ', principal), {
    email: 'Taylor@neevsys.com',
    displayName: 'Taylor Example',
  });
  assert.equal(azurePrincipalOf('not-an-email', principal), undefined);
});

test('Azure principal rejects an overlength email header instead of accepting a truncated identity', () => {
  const principal = Buffer.from(JSON.stringify({ claims: [] })).toString('base64');
  assert.equal(azurePrincipalOf(`a@b.com${' '.repeat(247)}extra`, principal), undefined);
});
