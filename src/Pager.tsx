// AB#ST-013, FR-GRID-03: paging for grids. The helpers and the Pager control live in this module (a .tsx file) so the
// Payment Requests queue, which a plain test harness loads, needs no .ts import at run time.

// AB#ST-013, AC1: the rows-per-page choices. NOT CONFIRMED: the story asks for today's choices, but no source for them
// exists in the repository (no product list, no UI spec). These are the plainest set; the BA must confirm or replace them.
// Both defaults (10 and 20) are in the set, so AC2 holds whatever the final list is.
export const PAGE_SIZE_CHOICES: readonly number[] = [10, 20, 50, 100];

// AB#ST-013, AC2: the default page size is 10 on Payment Requests and 20 on every other grid.
export function defaultPageSize(grid: 'paymentRequests' | 'other'): number {
  return grid === 'paymentRequests' ? 10 : 20;
}

// AB#ST-013, AC3: only a listed choice changes the page size; anything else keeps the fallback.
export function parsePageSize(raw: string | null | undefined, fallback: number): number {
  const n = Number(raw);
  return PAGE_SIZE_CHOICES.includes(n) ? n : fallback;
}

// The requested page number (1 or more); anything else is page 1.
export function parsePage(raw: string | null | undefined): number {
  return /^\d{1,6}$/.test(raw ?? '') ? Math.max(1, Number(raw)) : 1;
}

export interface PageWindow {
  page: number;
  pages: number;
  // Zero-based index of the first row on the page, and the index after the last row shown.
  start: number;
  end: number;
}

// The page shown for a total and a requested page (clamped to the last page). An empty grid has one empty page.
export function pageWindow(total: number, requestedPage: number, size: number): PageWindow {
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, requestedPage), pages);
  const start = (page - 1) * size;
  return { page, pages, start, end: Math.min(total, start + size) };
}

// AB#ST-007, AC3: thousands separators for counts (23,893); also used by the "N items" count of a grid.
export function formatCount(n: number): string {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// AB#ST-013, AC1 / AB#PAM-12, AC3 (00-shared.md Grid): the count reads "1 - 20 of 1,234" (never "of many").
export function pageRangeLabel(total: number, win: PageWindow): string {
  if (total === 0) return '0 of 0';
  return `${formatCount(win.start + 1)} - ${formatCount(win.end)} of ${formatCount(total)}`;
}

// AB#ST-013, AC4 (POP-15): Load More adds rows in steps and stops at 500 rows.
export const LOAD_MORE_STEP = 20;
export const LOAD_MORE_MAX_ROWS = 500;
export const LOAD_MORE_MAX_MESSAGE = 'Maximum number of rows displayed is 500.';

// The number of rows shown after one more Load More step: never more than the total or the 500-row cap.
export function loadMoreLimit(shown: number, total: number): number {
  return Math.min(shown + LOAD_MORE_STEP, total, LOAD_MORE_MAX_ROWS);
}

// AB#ST-017, criterion 2 (NFR-PRF-05): the rows a Load More list shows, never more than the total or the 500-row cap, whatever
// count is supplied (a direct or oversized value is clamped here as well as where the request is read).
export function clampLoadMoreShown(shown: number, total: number): number {
  const n = Number.isFinite(shown) ? Math.floor(shown) : 0;
  return Math.max(0, Math.min(n, total, LOAD_MORE_MAX_ROWS));
}

// AB#ST-013, AC4: the number of rows a Load More list asks for (from its query parameter), kept between 1 and 500.
// Anything that is not a whole number in that range gives the initial count.
export function parseLoadMoreShown(raw: string | null | undefined, initial: number): number {
  return /^\d{1,4}$/.test(raw ?? '') && Number(raw) >= 1 ? Math.min(Number(raw), LOAD_MORE_MAX_ROWS) : initial;
}

// AB#ST-013, FR-GRID-03: everything one grid needs to page itself, built from the request's query string. `keep` holds the
// grid's other query parameters (filters, tab, order) so that paging, the rows-per-page form and the row links keep them.
export interface GridPaging {
  win: PageWindow;
  pageSize: number;
  formAction: string;
  keep: [string, string][];
  hrefFor: (page: number, size: number) => string;
}

export function gridPaging(search: URLSearchParams, path: string, total: number, defaultSize: number): GridPaging {
  const pageSize = parsePageSize(search.get('size'), defaultSize);
  const win = pageWindow(total, parsePage(search.get('page')), pageSize);
  const keepParams = new URLSearchParams(search);
  keepParams.delete('page');
  keepParams.delete('size');
  return {
    win,
    pageSize,
    formAction: path,
    keep: Array.from(keepParams.entries()),
    hrefFor: (page, size) => {
      const p = new URLSearchParams(keepParams);
      p.set('page', String(page));
      p.set('size', String(size));
      return `${path}?${p.toString()}`;
    },
  };
}

// The page and size of a grid's current page, for links that must stay on that page (for example a row's expand link).
export function pageParams(paging: GridPaging | undefined): Record<string, string> {
  return paging ? { page: String(paging.win.page), size: String(paging.pageSize) } : {};
}

function PagerLink({ enabled, name, text, href, greyed = false }: { enabled: boolean; name: string; text: string; href: string; greyed?: boolean }) {
  if (!enabled) {
    // AB#PAM-14, U-09.6 G-CON-40 (AC6): on the Appian footer the disabled first/previous (or next/last) controls are greyed.
    return (
      <span aria-disabled="true" style={greyed ? { color: '#A6A6A6', cursor: 'default' } : undefined}>
        <span className="visually-hidden">{name}</span>
        <span aria-hidden="true">{text}</span>
      </span>
    );
  }
  return (
    <a href={href}>
      <span className="visually-hidden">{name}</span>
      <span aria-hidden="true">{text}</span>
    </a>
  );
}

// AB#ST-013, FR-GRID-03: first, previous, next, last controls (« ‹ › »), the count and the rows-per-page choice.
// The paging controls are plain links and the rows-per-page choice is a GET form. `keep` holds the grid's current query
// parameters (filters, tab, order) so that the rows-per-page form keeps them; a new size starts on page 1.
// AB#PAM-12, AC3 (00-shared.md Grid): no Apply button; the page script (layout.ts) submits the form when the size changes.
export function Pager({
  idPrefix, label, total, win, pageSize, formAction, hrefFor, keep, showCount = true, appianFooter = false,
}: {
  idPrefix: string;
  label: string;
  total: number;
  win: PageWindow;
  pageSize: number;
  formAction: string;
  hrefFor: (page: number, size: number) => string;
  keep: [string, string][];
  // AB#PAM-12, U-03b criterion 2 (AC2): a grid that shows its own "N items" count turns the range label off (showCount={false}).
  showCount?: boolean;
  // AB#PAM-14, U-09.6 G-CON-40 (AC5-AC7): the Appian footer, bottom right: « ‹ "1 – 25" (bold) "of 19,172" › », the first and
  // previous controls greyed on page 1, and no rows-per-page control.
  appianFooter?: boolean;
}) {
  const { page, pages } = win;
  if (appianFooter) {
    const range = total === 0 ? '0' : `${formatCount(win.start + 1)} – ${formatCount(win.end)}`;
    return (
      <nav aria-label={label} className="pager" style={{ textAlign: 'right' }}>
        <p>
          <PagerLink greyed enabled={page > 1} name="First page" text="«" href={hrefFor(1, pageSize)} />{' '}
          <PagerLink greyed enabled={page > 1} name="Previous page" text="‹" href={hrefFor(page - 1, pageSize)} />{' '}
          <span className="pager-count">
            <strong>{range}</strong> of {formatCount(total)}
          </span>{' '}
          <PagerLink greyed enabled={page < pages} name="Next page" text="›" href={hrefFor(page + 1, pageSize)} />{' '}
          <PagerLink greyed enabled={page < pages} name="Last page" text="»" href={hrefFor(pages, pageSize)} />
        </p>
      </nav>
    );
  }
  return (
    <nav aria-label={label} className="pager">
      <p>
        <PagerLink enabled={page > 1} name="First page" text="«" href={hrefFor(1, pageSize)} />{' '}
        <PagerLink enabled={page > 1} name="Previous page" text="‹" href={hrefFor(page - 1, pageSize)} />{' '}
        <PagerLink enabled={page < pages} name="Next page" text="›" href={hrefFor(page + 1, pageSize)} />{' '}
        <PagerLink enabled={page < pages} name="Last page" text="»" href={hrefFor(pages, pageSize)} />{' '}
        {showCount && <span className="pager-count">{pageRangeLabel(total, win)}</span>}
      </p>
      <form method="get" action={formAction} className="pager-size">
        {keep.map(([k, v], i) => (
          <input key={`${i}-${k}`} type="hidden" name={k} value={v} />
        ))}
        <label htmlFor={`${idPrefix}-size`}>Rows per page</label>{' '}
        <select id={`${idPrefix}-size`} name="size" defaultValue={String(pageSize)}>
          {PAGE_SIZE_CHOICES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </form>
    </nav>
  );
}

// AB#ST-013, AC4 (POP-15): the Load More control of a list. `shown` rows are displayed out of `total`; the link asks for
// the next step (hrefFor gets the new count). At 500 rows no more rows are added and the message is shown.
export function LoadMore({
  idPrefix, shown, total, hrefFor,
}: {
  idPrefix: string;
  shown: number;
  total: number;
  hrefFor: (shown: number) => string;
}) {
  if (shown >= LOAD_MORE_MAX_ROWS) {
    return <p role="status" id={`${idPrefix}-max`}>{LOAD_MORE_MAX_MESSAGE}</p>;
  }
  if (shown >= total) return null;
  return (
    <p>
      <a id={`${idPrefix}-more`} href={hrefFor(loadMoreLimit(shown, total))}>Load More</a>
    </p>
  );
}

// MSG-07 / ST-009, criterion 1: the info message shown in a grid that has no rows.
export const NO_ITEMS_MESSAGE = 'No items available';

export function NoItemsMessage() {
  return <p role="status" className="grid-empty">{NO_ITEMS_MESSAGE}</p>;
}
