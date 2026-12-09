import type { AssignedGrantRow, PaymentRequestRow } from './contactStore';

export type HomeSortKey =
  | 'fain' | 'alerts' | 'recipient' | 'grantProgram' | 'programOffice' | 'gmo' | 'budgetPeriodEnd' | 'projectPeriodEnd';

export interface HomeFilters {
  q: string;
  portfolio: string;
  region: string;
  grantProgram: string;
  programOffice: string;
  gmo: string;
  budgetEnd: string;
  projectEnd: string;
  noteTag: string;
  alert: string;
}

export interface HomeProps {
  assignedCount: number;
  // Every payment request assigned to the user; the panel shows the 3 most recent.
  paymentRequests: PaymentRequestRow[];
  // Number of grants a PAM note was just added to (after a note submission).
  noted?: number;
  noteError?: string;
  // Every grant assigned to the user (options and metrics); `grants` is the filtered, sorted subset.
  allGrants: AssignedGrantRow[];
  grants: AssignedGrantRow[];
  filters: HomeFilters;
  sort: HomeSortKey;
  dir: 'asc' | 'desc';
}

export const QUICK_LINKS = [
  { label: 'GrantSolutions', href: 'https://www.grantsolutions.gov' },
  { label: 'PMS', href: 'https://pms.psc.gov' },
  { label: 'Grants.gov', href: 'https://www.grants.gov' },
  { label: 'SAM.gov', href: 'https://sam.gov' },
  { label: 'USASpending.gov', href: 'https://www.usaspending.gov' },
];

// Alert metric cards (criterion 5); counts are grants with an active alert of the listed type.
export const METRIC_CARDS: { title: string; icon: string; items: string[] }[] = [
  { title: 'Drawdowns', icon: '$', items: ['No Drawdown 90 Days', 'No Drawdown 120 Days', 'No Drawdown 180+ Days'] },
  { title: 'Amendments (PAA)', icon: '✎', items: ['PAA Active 45+ Days', 'NCC 30 Days Until Close', 'NCC 90 Days Until Close'] },
  { title: 'Submissions', icon: '✉', items: ['Submissions Overdue'] },
];

const COLUMNS: { key: HomeSortKey; label: string }[] = [
  { key: 'fain', label: 'FAIN' },
  { key: 'alerts', label: 'Alerts' },
  { key: 'recipient', label: 'Recipient' },
  { key: 'grantProgram', label: 'Grant Program' },
  { key: 'programOffice', label: 'Program Office' },
  { key: 'gmo', label: 'GMM/MGM' },
  { key: 'budgetPeriodEnd', label: 'Budget Period End Date' },
  { key: 'projectPeriodEnd', label: 'Project Period End Date' },
];

export function PaymentRequestRows({ rows }: { rows: PaymentRequestRow[] }) {
  return (
    <>
      {rows.length === 0 ? (
        <tr><td colSpan={6}>No items available</td></tr>
      ) : (
        rows.map((r) => (
          <tr key={r.id}>
            <td><a href={`/payment-requests?id=${r.id}`}>{r.requestNumber}</a></td>
            <td>{r.alert !== '' && <span className="badge">{r.alert}</span>}</td>
            <td>{r.fain}</td>
            <td>{r.recipient}</td>
            <td>{r.receivedDate}</td>
            <td>{r.dueDate}</td>
          </tr>
        ))
      )}
    </>
  );
}

// Full list reached from "See All".
export function PaymentRequestsPage({ rows }: { rows: PaymentRequestRow[] }) {
  return (
    <main>
      <h1>My Assigned Payment Requests ({rows.length})</h1>
      <table>
        <thead>
          <tr>
            <th scope="col">Request ID</th>
            <th scope="col">Alerts</th>
            <th scope="col">FAIN</th>
            <th scope="col">Recipient</th>
            <th scope="col">Received Date</th>
            <th scope="col">Due Date</th>
          </tr>
        </thead>
        <tbody><PaymentRequestRows rows={rows} /></tbody>
      </table>
      <a href="/home">Back to Home</a>
    </main>
  );
}

function uniq(vals: string[]): string[] {
  return [...new Set(vals.filter((v) => v !== ''))].sort((a, b) => a.localeCompare(b));
}

function Select({ name, label, value, options }: { name: string; label: string; value: string; options: string[] }) {
  return (
    <p>
      <label htmlFor={`h-${name}`}>{label}</label>
      <select id={`h-${name}`} name={name} defaultValue={value}>
        <option value="">All</option>
        {options.map((o) => (
          <option key={o} value={o}>{o}</option>
        ))}
      </select>
    </p>
  );
}

export function HomePage({ assignedCount, paymentRequests, noted, noteError, allGrants, grants, filters, sort, dir }: HomeProps) {
  const sortAttr = (key: HomeSortKey) => (sort === key ? (dir === 'asc' ? 'ascending' : 'descending') : undefined);
  const sortHref = (key: HomeSortKey) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(filters)) if (v) p.set(k, v);
    p.set('order', `${key}:${sort === key && dir === 'asc' ? 'desc' : 'asc'}`);
    return `/home?${p.toString()}`;
  };
  const alertTypes = uniq(allGrants.flatMap((g) => g.alerts));
  // Metrics use the same filtered subset as the grants table so counts match the list.
  const count = (type: string) => grants.filter((g) => g.alerts.includes(type)).length;
  return (
    <main className="home">
      <h1>Home</h1>
      <p>The metrics below are based on the {assignedCount} Grants that have been assigned to you.</p>
      <div className="home-cols">
        <div className="home-left">
          <section aria-labelledby="pr-h">
            <h2 id="pr-h">My Assigned Payment Requests ({paymentRequests.length})</h2>
            <table>
              <thead>
                <tr>
                  <th scope="col">Request ID</th>
                  <th scope="col">Alerts</th>
                  <th scope="col">FAIN</th>
                  <th scope="col">Recipient</th>
                  <th scope="col">Received Date</th>
                  <th scope="col">Due Date</th>
                </tr>
              </thead>
              <tbody>
                <PaymentRequestRows rows={paymentRequests.slice(0, 3)} />
              </tbody>
            </table>
            <a href="/payment-requests">See All</a>
          </section>

          <section aria-labelledby="ag-h">
            <h2 id="ag-h">My Assigned Grants ({grants.length})</h2>
            <form method="get" action="/home" aria-label="Filters">
              <p>
                <label htmlFor="h-q">Keyword</label>
                <input id="h-q" name="q" type="search" defaultValue={filters.q} maxLength={100} />
              </p>
              <p><button type="submit">Search</button></p>
              <Select name="portfolio" label="Portfolio" value={filters.portfolio} options={uniq(allGrants.map((g) => g.portfolio))} />
              <Select name="region" label="Region" value={filters.region} options={uniq(allGrants.map((g) => g.region))} />
              <Select name="grantProgram" label="Grant Program" value={filters.grantProgram} options={uniq(allGrants.map((g) => g.grantProgram))} />
              <Select name="programOffice" label="Program Office" value={filters.programOffice} options={uniq(allGrants.map((g) => g.programOffice))} />
              <Select name="gmo" label="GMM/MGM" value={filters.gmo} options={uniq(allGrants.map((g) => g.gmo))} />
              <Select name="budgetEnd" label="Budget Period End Date" value={filters.budgetEnd} options={uniq(allGrants.map((g) => g.budgetPeriodEnd))} />
              <Select name="projectEnd" label="Project Period End Date" value={filters.projectEnd} options={uniq(allGrants.map((g) => g.projectPeriodEnd))} />
              <Select name="noteTag" label="Note Tag" value={filters.noteTag} options={uniq(allGrants.flatMap((g) => g.noteTags))} />
              <Select name="alert" label="Alert" value={filters.alert} options={alertTypes} />
              <button type="submit" formAction="/home/export" className="btn-secondary" aria-label="Export" title="Export"><span aria-hidden="true">⤓</span></button>
              <button type="submit" className="btn-secondary" aria-label="Filter" title="Filter"><span aria-hidden="true">⏷</span></button>
              <a className="btn btn-secondary" href="/home" aria-label="Refresh" title="Refresh"><span aria-hidden="true">⟳</span></a>
            </form>
            <div className="table-scroll">
              <table id="home-grants">
                <thead>
                  <tr>
                    <th scope="col"><span className="visually-hidden">Select</span></th>
                    {COLUMNS.map((c) => (
                      <th key={c.key} scope="col" aria-sort={sortAttr(c.key)}>
                        <a href={sortHref(c.key)}>{c.label}</a>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {grants.length === 0 ? (
                    <tr><td colSpan={9}>No items available</td></tr>
                  ) : (
                    grants.map((g) => (
                      <tr key={g.id}>
                        <td><input type="checkbox" name="sel" value={g.id} form="home-note-form" aria-label={`Select ${g.fain}`} /></td>
                        <td>{g.fain}</td>
                        <td>{g.alerts.map((a) => <span key={a} className="badge">{a}</span>)}</td>
                        <td>{g.recipient}</td>
                        <td>{g.grantProgram}</td>
                        <td>{g.programOffice}</td>
                        <td>{g.gmo}</td>
                        <td>{g.budgetPeriodEnd}</td>
                        <td>{g.projectPeriodEnd}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <p role="status" id="home-selected">0 selected</p>
            {noted !== undefined && <p role="status">PAM note added to {noted} grant(s).</p>}
            {noteError && <p role="alert">{noteError}</p>}
            <form id="home-note-form" method="post" action="/home/note">
              <p>
                <label htmlFor="h-note">PAM note</label>
                <textarea id="h-note" name="note" maxLength={2000} rows={3} />
              </p>
              <p>
                <label htmlFor="h-tag">Note tag (optional)</label>
                <input id="h-tag" name="tag" maxLength={50} />
              </p>
              <button type="submit" id="home-note" disabled>Add PAM Note to Selected Grants</button>
            </form>
          </section>
        </div>

        <aside className="home-right" aria-label="Links and metrics">
          <section className="card" aria-labelledby="ql-h">
            <h2 id="ql-h">Quick Links</h2>
            <ul>
              {QUICK_LINKS.map((l) => (
                <li key={l.href}><a href={l.href} target="_blank" rel="noopener noreferrer">{l.label}</a></li>
              ))}
            </ul>
          </section>
          {METRIC_CARDS.map((c) => {
            const total = grants.filter((g) => g.alerts.some((a) => c.items.includes(a))).length;
            return (
              <section className="card" key={c.title} aria-label={c.title}>
                <h2><span aria-hidden="true">{c.icon} </span>{c.title}</h2>
                <p><strong>{total}</strong> Grants with Alerts</p>
                <ul>
                  {c.items.map((i) => (
                    <li key={i}>{i}: <strong>{count(i)}</strong></li>
                  ))}
                </ul>
              </section>
            );
          })}
        </aside>
      </div>
    </main>
  );
}

export const HOME_SCRIPT = `(function(){
var t=document.getElementById('home-grants'),s=document.getElementById('home-selected'),b=document.getElementById('home-note');
if(!t||!s||!b)return;
t.addEventListener('change',function(){var n=t.querySelectorAll('tbody input[type=checkbox]:checked').length;s.textContent=n+' selected';b.disabled=n===0;});
})();`;
