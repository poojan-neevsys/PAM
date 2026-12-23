import { DatabaseSync } from 'node:sqlite';
import { NccApplicationRow, NccOpenRow, NccPastEndRow, PaaActiveRow, PaaOpenRow, PaaPastEndRow, ncc30DaysCandidates, ncc90DaysCandidates, nccOpenCandidates, nccPastEndCandidates, paaActive1YearCandidates, paaActive45Candidates, paaOpenCandidates, paaPastEndCandidates } from './applications';
import { CLOSEOUT_PAST_DUE_RULE_ALERT, CLOSEOUT_PERIOD_RULE_ALERT, CLOSEOUT_READY_RULE_ALERT, FULL_DRAWDOWN_120_ALERT, NO_DRAWDOWN_120_ALERT, NO_DRAWDOWN_180_ALERT, NO_DRAWDOWN_90_ALERT, closeoutCandidates, drawdownCandidates } from './drawdown';
import { CarryoverBudgetRow, carryoverAvailableCandidates, missingRoleRule } from './grantRules';
import { NewRecipientGrantRow, newRecipientCandidates, newRecipientGrantCandidates } from './newRecipients';
import { selectSf425ReportRows, selectSf425ReviewRows, sf425Delinquent14Candidates, sf425DelinquentCandidates, sf425Review14Candidates, sf425ReviewCandidates } from './sf425';
import { AlertCandidate, AlertRule, FainRow, RecipientRow, selectAll, zonedDate } from './shared';
import { UEI_EXPIRED_ALERT, UEI_EXPIRING_30_ALERT, UEI_REGISTRATION_MISSING_ALERT, UeiGrantRow, ueiExp120Candidates, ueiExp30Candidates, ueiExp60Candidates, ueiGrantCandidates } from './uei';

// AB#ST-012, criterion 1: the rules recalculated on every run (demo rules, see the note above).
export const ALERT_RULES: readonly AlertRule[] = [
  {
    code: 'CLOSED_GRANT',
    name: 'Closed Grant',
    subjectKind: 'GRANT',
    evaluate: (db) =>
      // AB#ST-017, criterion 3: a closed grant is stored as CLOSED or as the PMS code C (same rule as contactStore.ts).
      selectAll<FainRow>(db, "SELECT fain AS fain FROM grant_record WHERE UPPER(TRIM(status)) IN ('CLOSED', 'C') ORDER BY fain").map((r) => ({
        subjectKey: r.fain,
        grantFain: r.fain,
      })),
  },
  {
    code: 'ACTIVE_GRANT_NO_GMS',
    name: 'Active Grant Without GMS',
    subjectKind: 'GRANT',
    // AB#ST-018, BR-ALR-10: superseded by NO_GMS, which covers every grant that is not CLOSED (including ACTIVE ones).
    superseded: true,
    evaluate: (db) =>
      selectAll<FainRow>(
        db,
        `SELECT g.fain AS fain FROM grant_record g
         WHERE g.status = 'ACTIVE'
           AND NOT EXISTS (
             SELECT 1 FROM grant_assignment a
             WHERE a.grant_id = g.id AND a.role = 'GMS' AND TRIM(COALESCE(a.name, '')) <> ''
           )
         ORDER BY g.fain`
      ).map((r) => ({ subjectKey: r.fain, grantFain: r.fain })),
  },
  // AB#ST-018, BR-ALR-10: one alert per missing assignment role (No GMS / No GMO / No PO / No PAO) on a grant that is not CLOSED.
  missingRoleRule('NO_GMS', 'No GMS', 'GMS'),
  missingRoleRule('NO_GMO', 'No GMO', 'GMO'),
  missingRoleRule('NO_PO', 'No PO', 'PO'),
  missingRoleRule('NO_PAO', 'No PAO', 'PAO'),
  {
    code: 'RECIPIENT_CLOSED_GRANT',
    name: 'Recipient With Closed Grant',
    subjectKind: 'RECIPIENT',
    evaluate: (db) =>
      selectAll<RecipientRow>(
        db,
        "SELECT recipient AS recipient FROM grant_record WHERE UPPER(TRIM(status)) IN ('CLOSED', 'C') AND recipient IS NOT NULL GROUP BY recipient ORDER BY recipient"
      ).map((r) => ({ subjectKey: r.recipient, grantFain: null })),
  },
  // AB#ST-012, criterion 1: document number alert. A document number can sit on several grants (BR-GEN-12), so the
  // candidate has no single grant.
  {
    code: 'DOCUMENT_CLOSED',
    name: 'Closed Document Number',
    subjectKind: 'DOCUMENT',
    evaluate: (db) =>
      selectAll<{ documentNumber: string }>(
        db,
        `SELECT document_number AS documentNumber FROM grant_pms_fco_line
         WHERE document_status = 'CLOSED' AND TRIM(document_number) <> ''
         GROUP BY document_number ORDER BY document_number`
      ).map((r) => ({ subjectKey: r.documentNumber, grantFain: null })),
  },
  // AB#ST-031, criterion 1 (BR-ALR-50a): PAA Open on an open Post-Award Amendment that has none of the other PAA alerts
  // (see paaOpenCandidates). Stored on the application number. Applications on a CLOSED grant do not raise it (AB#ST-017, criterion 3).
  {
    code: 'PAA_OPEN',
    name: 'PAA Open',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      paaOpenCandidates(
        selectAll<PaaOpenRow>(
          db,
          `SELECT p.application_number AS applicationNumber, g.fain AS fain, p.date_received AS dateReceived, p.status AS status,
                  g.status AS grantStatus, g.project_period_end AS projectEnd
           FROM grant_paa p JOIN grant_record g ON g.id = p.grant_id
           ORDER BY p.application_number`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-031, criterion 1 (BR-ALR-50a): NCC Open on an open Non-Competing Continuation that has none of the other NCC alerts
  // (see nccOpenCandidates). Stored on the application number.
  {
    code: 'NCC_OPEN',
    name: 'NCC Open',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      nccOpenCandidates(
        selectAll<NccOpenRow>(
          db,
          `SELECT n.application_number AS applicationNumber, n.grant_id AS grantId, g.fain AS fain, n.status AS status,
                  g.status AS grantStatus, g.project_period_end AS projectEnd
           FROM grant_ncc n JOIN grant_record g ON g.id = n.grant_id
           WHERE TRIM(n.application_number) <> ''
           ORDER BY n.application_number`
        ),
        selectAll<CarryoverBudgetRow>(
          db,
          `SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd
           FROM grant_document_budget WHERE TRIM(document_number) <> '' ORDER BY id`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-025, criteria 1-2 (BR-ALR-44): PAA Active 45+ Days on a Post-Award Amendment (see paaActive45Candidates). The alert is
  // stored on the application number, so the Amendments report shows it with the amendment's alerts.
  {
    code: 'PAA_ACTIVE_45',
    // AB#PAM-14, G-RPT-21 (AC2): the PAA alert name (the alert catalogue name).
    name: 'PAA Active 45+ Days',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      paaActive45Candidates(
        selectAll<PaaActiveRow>(
          db,
          `SELECT p.application_number AS applicationNumber, g.fain AS fain, p.date_received AS dateReceived, p.status AS status
           FROM grant_paa p JOIN grant_record g ON g.id = p.grant_id
           WHERE UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
           ORDER BY p.application_number`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-026, criterion 1 (BR-ALR-45): PAA Active 1+ Year on a Post-Award Amendment (see paaActive1YearCandidates). Stored on the
  // application number, like PAA_ACTIVE_45.
  {
    code: 'PAA_ACTIVE_1YR',
    // AB#PAM-14, G-RPT-21 (AC2): the PAA alert name (the alert catalogue name).
    name: 'PAA Active 1+ Year',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      paaActive1YearCandidates(
        selectAll<PaaActiveRow>(
          db,
          `SELECT p.application_number AS applicationNumber, g.fain AS fain, p.date_received AS dateReceived, p.status AS status
           FROM grant_paa p JOIN grant_record g ON g.id = p.grant_id
           WHERE UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
           ORDER BY p.application_number`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-027, criterion 1 (BR-ALR-46): PAA Past End Date on a Post-Award Amendment (see paaPastEndCandidates). Stored on the
  // application number, like the other PAA rules, so the Amendments report shows it with the amendment's alerts.
  {
    code: 'PAA_PAST_END',
    // AB#PAM-14, G-RPT-21 (AC2): the PAA alert name (the alert catalogue name).
    name: 'PAA Past End Date',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      paaPastEndCandidates(
        selectAll<PaaPastEndRow>(
          db,
          `SELECT p.application_number AS applicationNumber, g.fain AS fain, p.date_received AS dateReceived, p.status AS status,
                  g.status AS grantStatus, g.project_period_end AS projectEnd
           FROM grant_paa p JOIN grant_record g ON g.id = p.grant_id
           ORDER BY p.application_number`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-028, criterion 1 (BR-ALR-47): NCC 90 Days Until Close on an NCC (see ncc90DaysCandidates). Stored on the application number.
  {
    code: 'NCC_90_DAYS',
    name: 'NCC 90 Days Until Close',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      ncc90DaysCandidates(
        selectAll<NccApplicationRow>(
          db,
          `SELECT n.application_number AS applicationNumber, n.grant_id AS grantId, g.fain AS fain, n.status AS status,
                  g.project_period_end AS projectEnd
           FROM grant_ncc n JOIN grant_record g ON g.id = n.grant_id
           WHERE TRIM(n.application_number) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
           ORDER BY n.application_number`
        ),
        selectAll<CarryoverBudgetRow>(
          db,
          `SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd
           FROM grant_document_budget WHERE TRIM(document_number) <> '' ORDER BY id`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-029, criterion 1 (BR-ALR-48): NCC 30 Days Until Close on an NCC (see ncc30DaysCandidates). Stored on the application number.
  {
    code: 'NCC_30_DAYS',
    name: 'NCC 30 Days Until Close',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      ncc30DaysCandidates(
        selectAll<NccApplicationRow>(
          db,
          `SELECT n.application_number AS applicationNumber, n.grant_id AS grantId, g.fain AS fain, n.status AS status,
                  g.project_period_end AS projectEnd
           FROM grant_ncc n JOIN grant_record g ON g.id = n.grant_id
           WHERE TRIM(n.application_number) <> '' AND UPPER(TRIM(COALESCE(g.status, ''))) NOT IN ('CLOSED', 'C')
           ORDER BY n.application_number`
        ),
        selectAll<CarryoverBudgetRow>(
          db,
          `SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd
           FROM grant_document_budget WHERE TRIM(document_number) <> '' ORDER BY id`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-030, criterion 1 (BR-ALR-49): NCC Past End Date on an NCC (see nccPastEndCandidates). Stored on the application number.
  // A CLOSED grant is not excluded, as for PAA Past End Date.
  {
    code: 'NCC_PAST_END',
    name: 'NCC Past End Date',
    subjectKind: 'APPLICATION',
    evaluate: (db, now = new Date()) =>
      nccPastEndCandidates(
        selectAll<NccPastEndRow>(
          db,
          `SELECT n.application_number AS applicationNumber, n.grant_id AS grantId, g.fain AS fain, n.status AS status,
                  g.status AS grantStatus, g.project_period_end AS projectEnd
           FROM grant_ncc n JOIN grant_record g ON g.id = n.grant_id
           WHERE TRIM(n.application_number) <> ''
           ORDER BY n.application_number`
        ),
        selectAll<CarryoverBudgetRow>(
          db,
          `SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd
           FROM grant_document_budget WHERE TRIM(document_number) <> '' ORDER BY id`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-019, criterion 1 (BR-ALR-20): Carryover Available on a grant that qualifies (see carryoverAvailableCandidates).
  {
    code: 'CARRYOVER_AVAILABLE',
    name: 'Carryover Available',
    subjectKind: 'GRANT',
    evaluate: (db) => carryoverAvailableCandidates(db),
  },
  // AB#ST-021, criterion 1 (BR-ALR-30): SF-425 Delinquent on a document number (see isSf425Delinquent).
  // Data gap: grant_sf425_report has no writer in this repository (no SF-425 ingestion source is defined), so this rule
  // raises nothing on a live database until that ingestion is added.
  {
    code: 'SF425_DELINQUENT',
    name: 'SF-425 Delinquent',
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => sf425DelinquentCandidates(selectSf425ReportRows(db), zonedDate(now)),
  },
  // AB#ST-022, criterion 1 (BR-ALR-31): SF-425 Delinquent 14+ Days on a document number (see isSf425Delinquent14Days). Same
  // data gap as SF425_DELINQUENT.
  {
    code: 'SF425_DELINQUENT_14',
    name: 'SF-425 Delinquent 14+ Days',
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => sf425Delinquent14Candidates(selectSf425ReportRows(db), zonedDate(now)),
  },
  // AB#ST-023, criterion 1 (BR-ALR-32): SF-425 Review on a document number (see isSf425Review).
  // Data gap: grant_sf425_report (including agency_review_date and status) has no writer in this repository. No SF-425
  // ingestion contract is defined, so no ingestion is added here; until one writes these fields, this rule raises nothing
  // on a live database. Any ingestion added later must write agency_review_date and status for existing and new reports,
  // so that reviewed or HQ-decided reports are not alerted.
  {
    code: 'SF425_REVIEW',
    name: 'SF-425 Review',
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => sf425ReviewCandidates(selectSf425ReviewRows(db), zonedDate(now)),
  },
  // AB#ST-024, criterion 1 (BR-ALR-33): SF-425 Review 14+ Days on a document number (see isSf425Review14Days). Same data gap
  // as SF425_REVIEW: no ingestion writes grant_sf425_report in this repository.
  {
    code: 'SF425_REVIEW_14',
    name: 'SF-425 Review 14+ Days',
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => sf425Review14Candidates(selectSf425ReviewRows(db), zonedDate(now)),
  },
  // AB#ST-032, criterion 1 (BR-ALR-50): UEI Exp 120 Days, stored on each grant of an alerted recipient (see ueiExp120Candidates).
  {
    code: 'UEI_EXP_120',
    name: 'UEI Exp 120 Days',
    subjectKind: 'GRANT',
    // AB#P-06, BR-ALR-50 to 53: replaced by the UEI rules below; not calculated, so the run clears its stored alerts.
    superseded: true,
    evaluate: (db, now = new Date()) =>
      ueiExp120Candidates(
        selectAll<UeiGrantRow>(
          db,
          `SELECT g.fain AS fain, g.recipient AS recipient, g.uei AS uei, g.uei_expiration_date AS expiration
           FROM grant_record g
           WHERE g.recipient IS NOT NULL
           ORDER BY g.fain`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-033, criterion 1 (BR-ALR-51): UEI Exp 60 Days, stored on each grant of an alerted recipient (see ueiExp60Candidates).
  {
    code: 'UEI_EXP_60',
    name: 'UEI Exp 60 Days',
    subjectKind: 'GRANT',
    // AB#P-06, BR-ALR-50 to 53: replaced by the UEI rules below; not calculated, so the run clears its stored alerts.
    superseded: true,
    evaluate: (db, now = new Date()) =>
      ueiExp60Candidates(
        selectAll<UeiGrantRow>(
          db,
          `SELECT g.fain AS fain, g.recipient AS recipient, g.uei AS uei, g.uei_expiration_date AS expiration
           FROM grant_record g
           WHERE g.recipient IS NOT NULL
           ORDER BY g.fain`
        ),
        zonedDate(now)
      ),
  },
  // AB#ST-034, criterion 1 (BR-ALR-52): UEI Exp 30 Days, stored on each grant of an alerted recipient (see ueiExp30Candidates).
  {
    code: 'UEI_EXP_30',
    name: 'UEI Exp 30 Days',
    subjectKind: 'GRANT',
    // AB#P-06, BR-ALR-50 to 53: replaced by the UEI rules below; not calculated, so the run clears its stored alerts.
    superseded: true,
    evaluate: (db, now = new Date()) =>
      ueiExp30Candidates(
        selectAll<UeiGrantRow>(
          db,
          `SELECT g.fain AS fain, g.recipient AS recipient, g.uei AS uei, g.uei_expiration_date AS expiration
           FROM grant_record g
           WHERE g.recipient IS NOT NULL
           ORDER BY g.fain`
        ),
        zonedDate(now)
      ),
  },
  // AB#P-06, criteria 1-4 (BR-ALR-50 to 53): UEI Expired on every active grant whose UEI expiry date is before today (see ueiGrantCandidates).
  {
    code: 'UEI_EXPIRED',
    name: UEI_EXPIRED_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => ueiGrantCandidates(db, now, UEI_EXPIRED_ALERT),
  },
  // AB#P-06, criteria 1-2: UEI Expiring in 30 Days on every active grant whose UEI expires today or within the next 30 days.
  {
    code: 'UEI_EXPIRING_30',
    name: UEI_EXPIRING_30_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => ueiGrantCandidates(db, now, UEI_EXPIRING_30_ALERT),
  },
  // AB#P-06, criterion 4: UEI Registration Missing on every active grant whose UEI has no registration record (no expiry date).
  {
    code: 'UEI_REGISTRATION_MISSING',
    name: UEI_REGISTRATION_MISSING_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => ueiGrantCandidates(db, now, UEI_REGISTRATION_MISSING_ALERT),
  },
  // AB#ST-036, criterion 1 (BR-ALR-60): New Recipient on a recipient whose every active grant is new (see newRecipientCandidates).
  // Stored on the recipient name, like RECIPIENT_CLOSED_GRANT (Recipient Detail and the New Recipient report).
  {
    code: 'NEW_RECIPIENT',
    name: 'New Recipient',
    subjectKind: 'RECIPIENT',
    evaluate: (db, now = new Date()) => newRecipientCandidates(newRecipientGrantRows(db), newRecipientBudgetRows(db), zonedDate(now)),
  },
  // AB#ST-036, criteria 2-3 (BR-ALR-60): the same New Recipient alert stored on each grant of a qualifying recipient, so that
  // Grant Detail, the grant grids and the grant filters show it (see newRecipientGrantCandidates).
  {
    code: 'NEW_RECIPIENT_GRANT',
    name: 'New Recipient',
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => newRecipientGrantCandidates(newRecipientGrantRows(db), newRecipientBudgetRows(db), zonedDate(now)),
  },
  // AB#P-06, criterion 6 (BR-ALR-21 to 23, 40 to 43): drawdown alerts on a document number (see documentDrawdownAlert).
  {
    code: 'NO_DRAWDOWN_90',
    name: NO_DRAWDOWN_90_ALERT,
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => drawdownCandidates(db, now, NO_DRAWDOWN_90_ALERT),
  },
  {
    code: 'NO_DRAWDOWN_120',
    name: NO_DRAWDOWN_120_ALERT,
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => drawdownCandidates(db, now, NO_DRAWDOWN_120_ALERT),
  },
  {
    code: 'NO_DRAWDOWN_180',
    name: NO_DRAWDOWN_180_ALERT,
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => drawdownCandidates(db, now, NO_DRAWDOWN_180_ALERT),
  },
  {
    code: 'FULL_DRAWDOWN_120',
    name: FULL_DRAWDOWN_120_ALERT,
    subjectKind: 'DOCUMENT',
    evaluate: (db, now = new Date()) => drawdownCandidates(db, now, FULL_DRAWDOWN_120_ALERT),
  },
  // AB#P-06, criterion 6 (BR-ALR-21 to 23): closeout alerts on a grant (see closeoutCandidates), only for grants with no PMS status
  // (see closeoutWithoutPmsStatus).
  {
    code: 'CLOSEOUT_READY',
    name: CLOSEOUT_READY_RULE_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => closeoutWithoutPmsStatus(db, now, CLOSEOUT_READY_RULE_ALERT),
  },
  {
    code: 'CLOSEOUT_PERIOD',
    name: CLOSEOUT_PERIOD_RULE_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => closeoutWithoutPmsStatus(db, now, CLOSEOUT_PERIOD_RULE_ALERT),
  },
  {
    code: 'CLOSEOUT_PAST_DUE',
    name: CLOSEOUT_PAST_DUE_RULE_ALERT,
    subjectKind: 'GRANT',
    evaluate: (db, now = new Date()) => closeoutWithoutPmsStatus(db, now, CLOSEOUT_PAST_DUE_RULE_ALERT),
  },
];

// AB#R-47, criterion 1-2: the PMS statuses (code or name, as stored in grant_record.status) that block a closeout alert:
// Open, Pending, Reopened and Closed. A grant with an empty or unknown status is the only kind that gets a closeout alert.
const PMS_STATUSES_BLOCKING_CLOSEOUT = ['O', 'P', 'R', 'C', 'OPEN', 'PENDING', 'REOPENED', 'CLOSED'];

// AB#R-47, criteria 1-3: the closeout candidates (see closeoutCandidates) of one closeout alert, limited to grants with no PMS status.
// A grant that no longer qualifies gets no candidate, so the refresh clears its stored alert.
function closeoutWithoutPmsStatus(db: DatabaseSync, now: Date, alert: string): AlertCandidate[] {
  const blockedFains = new Set(
    selectAll<FainRow>(
      db,
      `SELECT TRIM(fain) AS fain FROM grant_record
       WHERE UPPER(TRIM(COALESCE(status, ''))) IN (${PMS_STATUSES_BLOCKING_CLOSEOUT.map((s) => `'${s}'`).join(', ')})`
    ).map((r) => String(r.fain ?? '').trim())
  );
  return closeoutCandidates(db, now, alert).filter((c) => !blockedFains.has(c.subjectKey));
}

// AB#ST-036, BR-ALR-60: the grants with the fields the New Recipient rules read.
function newRecipientGrantRows(db: DatabaseSync): NewRecipientGrantRow[] {
  return selectAll<NewRecipientGrantRow>(
    db,
    `SELECT g.id AS grantId, g.fain AS fain, g.recipient AS recipient, g.status AS status,
            g.project_period_start AS projectStart, g.project_period_end AS projectEnd
     FROM grant_record g
     WHERE TRIM(COALESCE(g.recipient, '')) <> ''
     ORDER BY g.fain`
  );
}

// AB#ST-036, BR-ALR-60: the document budgets (the current budget is picked from them).
function newRecipientBudgetRows(db: DatabaseSync): CarryoverBudgetRow[] {
  return selectAll<CarryoverBudgetRow>(
    db,
    `SELECT grant_id AS grantId, document_number AS documentNumber, budget_start AS budgetStart, budget_end AS budgetEnd
     FROM grant_document_budget WHERE TRIM(document_number) <> '' ORDER BY id`
  );
}
