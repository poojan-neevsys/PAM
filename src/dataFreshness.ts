// AB#ST-007 (FR-GEN-07): data freshness.
// pam.dataLoadedAt -> PAM_DATA_LOADED_AT: the completion time of the latest nightly load (ISO date-time).
// Settings come from configuration, never from code. Dates show as M/D/YYYY; date-times in US Eastern time with "ET" (AB#ST-027).

import { formatDisplayDate, formatDisplayDateTime } from './displayFormat';

export const DATA_LOADED_AT_UNAVAILABLE = 'Data load time not available';

// Parses an ISO date-time. A value without a zone is read as UTC. Returns undefined when empty or not a valid date-time.
function parseInstant(raw: string): Date | undefined {
  const t = raw.trim();
  if (t === '') return undefined;
  const withZone = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(t) ? `${t}Z` : t;
  const d = new Date(withZone);
  return isNaN(d.getTime()) ? undefined : d;
}

// AB#ST-007, criterion 1: the pam.dataLoadedAt setting, read through the configuration reader like the other
// pam.* settings (see signIn.ts and featureFlags.ts). Empty when not set.
export function readDataLoadedAtSetting(env: Record<string, string | undefined> = process.env): string {
  return (env.PAM_DATA_LOADED_AT ?? '').trim();
}

// AB#ST-007, criterion 1: pam.dataLoadedAt as a date-time. Undefined when the setting is not set or is not a valid date-time.
export function readDataLoadedAt(env: Record<string, string | undefined> = process.env): Date | undefined {
  return parseInstant(readDataLoadedAtSetting(env));
}

// The freshness line shown on every page (AB#ST-007, criterion 1).
export function dataFreshnessText(env: Record<string, string | undefined> = process.env): string {
  const loaded = readDataLoadedAt(env);
  if (loaded === undefined) return DATA_LOADED_AT_UNAVAILABLE;
  // AB#ST-027, criterion 2: date-times show in US Eastern time with "ET".
  return `Data loaded: ${formatDisplayDateTime(loaded)}`;
}

// AB#ST-007, criterion 2 (FR-GEN-07, answer 3) with AB#ST-027, criterion 1: a stored date-time shown as a date (M/D/YYYY).
// Empty when not recorded.
export function formatStoredDate(raw: string | undefined): string {
  const d = parseInstant(raw ?? '');
  return d === undefined ? '' : formatDisplayDate(d);
}
