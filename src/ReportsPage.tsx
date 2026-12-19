import { createElement } from 'react';
import type { ReactNode } from 'react';
import { EMPTY_VALUE } from './emptyValue';

export interface FfrReportRow {
  fain: string;
  recipient: string;
  documentNumber: string;
  reportingPeriod: string;
  reportingFrequency: string;
  dueDate: string;
  submitted: boolean;
  // AB#PAM-11, criterion 4 (FR-RPT-04): the stored SF-425 metadata; optional so rows without it show en dashes.
  receivedDate?: string;
  reviewStatus?: string;
  reviewer?: string;
  daysInReview?: number | null;
  complianceStatus?: string;
}

const HEADERS = [
  'FAIN', 'Recipient', 'Document Number', 'Reporting Period', 'Reporting Frequency', 'Due Date', 'Submitted',
  'Received Date', 'Review Status', 'Reviewer', 'Days in Review', 'Compliance Status',
];

export interface ReportsLandingItem {
  label: string;
  href?: string;
  description?: string;
}

// AB#PAM-12, criterion 3 (FR-RPT-01, FR-RPT-04, FR-RPT-07): the Reports landing page. One line per report: its name (linked to the
// report) and its one-line description. The page only lists the items; no report is run here, so it loads fast.
export function ReportsLandingPage({ items }: { items: ReportsLandingItem[] }) {
  return createElement(
    'main',
    null,
    createElement('h1', null, 'Reports'),
    createElement(
      'ul',
      { 'aria-label': 'Reports', style: { listStyle: 'none', padding: 0, margin: 0 } },
      ...items.map((item) =>
        createElement(
          'li',
          { key: item.label, style: { padding: '8px 0', borderBottom: '1px solid var(--row-line)' } },
          item.href === undefined
            ? createElement('span', null, item.label)
            : createElement('a', { href: item.href }, item.label),
          item.description === undefined ? null : createElement('p', { style: { margin: '4px 0 0' } }, item.description)
        )
      )
    )
  );
}

const shown = (value: string | undefined): string => ((value ?? '').trim() === '' ? EMPTY_VALUE : (value as string));

// AB#PAM-11, criterion 4: days in review as a number; an en dash when not recorded.
const daysShown = (days: number | null | undefined): string => (days === null || days === undefined ? EMPTY_VALUE : String(days));

// AB#ST-028, criterion 1 (PERM-25): the Reports page lists every SF-425 report with no row-level restriction by portfolio.
// Read-only; the values are rendered as text (React escapes them).
// AB#P-01, criterion 3 (FR-GRID-03): `reports` is the current page only; `pager` is the paging control of the page (optional).
export function ReportsPage({ reports, pager }: { reports: FfrReportRow[]; pager?: ReactNode }) {
  return createElement(
    'main',
    null,
    createElement('h1', null, 'Reports'),
    reports.length === 0
      ? createElement('p', null, 'No reports found.')
      : createElement(
          'table',
          null,
          createElement('caption', null, 'SF-425 reports'),
          createElement(
            'thead',
            null,
            createElement(
              'tr',
              null,
              ...HEADERS.map((h) => createElement('th', { key: h, scope: 'col' }, h))
            )
          ),
          createElement(
            'tbody',
            null,
            ...reports.map((r, i) =>
              createElement(
                'tr',
                { key: i },
                createElement('td', null, shown(r.fain)),
                createElement('td', null, shown(r.recipient)),
                createElement('td', null, shown(r.documentNumber)),
                createElement('td', null, shown(r.reportingPeriod)),
                createElement('td', null, shown(r.reportingFrequency)),
                createElement('td', null, shown(r.dueDate)),
                createElement('td', null, r.submitted ? 'Yes' : 'No'),
                createElement('td', null, shown(r.receivedDate)),
                createElement('td', null, shown(r.reviewStatus)),
                createElement('td', null, shown(r.reviewer)),
                createElement('td', null, daysShown(r.daysInReview)),
                createElement('td', null, shown(r.complianceStatus))
              )
            )
          )
        ),
    pager ?? null
  );
}
