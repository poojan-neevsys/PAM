import type { GrantActivityEntry } from './contactStore';
import { EVENT_TYPE_SENT_EMAIL } from './contactStore';
import { formatStoredDate, storedDateKey } from './dataFreshness';
import { EMPTY_VALUE } from './emptyValue';
import { ActivityEventCard, activityDetail } from './GrantDetailRightRail';
import { NoItemsMessage, pageRangeLabel, pageWindow, parsePage } from './Pager';
import type { PageWindow } from './Pager';
import { recipientDetailHref } from './RecordLinks';

// AB#ST-022, criteria 2-3 (FR-GDP-11, FR-HIS-01): the History tab of Grant Detail. It shows the event log of the grant with
// the filters Start Date, End Date and Event Type, and Clear Filters.
// AB#ST-027, criteria 1-2 (FR-REC-05): the same History tab for a recipient (Recipient Detail, ?tab=history), with the same filters.

// The filters of the History tab (yyyy-mm-dd dates, or empty when not set; the event type text, or empty for all).
export interface GrantHistoryFilter {
  startDate: string;
  endDate: string;
  eventType: string;
}

// A field error of the History filters: the field it belongs to and its message.
export interface GrantHistoryError {
  field: 'startDate' | 'endDate';
  message: string;
}

// AB#ST-022, criterion 3 (VAL-23): the message when the End Date is earlier than the Start Date.
export const HISTORY_DATE_ORDER_MESSAGE = 'End date must be on or after start date';

// The History tab as shown: the page the filter form goes to with the hidden fields that keep the tab (and the record), the
// filters, the Event Type choices of the log, the events after the filters, and the field error (when the dates are refused).
export interface HistoryTabView {
  action: string;
  hidden: Record<string, string>;
  caption: string;
  filter: GrantHistoryFilter;
  eventTypes: string[];
  entries: GrantActivityEntry[];
  error?: GrantHistoryError;
}

// AB#R-56, criterion 2 / criterion 3: events per page of the History card of a grant.
export const GRANT_HISTORY_PAGE_SIZE = 5;

// The History tab of a grant: the page of events shown (already ordered and filtered), the order (New To Old by default) and the
// count of events after the filters, with the page's window.
export interface GrantHistoryView extends HistoryTabView {
  grantId: number;
  newestFirst: boolean;
  total: number;
  win: PageWindow;
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// A real calendar date in yyyy-mm-dd.
function isCalendarDate(s: string): boolean {
  if (!DATE_PATTERN.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

// The History filters of a request (?start=, ?end=, ?eventType=).
export function grantHistoryFilterFrom(p: URLSearchParams): GrantHistoryFilter {
  const value = (k: string) => (p.get(k) ?? '').trim().slice(0, 100);
  return { startDate: value('start'), endDate: value('end'), eventType: value('eventType') };
}

// AB#ST-022, criterion 3 (VAL-23): the field error of the filters, or undefined when they are valid. Checked on the server.
export function validateGrantHistoryFilter(f: GrantHistoryFilter): GrantHistoryError | undefined {
  if (f.startDate !== '' && !isCalendarDate(f.startDate)) return { field: 'startDate', message: 'Enter a valid start date.' };
  if (f.endDate !== '' && !isCalendarDate(f.endDate)) return { field: 'endDate', message: 'Enter a valid end date.' };
  // AB#ST-022, criterion 3 (VAL-23): End >= Start.
  if (f.startDate !== '' && f.endDate !== '' && f.endDate < f.startDate) {
    return { field: 'endDate', message: HISTORY_DATE_ORDER_MESSAGE };
  }
  return undefined;
}

// The events inside the filters (the dates are inclusive, by the day shown in the Date column).
export function filterGrantHistory(entries: GrantActivityEntry[], f: GrantHistoryFilter): GrantActivityEntry[] {
  return entries.filter((e) => {
    // Compared as yyyy-mm-dd: the displayed M/D/YYYY date does not sort as text (AB#ST-027 changed the display format).
    const day = storedDateKey(e.createdAt);
    return (f.startDate === '' || day >= f.startDate) &&
      (f.endDate === '' || day <= f.endDate) &&
      (f.eventType === '' || e.eventType === f.eventType);
  });
}

// The Event Type choices of a log: distinct, non-empty, alphabetical.
export function grantHistoryEventTypes(entries: GrantActivityEntry[]): string[] {
  return [...new Set(entries.map((e) => e.eventType.trim()).filter((t) => t !== ''))].sort((a, b) => a.localeCompare(b));
}

// AB#ST-022, criteria 1-3 / AB#ST-027, criteria 1-2: a History tab from its whole event log (newest first, excluded types already
// left out). With an invalid date range the message is shown and the log keeps only the Event Type filter.
function historyTabView(
  action: string,
  hidden: Record<string, string>,
  caption: string,
  p: URLSearchParams,
  all: GrantActivityEntry[]
): HistoryTabView {
  const filter = grantHistoryFilterFrom(p);
  const error = validateGrantHistoryFilter(filter);
  const applied: GrantHistoryFilter = error === undefined ? filter : { ...filter, startDate: '', endDate: '' };
  return {
    action,
    hidden,
    caption,
    filter,
    eventTypes: grantHistoryEventTypes(all),
    entries: filterGrantHistory(all, applied),
    error,
  };
}

// AB#ST-022, criteria 1-3: the History tab of a grant from its whole event log.
// AB#R-56, criteria 2-3: the History tab of a grant. The order is New To Old unless feedOrder=oldest; the page is page= (5 events a
// page). The order and the filters are kept by the pager and the forms.
export function grantHistoryView(grantId: number, p: URLSearchParams, all: GrantActivityEntry[]): GrantHistoryView {
  const base = historyTabView(`/grants/${grantId}`, { tab: 'history' }, 'Event log of this grant', p, all);
  const newestFirst = p.get('feedOrder') !== 'oldest';
  const ordered = newestFirst ? base.entries : [...base.entries].reverse();
  const win = pageWindow(ordered.length, parsePage(p.get('page')), GRANT_HISTORY_PAGE_SIZE);
  return {
    ...base,
    grantId,
    entries: ordered.slice(win.start, win.end),
    newestFirst,
    total: ordered.length,
    win,
  };
}

// AB#R-56, criteria 1-4: the query of this History tab: the tab and the filters (and the order, when Old To New), plus the extra
// fields given (the page). The page is left out unless given, so a form that changes the filters starts at page 1.
function historyParams(view: GrantHistoryView, extra: Record<string, string> = {}): URLSearchParams {
  const p = new URLSearchParams(view.hidden);
  if (view.filter.startDate !== '') p.set('start', view.filter.startDate);
  if (view.filter.endDate !== '') p.set('end', view.filter.endDate);
  if (view.filter.eventType !== '') p.set('eventType', view.filter.eventType);
  if (!view.newestFirst) p.set('feedOrder', 'oldest');
  for (const [k, v] of Object.entries(extra)) p.set(k, v);
  return p;
}

// AB#R-56, criteria 1-4 (Appian History): the full-width History card of a grant. Two outlined buttons: New To Old (switches to Old
// To New) and Filters (a small panel with Start Date, End Date, Event Type and Clear Filters). Events are grey cards (the shared event
// card), five a page, with "1 - 5 of 14" and the previous and next arrows.
export function GrantHistoryCard({ view }: { view: GrantHistoryView }) {
  const { filter, error } = view;
  const typeChoices = filter.eventType !== '' && !view.eventTypes.includes(filter.eventType)
    ? [...view.eventTypes, filter.eventType]
    : view.eventTypes;
  const errorId = 'history-error';
  const fieldError = (field: GrantHistoryError['field']) => (error?.field === field ? errorId : undefined);
  const orderParams = historyParams(view);
  orderParams.delete('feedOrder');
  const clearParams = new URLSearchParams(view.hidden);
  if (!view.newestFirst) clearParams.set('feedOrder', 'oldest');
  const filtersOpen = error !== undefined || filter.startDate !== '' || filter.endDate !== '' || filter.eventType !== '';
  return (
    // AB#R-56, criterion 1: the card is full width under the tabs (no right-hand cards on this tab).
    <section aria-labelledby="history-title" id="grant-history" className="card" style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <h2 id="history-title" style={{ margin: 0 }}>History</h2>
        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          {/* AB#R-56, criterion 3: New To Old switches to Old To New (the order is kept by the pager and the filters). */}
          <form method="get" action={view.action}>
            {[...orderParams.entries()].map(([name, value]) => (
              <input key={name} type="hidden" name={name} value={value} />
            ))}
            <input type="hidden" name="feedOrder" value={view.newestFirst ? 'oldest' : 'newest'} />
            <button type="submit" className="btn-outline">{view.newestFirst ? 'New To Old' : 'Old To New'}</button>
          </form>
          <details className="history-filters" open={filtersOpen}>
            <summary className="btn-outline" style={{ display: 'inline-block', cursor: 'pointer', listStyle: 'none' }}>Filters</summary>
            <form method="get" action={view.action} aria-label="History filters" style={{ marginTop: '0.5rem', minWidth: '16rem' }}>
              {/* The tab and the order only: the fields below send the filters. */}
              {[...clearParams.entries()].map(([name, value]) => (
                <input key={name} type="hidden" name={name} value={value} />
              ))}
              <p>
                <label htmlFor="history-start">Start Date</label>{' '}
                <input
                  id="history-start"
                  name="start"
                  type="date"
                  defaultValue={filter.startDate}
                  autoFocus={error?.field === 'startDate'}
                  aria-invalid={error?.field === 'startDate' ? 'true' : undefined}
                  aria-describedby={fieldError('startDate')}
                />
              </p>
              <p>
                <label htmlFor="history-end">End Date</label>{' '}
                <input
                  id="history-end"
                  name="end"
                  type="date"
                  defaultValue={filter.endDate}
                  autoFocus={error?.field === 'endDate'}
                  aria-invalid={error?.field === 'endDate' ? 'true' : undefined}
                  aria-describedby={fieldError('endDate')}
                />
              </p>
              <p>
                <label htmlFor="history-event-type">Event Type</label>{' '}
                <select id="history-event-type" name="eventType" defaultValue={filter.eventType}>
                  <option value="">All event types</option>
                  {typeChoices.map((t) => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </p>
              <p>
                <button type="submit" className="btn-outline">Apply filters</button>{' '}
                <a id="history-clear" href={`${view.action}?${clearParams.toString()}`}>Clear Filters</a>
              </p>
              {error !== undefined && <p id={errorId} role="alert">{error.message}</p>}
            </form>
          </details>
        </div>
      </div>
      {view.total === 0 ? (
        <NoItemsMessage />
      ) : (
        <>
          <ul style={{ listStyle: 'none', padding: 0, margin: '0.75rem 0 0' }}>
            {view.entries.map((e, i) => (
              <li key={`${e.createdAt}-${i}`}>
                <ActivityEventCard entry={e} />
              </li>
            ))}
          </ul>
          <nav aria-label="History pages" style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '0.5rem' }}>
            {view.win.page > 1 ? (
              <a href={`${view.action}?${historyParams(view, { page: String(view.win.page - 1) }).toString()}`} aria-label="Previous page">&#8249;</a>
            ) : (
              <span aria-hidden="true" style={{ color: '#A6A6A6' }}>&#8249;</span>
            )}
            <span>{pageRangeLabel(view.total, view.win)}</span>
            {view.win.page < view.win.pages ? (
              <a href={`${view.action}?${historyParams(view, { page: String(view.win.page + 1) }).toString()}`} aria-label="Next page">&#8250;</a>
            ) : (
              <span aria-hidden="true" style={{ color: '#A6A6A6' }}>&#8250;</span>
            )}
          </nav>
        </>
      )}
    </section>
  );
}

// AB#ST-027, criteria 1-2 (FR-REC-05): the History tab of a recipient from its event log (Recipient Detail, ?tab=history).
// AB#PAM-10, criterion 2 (FR-REC-03): the UEI, when the page has one, travels with the filter form so the tab keeps the recipient.
export function recipientHistoryView(recipient: string, p: URLSearchParams, all: GrantActivityEntry[], uei?: string): HistoryTabView {
  const hidden: Record<string, string> = uei === undefined ? { name: recipient, tab: 'history' } : { name: recipient, uei, tab: 'history' };
  return historyTabView('/recipient-detail', hidden, 'Event log of this recipient', p, all);
}

// AB#ST-022, criteria 1-3: the History tab. The filter form is a GET form on the record's page (tab=history); Clear Filters
// returns to the tab without filters. The error is a role="alert" and the field it belongs to is marked invalid.
export function GrantHistorySection({ view }: { view: HistoryTabView }) {
  const { filter, error } = view;
  const base = view.action;
  // The selected Event Type stays in the list even when the log no longer offers it.
  const typeChoices = filter.eventType !== '' && !view.eventTypes.includes(filter.eventType)
    ? [...view.eventTypes, filter.eventType]
    : view.eventTypes;
  const errorId = 'history-error';
  const fieldError = (field: GrantHistoryError['field']) => (error?.field === field ? errorId : undefined);
  return (
    <section aria-labelledby="history-title" id="grant-history">
      <h2 id="history-title">History</h2>
      <form method="get" action={base} aria-label="History filters">
        {Object.entries(view.hidden).map(([name, value]) => (
          <input key={name} type="hidden" name={name} value={value} />
        ))}
        <p>
          <label htmlFor="history-start">Start Date</label>{' '}
          <input
            id="history-start"
            name="start"
            type="date"
            defaultValue={filter.startDate}
            autoFocus={error?.field === 'startDate'}
            aria-invalid={error?.field === 'startDate' ? 'true' : undefined}
            aria-describedby={fieldError('startDate')}
          />
        </p>
        <p>
          <label htmlFor="history-end">End Date</label>{' '}
          <input
            id="history-end"
            name="end"
            type="date"
            defaultValue={filter.endDate}
            autoFocus={error?.field === 'endDate'}
            aria-invalid={error?.field === 'endDate' ? 'true' : undefined}
            aria-describedby={fieldError('endDate')}
          />
        </p>
        <p>
          <label htmlFor="history-event-type">Event Type</label>{' '}
          <select id="history-event-type" name="eventType" defaultValue={filter.eventType}>
            <option value="">All event types</option>
            {typeChoices.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </p>
        <p>
          <button type="submit">Apply history filters</button>{' '}
          <a id="history-clear" href={`${base}?${new URLSearchParams(view.hidden).toString()}`}>Clear Filters</a>
        </p>
        {error !== undefined && <p id={errorId} role="alert">{error.message}</p>}
      </form>
      {view.entries.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>{view.caption}</caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Event</th>
              <th scope="col">User</th>
              <th scope="col">Details</th>
            </tr>
          </thead>
          <tbody>
            {view.entries.map((e, i) => (
              <tr key={`${e.createdAt}-${i}`}>
                <td>{formatStoredDate(e.createdAt) || EMPTY_VALUE}</td>
                <td>{e.eventType}</td>
                <td>{e.user.trim() === '' ? 'System' : e.user}</td>
                <td>
                  {activityDetail(e) || EMPTY_VALUE}
                  {/* AB#ST-022, criterion 1 (FR-HIS-01): an email event has "View Email". */}
                  {e.eventTypeId === EVENT_TYPE_SENT_EMAIL && e.emailId > 0 && (
                    <>
                      {' '}
                      <a href={`/sent-emails/${e.emailId}`}>View Email</a>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// AB#PAM-10, criterion 2 (FR-REC-03): the Recipient Detail tabs, Recipient Information, Contacts and History (the current tab is
// marked as the current page). The links keep the recipient name and its UEI when the page has one.
// AB#R-81, criterion 1: the Notes tab sits between Contacts and History.
export type RecipientDetailTab = 'info' | 'contacts' | 'notes' | 'history';
export function RecipientDetailTabs({ name, uei, active }: { name: string; uei?: string; active: RecipientDetailTab }) {
  const base = recipientDetailHref(name, uei);
  const tabs: { tab: RecipientDetailTab; label: string; href: string }[] = [
    { tab: 'info', label: 'Recipient Information', href: base },
    { tab: 'contacts', label: 'Contacts', href: `${base}&tab=contacts` },
    { tab: 'notes', label: 'Notes', href: `${base}&tab=notes` },
    { tab: 'history', label: 'History', href: `${base}&tab=history` },
  ];
  return (
    // AB#PAM-14, U-01 G-RDP-12 (AC5, AC6): record tabs in normal case, styled by .record-tabs.
    <nav className="record-tabs" aria-label="Recipient Detail views">
      {tabs.map((t) => (
        <a key={t.tab} href={t.href} className={active === t.tab ? 'active' : undefined} aria-current={active === t.tab ? 'page' : undefined}>
          {t.label}
        </a>
      ))}
    </nav>
  );
}

// AB#ST-027, criteria 1-2 (FR-REC-05): the History tab page of a recipient.
export function RecipientHistoryPage({ name, uei, view }: { name: string; uei?: string; view: HistoryTabView }) {
  return (
    <main className="recipients-page">
      <h1>Recipient Detail: {name}</h1>
      <RecipientDetailTabs name={name} uei={uei} active="history" />
      <GrantHistorySection view={view} />
    </main>
  );
}
