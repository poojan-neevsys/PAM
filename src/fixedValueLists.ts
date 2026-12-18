import fs from 'node:fs';
import path from 'node:path';

// AB#P-10, criterion 3: the fixed value lists of the report filters. They are the N-02 reference lists kept in
// docs/reference/lov (one CSV per list), read once from the repository. The lists are reference data, not rows of the
// database, so no table is added for them.

const LOV_DIR = path.resolve(__dirname, '..', 'docs', 'reference', 'lov');

// The lists the report filters draw from: the file and the column that holds the value a filter stores and matches.
export const FIXED_LIST_PORTFOLIOS = { file: 'portfolios.csv', column: 'name' } as const;
export const FIXED_LIST_REGIONS = { file: 'regions.csv', column: 'name' } as const;
export const FIXED_LIST_GRANT_PROGRAMS = { file: 'grant-programs.csv', column: 'name' } as const;
export const FIXED_LIST_PROGRAM_OFFICES = { file: 'program-offices.csv', column: 'name' } as const;
export const FIXED_LIST_GS_MODULES = { file: 'gs-modules.csv', column: 'code' } as const;

// One CSV record split into fields. Quoted fields may hold commas, line breaks and doubled quotes ("").
export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        field += c;
      }
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(field);
      field = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += c;
    }
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ''));
}

const cache = new Map<string, string[]>();

// The distinct, non-empty values of one column of a fixed list, in the order of the file. A missing file gives an empty list.
export function fixedListValues(list: { file: string; column: string }): string[] {
  const key = `${list.file}#${list.column}`;
  const cached = cache.get(key);
  if (cached !== undefined) return [...cached];
  let values: string[] = [];
  try {
    const rows = parseCsv(fs.readFileSync(path.join(LOV_DIR, list.file), 'utf8'));
    const header = rows[0] ?? [];
    const index = header.indexOf(list.column);
    if (index >= 0) {
      values = [...new Set(rows.slice(1).map((r) => (r[index] ?? '').trim()).filter((v) => v !== ''))];
    }
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code !== 'ENOENT') throw e;
  }
  cache.set(key, values);
  return [...values];
}
