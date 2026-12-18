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
