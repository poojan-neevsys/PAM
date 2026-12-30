import { DatabaseSync } from 'node:sqlite';
import { ensureMpaIntakeSchema } from './mpaIntake';
import {
  computeOwnerEmails,
  findDocumentNumberSummary,
  isValidEmailAddress,
  loadGrantOwnerAssignments,
  loadProgramInboxEmails,
  parseAssignedEmails,
  uniqueEmails,
} from './mpaRouting';
import { VALUE_REQUIRED_MESSAGE } from './paymentRequestAlerts';

// AB#ST-015 (FR-MPA-07, PF-05, POP-06, POP-07, VAL-07 to VAL-10, BR-MPA-65): the Update Routing pop-up. The values are
// trimmed and checked on the server; the match is found from the stored grants (FR-MPA-02 routing runs on confirm).

// VAL-07: one of the two routing options is required.
export const ROUTING_OPTION_REQUIRED_MESSAGE = VALUE_REQUIRED_MESSAGE;
// VAL-10: an owner email must be a valid address.
export const OWNER_EMAIL_INVALID_MESSAGE = 'Email must be a valid email address';

export type RoutingOption = 'documentNumber' | 'subaccount';

export interface UpdateRoutingValues {
  // '' when no option is chosen (both options start unselected).
  routingOption: '' | RoutingOption;
  documentNumber: string;
  subaccountNumber: string;
  payeeAccountNumber: string;
  owners: string[];
}

// BR-MPA-65: document number formats, the two alternatives of the rule.
const DOCUMENT_NUMBER_PATTERNS: RegExp[] = [
  /^(?<!@)\d{2}[A-Z]{2,3}\d{4,10}(?:C3|C5|C6)?$/,
  /^\d{2,4}[A-Z]{2,4}[A-Z0-9]{4}$/,
];
// BR-MPA-65: subaccount number formats, the two alternatives of the rule.
const SUBACCOUNT_PATTERNS: RegExp[] = [/^[A-Z]{4}\d{2}$/, /^\d{2,4}[A-Z]{2,4}[A-Z0-9]{4}$/];

export const isDocumentNumberFormat = (value: string): boolean => DOCUMENT_NUMBER_PATTERNS.some((p) => p.test(value));
export const isSubaccountFormat = (value: string): boolean => SUBACCOUNT_PATTERNS.some((p) => p.test(value));

// AB#ST-015, criteria 1-4: validates the Update Routing values on the server. Returns the field messages and the values
// to use: trimmed, the values of the other option cleared, duplicate owner emails removed. Every owner row is checked
// before duplicates are removed, so a blank owner row is an error (VAL-10).
export function validateUpdateRoutingValues(v: UpdateRoutingValues): {
  errors: Record<string, string>;
  values: UpdateRoutingValues;
} {
  const errors: Record<string, string> = {};
  const routingOption: '' | RoutingOption =
    v.routingOption === 'documentNumber' || v.routingOption === 'subaccount' ? v.routingOption : '';
  if (routingOption === '') errors.routingOption = ROUTING_OPTION_REQUIRED_MESSAGE;
  const documentNumber = routingOption === 'documentNumber' ? v.documentNumber.trim() : '';
  const subaccountNumber = routingOption === 'subaccount' ? v.subaccountNumber.trim() : '';
  const payeeAccountNumber = routingOption === 'subaccount' ? v.payeeAccountNumber.trim() : '';
  if (routingOption === 'documentNumber' && documentNumber === '') errors.documentNumber = VALUE_REQUIRED_MESSAGE;
  if (routingOption === 'subaccount') {
    // VAL-09: both are required.
    if (subaccountNumber === '') errors.subaccountNumber = VALUE_REQUIRED_MESSAGE;
    if (payeeAccountNumber === '') errors.payeeAccountNumber = VALUE_REQUIRED_MESSAGE;
  }
  // VAL-10 / AC6: every owner row (blank rows included) must be a valid email address, checked before duplicates are dropped.
  const ownerRows = v.owners.map((o) => o.trim());
  if (!ownerRows.every((o) => isValidEmailAddress(o))) errors.owners = OWNER_EMAIL_INVALID_MESSAGE;
  const owners = uniqueEmails(ownerRows);
  return {
    errors,
    values: { routingOption, documentNumber, subaccountNumber, payeeAccountNumber, owners },
  };
}

// AB#ST-015, criterion 2 and 5: a grant of the match, as the confirmation shows it.
export interface RoutingMatchGrant {
  fain: string;
  recipient: string;
  // PMS status of the grant (grant_record.status).
  pmsStatus: string;
  // AB#PAM-14, G-PRD-26 (AC6): Budget Period of the grant (grant_record.budget_period_end); '' when not recorded.
  budgetPeriod: string;
}

export interface RoutingMatch {
  documentNumber: string;
  grants: RoutingMatchGrant[];
  // AB#ST-015, criterion 1-2: the owners Confirm saves (active GMS/GMO of each grant plus the active Payment Review Inbox
  // emails of its grant program, each once). Empty when no owner is found.
  owners: string[];
}

// AB#ST-015, criteria 2 and 5 (VAL-08, VAL-09): finds the grants of the entered values. A document number is matched by
// its grants in PAM. A subaccount and payee pair is matched to the document number that the request with that pair was
// routed for (assumption: the story names no other source), then matched as a document number. Values that fail the
// BR-MPA-65 format, and values with no match, give null (no match: Confirm is disabled).
export function matchUpdateRouting(dbPath: string, v: UpdateRoutingValues): RoutingMatch | null {
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    let documentNumber: string;
    if (v.routingOption === 'documentNumber') {
      if (!isDocumentNumberFormat(v.documentNumber)) return null;
      documentNumber = v.documentNumber;
    } else if (v.routingOption === 'subaccount') {
      if (!isSubaccountFormat(v.subaccountNumber) || v.payeeAccountNumber === '') return null;
      const row = db
        .prepare(
          `SELECT COALESCE(ROUTED_DOCUMENT_NUMBER, '') AS documentNumber
           FROM PAM_WF_PAYMENT_REQUEST
           WHERE SUBACCOUNT_NUMBER = ? AND PAYEE_ACCOUNT_NUMBER = ? AND COALESCE(ROUTED_DOCUMENT_NUMBER, '') <> ''
           ORDER BY ID DESC
           LIMIT 1`
        )
        .get(v.subaccountNumber, v.payeeAccountNumber) as unknown as { documentNumber: string } | undefined;
      if (!row) return null;
      documentNumber = row.documentNumber;
    } else {
      return null;
    }
    const summary = findDocumentNumberSummary(db, documentNumber);
    if (summary.length === 0) return null;
    const grants = summary.map((g) => {
      const detail = db
        .prepare(
          "SELECT COALESCE(recipient, '') AS recipient, COALESCE(status, '') AS pmsStatus, COALESCE(budget_period_end, '') AS budgetPeriod FROM grant_record WHERE id = ?"
        )
        .get(g.grantId) as unknown as { recipient: string; pmsStatus: string; budgetPeriod: string } | undefined;
      return {
        fain: g.fain,
        recipient: detail?.recipient ?? '',
        pmsStatus: detail?.pmsStatus ?? '',
        budgetPeriod: detail?.budgetPeriod ?? '',
      };
    });
    // AB#ST-015, criterion 1-2: the same owner lookup as routing (BR-MPA-10 to 12), combined over every grant of the match.
    const today = new Date();
    const owners = uniqueEmails(
      summary.flatMap((g) =>
        computeOwnerEmails(
          loadGrantOwnerAssignments(db, g.grantId),
          loadProgramInboxEmails(db, g.grantProgram, today),
          today
        )
      )
    );
    return { documentNumber: documentNumber.trim(), grants, owners };
  } finally {
    db.close();
  }
}

// The routing values stored with a request, used to pre-fill the pop-up and to keep the values the update does not change.
export interface UpdateRoutingStored {
  documentNumber: string;
  subaccountNumber: string;
  payeeAccountNumber: string;
  requestedAmount: string;
  owners: string[];
}

export function readUpdateRoutingStored(dbPath: string, requestRef: string): UpdateRoutingStored {
  const db = new DatabaseSync(dbPath);
  try {
    ensureMpaIntakeSchema(db);
    const row = db
      .prepare(
        `SELECT COALESCE(ROUTED_DOCUMENT_NUMBER, '') AS documentNumber, COALESCE(SUBACCOUNT_NUMBER, '') AS subaccountNumber,
                COALESCE(PAYEE_ACCOUNT_NUMBER, '') AS payeeAccountNumber, COALESCE(REQUESTED_AMOUNT, '') AS requestedAmount,
                COALESCE(ASSIGNED_EMAILS, '') AS owners
         FROM PAM_WF_PAYMENT_REQUEST WHERE REQUEST_REF = ? ORDER BY ID LIMIT 1`
      )
      .get(requestRef) as unknown as
      | { documentNumber: string; subaccountNumber: string; payeeAccountNumber: string; requestedAmount: string; owners: string }
      | undefined;
    if (!row) return { documentNumber: '', subaccountNumber: '', payeeAccountNumber: '', requestedAmount: '', owners: [] };
    return {
      documentNumber: row.documentNumber,
      subaccountNumber: row.subaccountNumber,
      payeeAccountNumber: row.payeeAccountNumber,
      requestedAmount: row.requestedAmount,
      owners: parseAssignedEmails(row.owners),
    };
  } finally {
    db.close();
  }
}
