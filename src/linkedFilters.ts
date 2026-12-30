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
 * @param base    optional choices per filter key (the report's own list). With no other filter picked, a key gets its whole base list;
 *                 with other filters picked, the base list is narrowed to the values of the matching rows. Keys without a base list
 *                 get the sorted values of the matching rows.
 */
export function linkedFilterOptions<R, K extends string>(
  rows: readonly R[],
  picked: Partial<Record<K, LinkedPick>>,
  readValue: (row: R, filter: K) => LinkedRowValue,
  compare: (a: string, b: string) => number = defaultCompare,
  base?: Partial<Record<K, readonly string[]>>,
): Record<K, string[]> {
  const keys = Object.keys(picked) as K[];

  const pickedLists = {} as Record<K, string[]>;
  for (const key of keys) {
    pickedLists[key] = toList(picked[key] as LinkedRowValue);
  }

  // Each row's values are read once, for every filter key.
  const rowValues = rows.map((row) => {
    const values = {} as Record<K, string[]>;
    for (const key of keys) values[key] = toList(readValue(row, key));
    return values;
  });

  const result = {} as Record<K, string[]>;
  for (const target of keys) {
    const others = keys.filter((other) => other !== target && pickedLists[other].length > 0);
    const found = new Set<string>();

    for (const values of rowValues) {
      // Row must match every other picked filter (own picks do not limit own list).
      const matches = others.every((other) => values[other].some((v) => pickedLists[other].includes(v)));
      if (!matches) continue;

      // A row with several values counts for each of them.
      for (const v of values[target]) found.add(v);
    }

    // A picked value always stays in its own list, so it can be cleared.
    for (const v of pickedLists[target]) found.add(v);

    const baseList = base?.[target];
    if (baseList !== undefined) {
      // AB#pam-24 R-91, AC3: with no other filter picked, the whole base list comes back.
      const kept = others.length === 0 ? [...baseList] : baseList.filter((v) => found.has(v));
      for (const v of pickedLists[target]) if (!kept.includes(v)) kept.push(v);
      result[target] = kept;
    } else {
      result[target] = [...found].sort(compare);
    }
  }

  return result;
}
