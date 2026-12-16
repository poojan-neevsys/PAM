import { FilterIconButtons, FilterSearchBox, GridFilterSelect } from './gridControls';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { recipientDetailHref } from './RecordLinks';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import type { RecipientGridFilters, RecipientGridRow, RecipientGridTab } from './recipientGrid';
import { RecipientMetricsPanel } from './RecipientMetricsView';
import type { RecipientMetricsData } from './recipientMetrics';

// AB#ST-024, FR-REC-02: the filters of the Recipients grid, in the order the form shows them.
export const RECIPIENT_GRID_FILTERS: { name: keyof RecipientGridFilters; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'recipientState', label: 'State/Territory' },
  { name: 'businessType', label: 'Business Type' },
  { name: 'alert', label: 'Alert' },
];

// AB#ST-024, FR-REC-02: the two tabs, in order.
const RECIPIENT_GRID_TABS: { tab: RecipientGridTab; label: string }[] = [
  { tab: 'active', label: 'Active' },
  { tab: 'all', label: 'All' },
];

export interface RecipientGridProps {
  rows: RecipientGridRow[];
  tab: RecipientGridTab;
  // The link of each tab (keeps the filters and the search).
  tabHref: (tab: RecipientGridTab) => string;
  filters: RecipientGridFilters;
  keyword: string;
  // The choices of each filter (by filter name).
  options: Record<string, string[]>;
  // AB#ST-013, FR-GRID-03: the page of rows shown, with its paging controls. Without it every row is shown.
  paging?: GridPaging;
  // The path the grid is served on (the Recipients entry point is /recipients); the filter form submits to it.
  path?: string;
  // AB#ST-023, FR-REC-01: the Recipients metrics (tiles and donuts) shown above the grid. Without it no metrics are shown.
  metrics?: RecipientMetricsData;
}

// AB#ST-006, criteria 1-3 (00-shared.md, Filter bar): the filter rows wrap; the icon buttons sit at the end of the first row.
const FILTER_ROW_STYLE = { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 6 } as const;

// AB#ST-024, FR-REC-02 (criteria 1-3): the Recipients grid with the Active and All tabs, the filters and the search.
export function RecipientGrid({ rows, tab, tabHref, filters, keyword, options, paging, path = '/recipients', metrics }: RecipientGridProps) {
  const shown = paging ? rows.slice(paging.win.start, paging.win.end) : rows;
  // AB#ST-016, criterion 1: Refresh reloads this grid with its tab, search and applied filters.
  const refreshParams = new URLSearchParams({ tab });
  if (keyword !== '') refreshParams.set('q', keyword);
  for (const f of RECIPIENT_GRID_FILTERS) for (const v of filters[f.name]) refreshParams.append(f.name, v);
  const refreshQuery = refreshParams.toString();
  return (
    <main className="recipients-page">
      <h1>Recipients</h1>
      {/* AB#ST-023, criteria 1-2 (FR-REC-01): the metric tiles, the two donuts and the fine print, above the grid. */}
      {metrics !== undefined && <RecipientMetricsPanel metrics={metrics} />}
      <nav className="view-tabs" aria-label="Recipients tabs">
        {RECIPIENT_GRID_TABS.map((t) => (
          <a
            key={t.tab}
            href={tabHref(t.tab)}
            className={t.tab === tab ? 'active' : undefined}
            aria-current={t.tab === tab ? 'page' : undefined}
          >
            {t.label}
          </a>
        ))}
      </nav>
      <form method="get" action={path} aria-label="Filters">
        <input type="hidden" name="tab" value={tab} />
        {/* AB#ST-006, criteria 1-3 (FR-UI-02, 00-shared.md Filter bar): row one holds the search box, the filter boxes and, at
            its end, the Saved filters and Refresh icon buttons (this grid has no export). */}
        <div style={FILTER_ROW_STYLE}>
          <FilterSearchBox id="recipient-grid-q" name="q" value={keyword} />
          {/* AB#ST-026, criterion 1: the shared multi-select. Selected values stay listed even when the data no longer offers them. */}
          {RECIPIENT_GRID_FILTERS.map((f) => (
            <GridFilterSelect
              key={f.name}
              multiple
              id={`filter-${f.name}`}
              name={f.name}
              label={f.label}
              selected={filters[f.name]}
              options={[...new Set([...(options[f.name] ?? []), ...filters[f.name]])].map((v) => ({ value: v, label: v }))}
            />
          ))}
          <FilterIconButtons idPrefix="recipients" savedFiltersHref="/saved-filters" refreshHref={`${path}?${refreshQuery}`} />
        </div>
        <button type="submit">Apply filters</button>{' '}
        <a id="recipient-grid-clear" href={`${path}?tab=${tab}`}>Clear Filters</a>
      </form>
      <table>
        <caption>{tab === 'all' ? 'All recipients' : 'Recipients with at least one active grant'}</caption>
        <thead>
          <tr>
            <th scope="col">Recipient</th>
            <th scope="col">State/Territory</th>
            <th scope="col">Business Type</th>
            <th scope="col">Active Grants</th>
            <th scope="col">Closed Grants</th>
            <th scope="col">UEI</th>
            <th scope="col">Days from Expiration</th>
            <th scope="col">Alert</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((r, i) => (
            <tr key={`${i}-${r.uei}-${r.name}`}>
              <th scope="row">{r.named ? <a href={recipientDetailHref(r.name)}>{r.name}</a> : r.name}</th>
              <td>{orEmptyDash(r.recipientState)}</td>
              <td>{orEmptyDash(r.businessType)}</td>
              <td>{r.activeGrants}</td>
              <td>{r.closedGrants}</td>
              <td>{orEmptyDash(r.uei)}</td>
              <td>{r.daysFromExpiration === null ? EMPTY_VALUE : r.daysFromExpiration}</td>
              <td>{orEmptyDash(r.alert)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {/* MSG-07 / ST-009, criterion 1: a grid with no rows shows "No items available". */}
      {shown.length === 0 && <NoItemsMessage />}
      {/* AB#ST-013, FR-GRID-03: paging controls and the count of the rows. */}
      {paging && <Pager idPrefix="recipient-grid" label="Recipients pages" total={rows.length} {...paging} />}
    </main>
  );
}
