// The components that draw the alerts, cards, tiles and rail are passed in through GrantViewRenderers (see
// routes/grantHelpers.ts), so the Contacts By Grant modules load with the grid and filter code only: their imports of
// those components are type-only and erased at run time.
import type { ComponentProps, ReactNode } from 'react';
import type { Assignment, FfrReportView, GrantContactRow, GrantFilters, GrantNoteRecord, GrantRow, GrantStoredFinancials } from '../contactStore';
import type { GridPaging } from '../Pager';
import type { PaymentRequestAlertCardItem } from '../PaymentRequestDetail';
import type { GrantMetricTileData } from '../grantMetricTiles';
import type { GrantRailData, GrantSummaryData } from '../GrantDetailRightRail';
import type { PostAwardAmendmentRow } from '../postAwardAmendments';
import type { NccRow } from '../ncc';
import type { GrantHistoryView } from '../GrantHistory';
import type { ObligationPeriodChart } from '../ObligationPeriodChart';
import type { ObligationKey } from '../grantObligationPeriod';
import type { FinancialSummaryProps } from '../FinancialSummaryView';
import type { FinancialFilter, PmsFinancialLine } from '../financialSummary';
import { SavedFilter } from './filters';

// AB#ST-010, AC1 / AB#ST-004: render functions for the pieces of the grant views drawn by other modules.
export interface GrantViewRenderers {
  // The Alerts cell of a grant (alert badges).
  alerts?: (alerts: string[]) => ReactNode;
  // The payment request alert cards at the top of Grant Detail.
  paymentAlerts?: (items: PaymentRequestAlertCardItem[]) => ReactNode;
  // The metric tiles of the Grants page.
  metricTiles?: (tiles: GrantMetricTileData) => ReactNode;
  // The Grant Detail right rail.
  rail?: (rail: GrantRailData, assignments: Assignment[]) => ReactNode;
  // AB#PAM-14, U-15.2 G-GDP-07 (AC1): the Grant Summary card, the first card of the Grant Detail main column.
  summary?: (summary: GrantSummaryData) => ReactNode;
  // AB#ST-022, criteria 1-3 (FR-GDP-11): the History tab of Grant Detail.
  history?: (view: GrantHistoryView) => ReactNode;
  // AB#ST-017, criteria 1-7 (FR-GDP-06): the Financial Summary of Grant Information.
  financialSummary?: (props: FinancialSummaryProps) => ReactNode;
  // AB#ST-009, criteria 1-4 (FR-GRT-02): the obligation period chart of the Grants page.
  obligationChart?: (props: ComponentProps<typeof ObligationPeriodChart>) => ReactNode;
}

// AB#ST-013, criterion 1 (FR-GDP-02): the Grant Detail tabs. Grant Information holds the grant's SF-425 reports (AB#ST-018).
// AB#ST-022, criterion 1 (FR-GDP-11): History is the event log of the grant.
// AB#FIX-05, criterion 1 (FR-GDP-02): Contacts lists the grant's grantor and recipient contacts, between the two tabs above.
export type GrantDetailTab = 'info' | 'contacts' | 'history';

export const GRANT_DETAIL_TABS: { key: GrantDetailTab; label: string }[] = [
  { key: 'info', label: 'Grant Information' },
  { key: 'contacts', label: 'Contacts' },
  { key: 'history', label: 'History' },
];

// AB#ST-013, criterion 1: the Grant Detail tab shown (Grant Information when none is given).
export function parseGrantDetailTab(value: string | null): GrantDetailTab {
  if (value === 'history') return 'history';
  // AB#FIX-05, criterion 1: ?tab=contacts opens the Contacts tab.
  if (value === 'contacts') return 'contacts';
  return 'info';
}

// AB#PAM-14, U-15.5 G-GDP-33 (AC8): one other contact linked to the grant (Grant Associations grid): Name, Phone, Email, Role, Source.
export interface GrantAssociationContact {
  role: string;
  name: string;
  phone: string;
  email: string;
  source: string;
}

// AB#PAM-10, criterion 4 (FR-GDP-10): the data of the Contacts tab of Grant Detail: the primary assignment cards, the upcoming and
// expired assignments (Status and Source), and the grant associations (the other contacts linked to the grant).
// AB#R-57, criterion 3: the search keyword of each list of the Contacts tab (Upcoming and Expired, Grant Associations).
export interface GrantContactsView {
  primary: Assignment[];
  upcomingExpired: GrantContactRow[];
  associations: GrantAssociationContact[];
  search: { upcoming: string; associations: string };
}

export interface ContactsByGrantProps {
  grants?: GrantRow[];
  filters?: GrantFilters;
  selected?: GrantRow;
  assignments?: Assignment[];
  // AB#ST-007, criterion 2: the selected grant record's last change time (ISO); empty when not recorded.
  selectedUpdatedAt?: string;
  // AB#ST-011: the keyword the grants are searched by (already applied to `grants`).
  keyword?: string;
  // AB#ST-012, FR-GRID-02: the choices of each filter (by filter name), from all the grants.
  options?: Record<string, string[]>;
  // AB#PAM-11, criterion 6 (AC6): the "Name (email)" labels of the people filters, by filter name and value.
  labels?: Record<string, Record<string, string>>;
  // AB#ST-013, FR-GRID-03: the page of `grants` shown, with its paging controls. Without it every row is shown.
  paging?: GridPaging;
  // AB#ST-015, FR-GRID-05: the optional columns shown (keys of GRANT_GRID_OPTIONAL_COLUMNS); the default columns when not given.
  columns?: string[];
  // AB#ST-015, criterion 1: the Portfolio of each grant, by grant id.
  portfolios?: Record<number, string>;
  // AB#ST-015, FR-GRID-05: the open column checklist (its checked keys) and whether a refused save is shown.
  columnPicker?: { checked: string[]; error: boolean };
  // AB#ST-020, FR-FLT-02: the saved filters shown as the "Filters" row above the search box.
  savedFilters?: SavedFilter[];
  // AB#ST-030, criterion 1: the assignments of each grant (by grant id), so each staff name in a role cell shows its email and phone.
  assignmentsByGrant?: Map<number, Assignment[]>;
  // AB#ST-023, FR-FLT-05: true when the grid is Grant Detail (/grants/:id); its filters and chips then stay on that grant.
  detail?: boolean;
  // AB#ST-023, criterion 2: result of the last "Save filter" (saved, or refused for an invalid name).
  // AB#ST-019, AC4: 'duplicate' when the user already has a filter with that name on this grid.
  filterNotice?: 'saved' | 'saveError' | 'duplicate';
  // AB#ST-019, FR-FLT-01: the "Save Filters As…" dialog is open (?saveFilter=1).
  saveOpen?: boolean;
  // AB#PAM-14, U-09.1 G-CON-07 (AC6): the validation message of a refused POST /contacts, shown on Contacts By Grant.
  contactError?: string;
  // AB#ST-004, criterion 1 (BR-ALR-02): the active alerts of each grant, by grant id (grid badges).
  alertsByGrant?: Map<number, string[]>;
  // AB#ST-015, criterion 1 (FR-GDP-04): the payment request alert cards of the selected grant (Grant Detail only).
  paymentRequestAlerts?: PaymentRequestAlertCardItem[];
  // AB#ST-008, criteria 1-2 (FR-GRT-01): the metric tiles of the Grants page; not shown when not given.
  metricTiles?: GrantMetricTileData;
  // AB#ST-009, criteria 1-4 (FR-GRT-02): the active grants per obligation period bucket (the Grants page chart); not shown when not given.
  obligationCounts?: Record<ObligationKey, number>;
  // AB#ST-009, criterion 4: the bucket the grid is filtered to (?obligation=), if any.
  obligation?: ObligationKey;
  // AB#ST-013, criterion 1 (FR-GDP-02): the Grant Detail tab shown (Grant Information when not given).
  tab?: GrantDetailTab;
  // AB#ST-016, criteria 1-3 (FR-GDP-05): the Grant Detail right rail data; shown on Grant Detail only.
  rail?: GrantRailData;
  // AB#ST-018, criteria 1-2 (FR-GDP-07): the SF-425 reports of the selected grant (Grant Information), and whether the
  // "All" toggle shows the past reports too.
  ffrReports?: FfrReportView[];
  ffrShowAll?: boolean;
  // AB#ST-019, criteria 1-2 (FR-GDP-08): the Post-Award Amendments of the selected grant (Grant Information), already in
  // display order, and whether the toggle shows the completed ones too.
  paa?: PostAwardAmendmentRow[];
  paaShowAll?: boolean;
  // AB#ST-020, criteria 1-2 (FR-GDP-09): the Non-Competing Continuations of the selected grant (Grant Information), already in
  // display order, and whether the toggle shows the completed ones too.
  ncc?: NccRow[];
  nccShowAll?: boolean;
  // AB#ST-017, criteria 1-7 (FR-GDP-06): the PMS document number lines of the selected grant (Grant Information), the Active /
  // All toggle, and whether the toggle was just saved.
  financialLines?: PmsFinancialLine[];
  financialFilter?: FinancialFilter;
  financialSaved?: boolean;
  // AB#PAM-11, criteria 4 (FR-GDP-03, FR-GDP-06): the grant's stored amounts and periods, read by the Grant Summary and the
  // Financial Summary (Grant Detail only).
  financials?: GrantStoredFinancials;
  // AB#ST-022, criteria 1-3 (FR-GDP-11): the History tab's event log, filters and field error (History tab only).
  history?: GrantHistoryView;
  // AB#PAM-10, criterion 4 (FR-GDP-10): the Contacts tab data (Contacts tab only).
  grantContacts?: GrantContactsView;
  // AB#PAM-10, criterion 1 (FR-GDP-02): the PAM notes of the selected grant (Grant Information tab only), newest first: the page shown.
  notes?: GrantNoteRecord[];
  // AB#PAM-10, round 3 (correctness): the total of the grant's notes and the pager of the notes (Grant Information tab only).
  notesTotal?: number;
  notesPaging?: GridPaging;
  // AB#PAM-24, R-83 criterion 1: the RECIPIENT tab of the PAM Notes (?notes=recipient) and the notes of the grant's recipient.
  notesShowRecipient?: boolean;
  recipientNotes?: GrantNoteRecord[];
  // The render functions of the parts drawn by other modules.
  renderers?: GrantViewRenderers;
  // AB#PAM-10, criteria 1-2 / criterion 8: the Contacts By Grant page (its own route, with the Contacts tabs and the
  // Add Recipient Contact action). The Grants page (/grants) is not a Contacts page.
  contactsView?: boolean;
  // AB#PAM-10, criterion 7: the keyword of the Assignments panel search (aq).
  assignmentKeyword?: string;
}

// AB#ST-016: the Grant Detail page is two columns (the content, then the right rail); the rail wraps below on narrow screens.
export const RAIL_LAYOUT_STYLE = { display: 'flex', flexWrap: 'wrap', gap: '1rem', alignItems: 'flex-start' } as const;

// AB#PAM-14, U-15.1 G-GDP-05 (AC3): the main column is about 73% of the row and the right rail about 26% (ratio 73:26).
export const RAIL_MAIN_STYLE = { flex: '73 1 0', minWidth: 0 } as const;

// AB#ST-022, AC1 (10-13 spec): the item count of a side panel sits at the bottom right.
export const ITEM_COUNT_STYLE = { textAlign: 'right' } as const;
