import fs from 'node:fs';
import path from 'node:path';

// AB#PAM-10, criterion 2: PAM reads the .env file in the repository root at start-up (npm start), so one file holds every
// setting (see .env.example). No package is used: the file is read here. A variable already set in the process environment
// wins over the file, so a deployment's own settings are never replaced by a copied file.

type Env = Record<string, string | undefined>;

const NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

// Parses the text of a .env file: one NAME=value per line; blank lines and lines starting with # are skipped; an optional
// leading "export " is ignored; a value may be wrapped in matching single or double quotes; an unquoted value may end with a
// " # comment".
export function parseEnvText(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    let line = rawLine.trim();
    if (line === '' || line.startsWith('#')) continue;
    if (line.startsWith('export ')) line = line.slice('export '.length).trim();
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const name = line.slice(0, eq).trim();
    if (!NAME_PATTERN.test(name)) continue;
    let value = line.slice(eq + 1).trim();
    const quote = value.charAt(0);
    if ((quote === '"' || quote === "'") && value.length >= 2 && value.endsWith(quote)) {
      value = value.slice(1, -1);
    } else {
      const comment = value.search(/\s#/);
      if (comment >= 0) value = value.slice(0, comment).trim();
    }
    values[name] = value;
  }
  return values;
}

// Sets every variable of the file that is not already set. Returns false when the file does not exist (nothing is changed).
// Any other read error (for example a file that exists but cannot be read) is thrown, so start-up never skips the file silently.
export function loadEnvFile(file: string, env: Env = process.env): boolean {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return false;
    throw e;
  }
  for (const [name, value] of Object.entries(parseEnvText(text))) {
    if (env[name] === undefined) env[name] = value;
  }
  return true;
}

// The .env file of the repository root. This module is in src/ (run from the sources) or dist/ (run by npm start); both sit one
// folder below the root.
export function loadRepoEnvFile(env: Env = process.env): boolean {
  return loadEnvFile(path.resolve(__dirname, '..', '.env'), env);
}
