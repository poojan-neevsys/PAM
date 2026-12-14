// AB#ST-008, criterion 1 (FR-GEN-08): an empty value is shown as an en dash in grids and on detail cards.

export const EMPTY_VALUE = '–';

// Returns the value, or the empty-value dash when the value is empty or only spaces.
export const orEmptyDash = (value: string | null | undefined): string =>
  value === null || value === undefined || value.trim() === '' ? EMPTY_VALUE : value;
