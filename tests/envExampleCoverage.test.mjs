import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcRoot = path.join(repoRoot, 'src');
const examplePath = path.join(repoRoot, '.env.example');

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(fullPath);
    if (!entry.isFile() || !/\.(?:[cm]?[jt]s)$/.test(entry.name) || /\.(?:test|spec)\./.test(entry.name)) return [];
    return [fullPath];
  });
}

test('every literal environment setting read in src is documented in .env.example', () => {
  const exampleText = fs.readFileSync(examplePath, 'utf8');
  const exampleKeys = new Set(
    exampleText.split(/\r?\n/).map((line) => /^([A-Z_][A-Z0-9_]*)=/.exec(line)?.[1]).filter(Boolean),
  );
  const missing = new Set();
  const settingAccess = /\b(?:process\.)?env(?:\?\.)?(?:\.([A-Z_][A-Z0-9_]*)|\[['"]([A-Z_][A-Z0-9_]*)['"]\])/g;

  for (const file of sourceFiles(srcRoot)) {
    const source = fs.readFileSync(file, 'utf8');
    for (const match of source.matchAll(settingAccess)) {
      const key = match[1] ?? match[2];
      if (!exampleKeys.has(key)) missing.add(key);
    }
  }

  assert.deepEqual([...missing].sort(), [], `Missing from .env.example: ${[...missing].sort().join(', ')}`);
});

test('each .env.example setting has a one-line comment immediately above it', () => {
  const lines = fs.readFileSync(examplePath, 'utf8').split(/\r?\n/);
  const uncommented = [];
  for (let i = 0; i < lines.length; i += 1) {
    if (/^[A-Z_][A-Z0-9_]*=/.test(lines[i]) && !/^\s*#/.test(lines[i - 1] ?? '')) {
      uncommented.push(lines[i].slice(0, lines[i].indexOf('=')));
    }
  }
  assert.deepEqual(uncommented, [], `Settings without an immediately preceding comment: ${uncommented.join(', ')}`);
});
