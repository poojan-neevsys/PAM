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
}

const HEADERS = ['FAIN', 'Recipient', 'Document Number', 'Reporting Period', 'Reporting Frequency', 'Due Date', 'Submitted'];

const shown = (value: string): string => (value.trim() === '' ? EMPTY_VALUE : value);

// AB#P-10, criterion 7: a FAIN opens Grant Detail, the same route as RecordLinks grantDetailByFainHref (the grant is found by its
// FAIN on the server). The href is built here so that this module stays free of other imports.
const grantDetailFainHref = (fain: string): string => `/grant-detail?fain=${encodeURIComponent(fain)}`;

// AB#ST-028, criterion 1 (PERM-25): the Reports page lists every SF-425 report with no row-level restriction by portfolio.
// Read-only; the values are rendered as text (React escapes them).
// AB#P-01, criterion 3 (FR-GRID-03): `reports` is the current page only; `pager` is the paging control of the page (optional).
export interface ReportLink {
  label: string;
  href: string;
}

// AB#P-10, criterion 8: the Reports landing page lists every report (its link and name) above the SF-425 grid.
export function ReportsPage({ reports, pager, reportLinks }: { reports: FfrReportRow[]; pager?: ReactNode; reportLinks?: ReportLink[] }) {
  return createElement(
    'main',
    null,
    createElement('h1', null, 'Reports'),
    reportLinks !== undefined && reportLinks.length > 0
      ? createElement(
          'nav',
          { 'aria-label': 'Reports' },
          createElement(
            'ul',
            null,
            ...reportLinks.map((l) => createElement('li', { key: l.href }, createElement('a', { href: l.href }, l.label)))
          )
        )
      : null,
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
                createElement('td', null, r.fain.trim() === '' ? EMPTY_VALUE : createElement('a', { href: grantDetailFainHref(r.fain) }, r.fain)),
                createElement('td', null, shown(r.recipient)),
                createElement('td', null, shown(r.documentNumber)),
                createElement('td', null, shown(r.reportingPeriod)),
                createElement('td', null, shown(r.reportingFrequency)),
                createElement('td', null, shown(r.dueDate)),
                createElement('td', null, r.submitted ? 'Yes' : 'No')
              )
            )
          )
        ),
    pager ?? null
  );
}
