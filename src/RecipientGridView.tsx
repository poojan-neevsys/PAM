import { FilterIconButtons, FilterSearchBox, GridFilterSelect } from './gridControls';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { recipientDetailHref } from './RecordLinks';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import type { RecipientGridFilters, RecipientGridRow, RecipientGridTab } from './recipientGrid';
import { RecipientMetricsPanel } from './RecipientMetricsView';
import type { DonutLink } from './RecipientMetricsView';
import { UEI_STATUS_ALERT_NAMES } from './recipientMetrics';
import type { RecipientMetricsData, UeiExpirationStatus } from './recipientMetrics';

// AB#ST-024, FR-REC-02: the filters of the Recipients grid, in the order the form shows them.
export const RECIPIENT_GRID_FILTERS: { name: keyof RecipientGridFilters; label: string }[] = [
  { name: 'portfolio', label: 'Portfolio' },
  { name: 'region', label: 'Region' },
  { name: 'grantProgram', label: 'Grant Program' },
  { name: 'programOffice', label: 'Program Office' },
  { name: 'recipientState', label: 'State/Territory' },
  { name: 'businessType', label: 'Business Type' },
  // AB#ST-019, AC2 (08-09-recipients.md): the Note Tag and Task Status filters, as on the Appian Recipients page.
  { name: 'noteTag', label: 'Note Tag' },
  { name: 'taskStatus', label: 'Task Status' },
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
  // AB#PAM-10, round 4 (NFR-PRF): when given, rows is only the page shown and total is the number of rows that match.
  total?: number;
}

// AB#ST-006, criteria 1-3 (00-shared.md, Filter bar) / AB#PAM-14, U-08.4 G-REC-07 (AC6, AC7): two rows of five equal boxes each.
// Row one is search + four filters, then the icon buttons in the sixth column; row two is the last five filters.
const FILTER_ROW_STYLE = {
  display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', alignItems: 'center', gap: 6, width: '100%', marginBottom: 6,
} as const;
const FILTER_ROW_ONE_STYLE = { ...FILTER_ROW_STYLE, gridTemplateColumns: 'repeat(5, minmax(0, 1fr)) auto' } as const;

// AB#ST-019, AC1-AC2 (FR-UI-07, 08-09-recipients.md): the collapsible "All Recipients" card. The chevron before the title turns
// when the card is collapsed; the tabs show in UPPERCASE ("ACTIVE", "ALL") as in the Appian page.
const RECIPIENTS_CARD_CSS = `.recipients-all{padding:0 10px 10px;}
.recipients-all>summary{list-style:none;cursor:pointer;display:flex;align-items:center;gap:6px;padding:10px 0;border-bottom:1px solid #D4D4D4;}
.recipients-all>summary::-webkit-details-marker{display:none;}
.recipients-all>summary:focus-visible{outline:2px solid #264A64;outline-offset:2px;}
.recipients-all-title{margin:0;font-size:18px;font-weight:700;color:#264A64;}
.recipients-chevron{display:inline-block;color:#264A64;transition:transform .15s;}
.recipients-all:not([open])>summary .recipients-chevron{transform:rotate(-90deg);}
.recipients-all .view-tabs a{text-transform:uppercase;}`;

// AB#ST-024, FR-REC-02 (criteria 1-3): the Recipients grid with the Active and All tabs, the filters and the search.
export function RecipientGrid({ rows, tab, tabHref, filters, keyword, options, paging, path = '/recipients', metrics, total }: RecipientGridProps) {
  // With a total, the rows are already the page (read paged in SQL); otherwise the page is cut here.
  const shown = paging && total === undefined ? rows.slice(paging.win.start, paging.win.end) : rows;
  const matchCount = total ?? rows.length;
  // AB#ST-016, criterion 1: Refresh reloads this grid with its tab, search and applied filters.
  const refreshParams = new URLSearchParams({ tab });
  if (keyword !== '') refreshParams.set('q', keyword);
  for (const f of RECIPIENT_GRID_FILTERS) for (const v of filters[f.name] ?? []) refreshParams.append(f.name, v);
  const refreshQuery = refreshParams.toString();
  // AB#PAM-14, U-08.4 G-REC-06 (AC5): a donut segment or legend line filters the grid to its UEI alert; the same link again clears it.
  // The other filters, the search and the tab are kept.
  const ueiLinkOf = (status: UeiExpirationStatus): DonutLink => {
    const name = UEI_STATUS_ALERT_NAMES[status];
    const active = (filters.alert ?? []).includes(name);
    const p = new URLSearchParams({ tab });
    if (keyword !== '') p.set('q', keyword);
    for (const f of RECIPIENT_GRID_FILTERS) {
      if (f.name === 'alert') continue;
      for (const v of filters[f.name] ?? []) p.append(f.name, v);
    }
    for (const v of filters.alert ?? []) if (v !== name) p.append('alert', v);
    if (!active) p.append('alert', name);
    return { href: `${path}?${p.toString()}`, active };
  };
  const renderFilter = (f: { name: keyof RecipientGridFilters; label: string }) => (
    // AB#ST-026, criterion 1: the shared multi-select. Selected values stay listed even when the data no longer offers them.
    <GridFilterSelect
      key={f.name}
      multiple
      id={`filter-${f.name}`}
      name={f.name}
      label={f.label}
      selected={filters[f.name] ?? []}
      options={[...new Set([...(options[f.name] ?? []), ...(filters[f.name] ?? [])])].map((v) => ({ value: v, label: v }))}
    />
  );
  return (
    <main className="recipients-page">
      <h1>Recipients</h1>
      {/* AB#ST-023, criteria 1-2 (FR-REC-01): the metric tiles, the two donuts and the fine print, above the grid. */}
      {metrics !== undefined && <RecipientMetricsPanel metrics={metrics} ueiLinkOf={ueiLinkOf} />}
      {/* AB#ST-019, AC1 (FR-UI-07): the "All Recipients" card holds the ACTIVE and ALL tabs, the filters and the grid.
          AB#ST-019, AC2: a native details element, open by default, so the card collapses and expands again from the keyboard too. */}
      <details className="card recipients-all" open style={{ marginTop: 16 }}>
        <style>{RECIPIENTS_CARD_CSS}</style>
        <summary>
          <span className="recipients-chevron" aria-hidden="true">&#x25BE;</span>
          <h2 className="recipients-all-title">All Recipients</h2>
        </summary>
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
          <div style={FILTER_ROW_ONE_STYLE}>
            <FilterSearchBox id="recipient-grid-q" name="q" value={keyword} />
            {/* AB#ST-026, criterion 1: the shared multi-select. Selected values stay listed even when the data no longer offers them. */}
            {RECIPIENT_GRID_FILTERS.slice(0, 4).map(renderFilter)}
            {/* AB#PAM-10, criterion 6 (08-09-recipients.md): the Export icon downloads the rows of the selected tab (Active or All) with the
                same filters and search; the export link carries the tab, so the file matches the screen.
                AB#PAM-14, U-08.4 G-REC-08 (AC8): the Export icon is on the ACTIVE tab only (the ALL tab has Saved filters and Refresh). */}
            <FilterIconButtons
              idPrefix="recipients"
              style={{ gridColumn: 6, gridRow: 1, marginLeft: 0 }}
              exportHref={tab === 'active' ? `/recipients/export?${refreshQuery}` : undefined}
              exportLabel="Export recipients to Excel"
              savedFiltersHref="/saved-filters"
              clearHref={`${path}?tab=${tab}`}
              // AB#PAM-14, criterion 14 (AC14): the menu's Save Filters As… item is given for this grid too.
              saveAsHref={`${path}?tab=${tab}&saveFilter=1`}
              refreshHref={`${path}?${refreshQuery}`}
            />
          </div>
          {/* AB#PAM-14, U-08.4 G-REC-07 (AC7): row two, the five filters from State/Territory to Alert, five equal columns. */}
          <div style={FILTER_ROW_STYLE}>{RECIPIENT_GRID_FILTERS.slice(4).map(renderFilter)}</div>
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
                {/* AB#PAM-10, criterion 5: the link carries the row's UEI, so two recipients with one name open their own pages. */}
                <th scope="row">{r.named ? <a href={recipientDetailHref(r.name, r.uei)}>{r.name}</a> : r.name}</th>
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
        {paging && <Pager idPrefix="recipient-grid" label="Recipients pages" total={matchCount} {...paging} />}
      </details>
    </main>
  );
}
