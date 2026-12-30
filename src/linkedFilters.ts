// AB#pam-24 R-90: linked filters.
// A picked filter limits the choices of every OTHER filter. A filter's own picks
// never limit its own list, and a picked value always stays in its own list so it
// can be cleared. Date ranges and search are not passed in here, so they never limit.

/** A filter pick: a single value, several values, or nothing (not picked). */
export type LinkedPick = string | readonly string[] | null | undefined;

/** A row's value(s) for one filter. A row can carry several values (e.g. two GMS). */
export type LinkedRowValue = string | readonly string[] | null | undefined;

function toList(value: LinkedRowValue): string[] {
  if (value === null || value === undefined) return [];
  const items: readonly string[] = Array.isArray(value) ? value : [value as string];
  return items.filter((v) => typeof v === 'string' && v !== '');
}

const defaultCompare = (a: string, b: string) => a.localeCompare(b);

/**
 * For each filter key in `picked`, returns the values that can be chosen for it:
 * values found in rows that match all the other picked filters, plus that filter's own picked values.
 *
 * @param rows     rows to read values from
 * @param picked   picked value(s) per filter key; empty/null/undefined means not picked
 * @param readValue reads one filter's value(s) from a row
 * @param compare  sort order for the returned lists (default: localeCompare)
 */
export function linkedFilterOptions<R, K extends string>(
  rows: readonly R[],
  picked: Partial<Record<K, LinkedPick>>,
  readValue: (row: R, filter: K) => LinkedRowValue,
  compare: (a: string, b: string) => number = defaultCompare,
): Record<K, string[]> {
  const keys = Object.keys(picked) as K[];

  const pickedLists = {} as Record<K, string[]>;
  for (const key of keys) {
    pickedLists[key] = toList(picked[key] as LinkedRowValue);
  }

  const result = {} as Record<K, string[]>;
  for (const target of keys) {
    const found = new Set<string>();

    for (const row of rows) {
      // Row must match every other picked filter (own picks do not limit own list).
      let matches = true;
      for (const other of keys) {
        if (other === target) continue;
        const wanted = pickedLists[other];
        if (wanted.length === 0) continue;
        const have = toList(readValue(row, other));
        if (!have.some((v) => wanted.includes(v))) {
          matches = false;
          break;
        }
      }
      if (!matches) continue;

      // A row with several values counts for each of them.
      for (const v of toList(readValue(row, target))) found.add(v);
    }

    // A picked value always stays in its own list, so it can be cleared.
    for (const v of pickedLists[target]) found.add(v);

    result[target] = [...found].sort(compare);
  }

  return result;
}
