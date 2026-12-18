import { DatabaseSync } from 'node:sqlite';
import type * as AlertMetricsSnapshot from '../alertMetricsSnapshot';
import type * as MpaIntake from '../mpaIntake';
import type * as ContactStore from '../contactStore';
import type * as FinancialSummary from '../financialSummary';
import type * as AlertCatalogue from '../alertCatalogue';
import type * as CalculatedColumns from '../calculatedColumns';

// Loading rule: the unit tests load this file from source as an ES module, where a relative import needs a file extension, so
// this file has no load-time relative import (the same rule as contactStore.ts). The helpers of the other modules are required
// on first use (the build is CommonJS, see tsconfig.json). The pure rule calculations use local copies of the two date helpers
// they need (daysSinceReceived and isClosedGrantStatus, as in postAwardAmendments.ts). Keep the copies in step.
function alertMetricsSnapshotModule(): typeof AlertMetricsSnapshot {
  return require('../alertMetricsSnapshot');
}

function mpaIntakeModule(): typeof MpaIntake {
  return require('../mpaIntake');
}

function contactStoreModule(): typeof ContactStore {
  return require('../contactStore');
}

function financialSummaryModule(): typeof FinancialSummary {
  return require('../financialSummary');
}

function alertCatalogueModule(): typeof AlertCatalogue {
  return require('../alertCatalogue');
}

export function calculatedColumnsModule(): typeof CalculatedColumns {
  return require('../calculatedColumns');
}

export function zonedDate(instant: Date): string {
  return alertMetricsSnapshotModule().zonedDate(instant);
}

export function ensureAlertMetricSchema(db: DatabaseSync): void {
  alertMetricsSnapshotModule().ensureAlertMetricSchema(db);
}

export function storeAlertMetricsSnapshot(db: DatabaseSync, metricDate: string, capturedAt: Date): void {
  alertMetricsSnapshotModule().storeAlertMetricsSnapshot(db, metricDate, capturedAt);
}

export function ensureMpaIntakeSchema(db: DatabaseSync): void {
  mpaIntakeModule().ensureMpaIntakeSchema(db);
}

export function isActiveAssignment(...args: Parameters<typeof ContactStore.isActiveAssignment>) {
  return contactStoreModule().isActiveAssignment(...args);
}

export function parseRoles(...args: Parameters<typeof ContactStore.parseRoles>) {
  return contactStoreModule().parseRoles(...args);
}

export function isActiveDocument(...args: Parameters<typeof FinancialSummary.isActiveDocument>) {
  return financialSummaryModule().isActiveDocument(...args);
}

export function remainingAmount(...args: Parameters<typeof FinancialSummary.remainingAmount>) {
  return financialSummaryModule().remainingAmount(...args);
}

export function sf425ReportTileCounts(...args: Parameters<typeof AlertCatalogue.sf425ReportTileCounts>) {
  return alertCatalogueModule().sf425ReportTileCounts(...args);
}

// Same as daysSinceReceived in postAwardAmendments.ts (AB#ST-019, criterion 1): whole UTC days from Date Received to today, null
// when the Date Received is not a real calendar day.
const DAYS_SINCE_RECEIVED_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const MS_PER_DAY_LOCAL = 86400000;

export function daysSinceReceived(dateReceived: string, today: Date): number | null {
  const m = DAYS_SINCE_RECEIVED_PATTERN.exec(dateReceived.trim().slice(0, 10));
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const receivedDate = new Date(Date.UTC(year, month - 1, day));
  if (receivedDate.getUTCFullYear() !== year || receivedDate.getUTCMonth() !== month - 1 || receivedDate.getUTCDate() !== day) {
    return null;
  }
  const now = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  return Math.round((now - receivedDate.getTime()) / MS_PER_DAY_LOCAL);
}

// Same as isClosedGrantStatus in postAwardAmendments.ts: the stored status CLOSED or the PMS code C.
export function isClosedGrantStatus(status: string | null | undefined): boolean {
  return ['CLOSED', 'C'].includes(String(status ?? '').trim().toUpperCase());
}

// AB#ST-012 (FR-ALR-01, PF-09): the nightly alert refresh. After the nightly load every alert is recalculated, the
// active alerts are stored in GMPA_ALERT (one row per alert on a grant, document number, SF-425 report, application or
// recipient), and each alert raised or cleared by the run is recorded in GMPA_ALERT_EVENT.
// AB#ST-013, criterion 1: payment request alerts (BR-MPA-70) are not part of this refresh; they are calculated live from
// the due time and status (paymentRequestAlerts.ts, contactStore.ts).
// Assumption: the BR-ALR rule text and GMPA_METRIC are not in the repository, so the alert types below are demo rules
// over grant_record, grant_assignment, grant_pms_fco_line (documents and SF-425 reports), grant_paa and grant_ncc
// (applications). SF-425 reports are read from grant_sf425_report (created by ensureAlertSchema); the SOURCE that fills it
// is not defined in this repository, so SF425_DELINQUENT returns nothing until such an ingestion exists. A rule is added
// by adding an entry to ALERT_RULES.

export type AlertSubjectKind = 'GRANT' | 'DOCUMENT' | 'SF425' | 'APPLICATION' | 'RECIPIENT';

// One alert found by a rule: the subject it is on and, when known, the grant (FAIN) it belongs to.
export interface AlertCandidate {
  subjectKey: string;
  grantFain: string | null;
}

export interface AlertRule {
  code: string;
  name: string;
  subjectKind: AlertSubjectKind;
  // AB#ST-018, BR-ALR-10: a superseded rule is kept in the list but is not calculated, because another rule raises the
  // same alert (so the same missing role never gives two alerts). The run does not calculate it, so it does not clear or
  // re-create its stored alerts (AB#P-06, criterion 7).
  superseded?: boolean;
  // The refresh time is passed in so that date-based rules (active assignments, BR-ASG-01) use the run's day.
  evaluate(db: DatabaseSync, now?: Date): AlertCandidate[];
}

export interface FainRow {
  fain: string;
}

export interface RecipientRow {
  recipient: string;
}

export function selectAll<T>(db: DatabaseSync, sql: string): T[] {
  return db.prepare(sql).all() as unknown as T[];
}
