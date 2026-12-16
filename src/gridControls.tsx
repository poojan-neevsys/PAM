import type { ReactNode } from 'react';

// AB#ST-026, criterion 1 (NFR-USE-04): the filter select and the metric tile shared by every page that has a filter or a tile.
// Home, the Payment Requests Queue, the Recipients grid and the Grants metric tiles all draw them from here, so they look and
// behave the same. The grid badges are the shared AlertBadges (PaymentRequestsQueue.tsx).

export interface GridFilterOption {
  value: string;
  label: string;
}

type GridFilterSelectProps = {
  // The id of the select (its label points at it).
  id: string;
  name: string;
  label: string;
  options: GridFilterOption[];
} & (
  // Multi-select: a list of selected values, no "All" choice (nothing selected means the filter is not applied).
  | { multiple: true; selected: string[] }
  // Single select: the selected value; the first choice is "All" (value '').
  | { multiple?: false; selected: string }
);

// AB#ST-026, criterion 1: the one filter select of the pages. Single-valued filters (Home) show an "All" choice first;
// multi-valued filters (the queue and the Recipients grid) list their values.
export function GridFilterSelect(props: GridFilterSelectProps) {
  const { id, name, label, options } = props;
  if (props.multiple) {
    return (
      <p>
        <label htmlFor={id}>{label}</label>{' '}
        <select id={id} name={name} multiple defaultValue={props.selected}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </select>
      </p>
    );
  }
  return (
    <p>
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={props.selected}>
        <option value="">All</option>
        {options.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    </p>
  );
}

// AB#ST-026, criterion 1 (FR-GEN-05): one metric tile (a card in a list). `children` holds any extra lines of the tile
// (for example its level or its trend).
export function MetricTile({ label, value, children }: { label: string; value: ReactNode; children?: ReactNode }) {
  return (
    <li className="card">
      <p>{label}</p>
      <p><strong>{value}</strong></p>
      {children}
    </li>
  );
}
