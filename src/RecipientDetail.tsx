import type { ReactNode } from 'react';
import type { GrantRow, RecipientContactSummary } from './contactStore';
import { GRANT_STATUS_OPTIONS } from './contactStore';
import { RecipientDetailTabs } from './GrantHistory';
import type { RecipientDetailTab } from './GrantHistory';
import { EMPTY_VALUE, orEmptyDash } from './emptyValue';
import { GridFilterSelect } from './gridControls';
import { NoItemsMessage, Pager } from './Pager';
import type { GridPaging } from './Pager';
import { ValueLink, grantDetailHref } from './RecordLinks';
import { daysFromExpiration } from './recipientGrid';

// AB#PAM-10, criteria 2-3 (FR-REC-03): the summary card values of one recipient, read from its grants' records.
export interface RecipientSummary {
  name: string;
  uei: string;
  recipientState: string;
  businessType: string;
  ein: string;
  ueiRegistrationStatus: string;
  ueiExpirationDate: string;
}

// AB#PAM-10, criterion 4 (FR-REC-04): the two contact grids of the Contacts tab.
export interface RecipientContacts {
  recipientContacts: RecipientContactSummary[];
  grantorContacts: RecipientContactSummary[];
}

// The page frame of Recipient Detail: the heading and the three tabs, then the tab's content.
export function RecipientDetailFrame({
  name,
  uei,
  active,
  children,
}: {
  name: string;
  uei?: string;
  active: RecipientDetailTab;
  children?: ReactNode;
}) {
  return (
    <main className="recipients-page">
      <h1>Recipient Detail: {name}</h1>
      <RecipientDetailTabs name={name} uei={uei} active={active} />
      {children}
    </main>
  );
}

export interface RecipientInformationProps {
  summary: RecipientSummary;
  // Today (yyyy-mm-dd), for Days from Expiration.
  today: string;
  // One page of the related grants, after the Status and Alert filters.
  grants: GrantRow[];
  // Total related grants after the filters, and the paging of the grid.
  total: number;
  paging: GridPaging;
  // The active alert names of each shown grant, by grant id.
  alertsByGrant: Map<number, string[]>;
  statusFilter: string[];
  alertFilter: string[];
  // The Alert choices (the alerts of this recipient's grants).
  alertOptions: string[];
  // The recipient's name (and UEI, when the link gives one), kept in the filter form and the Clear link.
  hiddenFields: Record<string, string>;
  path: string;
}

// AB#PAM-10, criterion 3 (FR-REC-03): the Recipient Information tab. The summary card, the UEI status, and the related grants with
// their Status and Alert filters (the same multi-select filters as the other grids).
export function RecipientInformation({
  summary,
  today,
  grants,
  total,
  paging,
  alertsByGrant,
  statusFilter,
  alertFilter,
  alertOptions,
  hiddenFields,
  path,
}: RecipientInformationProps) {
  const days = daysFromExpiration(summary.ueiExpirationDate, today);
  const alertChoices = [...new Set([...alertOptions, ...alertFilter])].map((v) => ({ value: v, label: v }));
  const statusChoices = GRANT_STATUS_OPTIONS.map((v) => ({ value: v, label: v }));
  return (
    <>
      <section aria-labelledby="recipient-summary-title" className="card">
        <h2 id="recipient-summary-title">Summary</h2>
        <dl>
          <dt>Recipient</dt>
          <dd>{orEmptyDash(summary.name)}</dd>
          <dt>UEI</dt>
          <dd>{orEmptyDash(summary.uei)}</dd>
          <dt>State/Territory</dt>
          <dd>{orEmptyDash(summary.recipientState)}</dd>
          <dt>Business Type</dt>
          <dd>{orEmptyDash(summary.businessType)}</dd>
          <dt>EIN</dt>
          <dd>{orEmptyDash(summary.ein)}</dd>
        </dl>
      </section>
      <section aria-labelledby="uei-status-title" className="card">
        <h2 id="uei-status-title">UEI Status</h2>
        <dl>
          <dt>UEI Registration Status</dt>
          <dd>{orEmptyDash(summary.ueiRegistrationStatus)}</dd>
          <dt>UEI Expiration Date</dt>
          <dd>{orEmptyDash(summary.ueiExpirationDate)}</dd>
          <dt>Days from Expiration</dt>
          <dd>{days === null ? EMPTY_VALUE : days}</dd>
        </dl>
      </section>
      <section aria-labelledby="related-grants-title">
        <h2 id="related-grants-title">Related Grants</h2>
        <form method="get" action={path} aria-label="Related grants filters">
          {Object.entries(hiddenFields).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, marginBottom: 6 }}>
            <GridFilterSelect multiple id="recipient-status" name="status" label="Status" selected={statusFilter} options={statusChoices} />
            <GridFilterSelect multiple id="recipient-alert" name="alert" label="Alert" selected={alertFilter} options={alertChoices} />
          </div>
          <button type="submit">Apply Filters</button>{' '}
          <a id="recipient-grants-clear" href={`${path}?${new URLSearchParams(hiddenFields).toString()}`}>
            Clear Filters
          </a>
        </form>
        <table>
          <caption>{`Grants related to ${summary.name}`}</caption>
          <thead>
            <tr>
              <th scope="col">FAIN</th>
              <th scope="col">Status</th>
              <th scope="col">Grant Program</th>
              <th scope="col">Program Office</th>
              <th scope="col">Alert</th>
            </tr>
          </thead>
          <tbody>
            {grants.map((g) => (
              <tr key={g.id}>
                <th scope="row">
                  <ValueLink href={grantDetailHref(g.id)} value={g.fain} />
                </th>
                <td>{orEmptyDash(g.status ?? '')}</td>
                <td>{orEmptyDash(g.grantProgram)}</td>
                <td>{orEmptyDash(g.programOffice)}</td>
                <td>{orEmptyDash((alertsByGrant.get(g.id) ?? []).join(', '))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {grants.length === 0 && <NoItemsMessage />}
        <Pager idPrefix="recipient-grants" label="Related grants pages" total={total} {...paging} />
      </section>
    </>
  );
}

// One contact grid (recipient or grantor contacts): name, email, roles and the active grant count.
function ContactGrid({ id, caption, rows }: { id: string; caption: string; rows: RecipientContactSummary[] }) {
  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`}>{caption}</h2>
      {rows.length === 0 ? (
        <NoItemsMessage />
      ) : (
        <table>
          <caption>{caption}</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Roles</th>
              <th scope="col">Active Grants</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={`${i}-${r.email}-${r.name}`}>
                <th scope="row">{r.name}</th>
                <td>{orEmptyDash(r.email)}</td>
                <td>{orEmptyDash(r.roles.join(', '))}</td>
                <td>{r.activeGrants}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

// AB#PAM-10, criterion 4 (FR-REC-04): the Contacts tab, with separate recipient and grantor contact grids.
export function RecipientContactsSection({ contacts }: { contacts: RecipientContacts }) {
  return (
    <>
      <ContactGrid id="recipient-contacts" caption="Recipient Contacts" rows={contacts.recipientContacts} />
      <ContactGrid id="grantor-contacts" caption="Grantor Contacts" rows={contacts.grantorContacts} />
    </>
  );
}
