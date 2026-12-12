// ST-004 (FR-MPA-01, BR-MPA-63, R19): finds the grant of a parsed payment request through PMS data.
// PMS is read only through PmsDataSource (system boundary). This module holds the matching rules; it does not
// talk to PMS itself.

// One PMS line item (document number detail) of a subaccount and payee account.
export interface PmsLineItem {
  documentNumber: string;
  subaccountNumber: string;
  payeeAccountNumber: string;
  // PMS status code; "C" means closed and never matches (BR-MPA-63).
  status: string;
  // Remaining amount of the line item; only values above zero match (BR-MPA-63).
  remaining: number;
}

// The grant values taken from a PMS document number summary (BR-MPA-63): grant key, FAIN, recipient UEI,
// recipient name, GrantSolutions module and grant program.
export interface PmsGrant {
  grantKey: string;
  fain: string;
  recipientUei: string;
  recipientName: string;
  gsModule: string;
  grantProgram: string;
}

// System boundary to PMS. Each method returns null / an empty list when PMS has no matching data.
export interface PmsDataSource {
  // Line items with this subaccount and payee account, in PMS order.
  findLineItems(subaccountNumber: string, payeeAccountNumber: string): PmsLineItem[];
  // Document number summary of a document number, or null.
  findDocumentSummary(documentNumber: string): PmsGrant | null;
  // Grant of one FAIN (one part of a combined FAIN), or null.
  findGrantByFain(fain: string): PmsGrant | null;
  // R19 / ST-004 AC3: splits a combined FAIN into its parts (one part for a single FAIN). The encoding of combined
  // FAINs is owned by PMS and is not defined in this repository, so the PMS adapter must provide it.
  splitCombinedFain(fain: string): string[];
}

// Values of the parsed request used for the lookup (ST-002 / ST-012 values of the request).
export interface PmsGrantLookupRequest {
  documentNumber: string;
  subaccountNumber: string;
  payeeAccountNumber: string;
}

// BR-MPA-63: a line item matches when its status is not C and its remaining amount is above zero.
export function isOpenPmsLineItem(item: PmsLineItem): boolean {
  return item.status.trim().toUpperCase() !== 'C' && Number.isFinite(item.remaining) && item.remaining > 0;
}

// R19 (AC3): splits a combined FAIN using the PMS boundary's split (required on PmsDataSource). The result is
// trimmed; empty and repeated parts are dropped. No delimiter is assumed here.
export function splitCombinedFain(source: PmsDataSource, fain: string): string[] {
  const rawParts = source.splitCombinedFain(fain);
  const seen = new Set<string>();
  const parts: string[] = [];
  for (const raw of rawParts) {
    const part = raw.trim();
    if (part === '' || seen.has(part)) continue;
    seen.add(part);
    parts.push(part);
  }
  return parts;
}

// AC1-AC3 (ST-004, BR-MPA-63): the grants of a parsed request. Returns an empty list when no grant is found,
// which means the request has no grant and is Needs Routing (AC2).
// - Both subaccount and payee account must be parsed; otherwise nothing is looked up.
// - The first open line item (status not C, remaining > 0) with that subaccount and payee account is used.
// - The document number summary is looked up by the parsed document number, or else by the line item's document number.
// - A combined FAIN is split and each part is resolved to its grant (AC3).
// AC2 (ST-004): outcome of the grant lookup of a request. `status` is "Needs Routing" when no grant was found
// and null otherwise, so the caller leaves the request status unchanged when a grant is found.
export interface GrantLookupOutcome {
  grants: PmsGrant[];
  status: 'Needs Routing' | null;
}

// AC1-AC3 (ST-004): runs findGrantsForRequest and sets the request status to "Needs Routing" when no grant is found
// (no line item, no summary, or no FAIN resolved).
export function resolveRequestGrant(source: PmsDataSource, request: PmsGrantLookupRequest): GrantLookupOutcome {
  const grants = findGrantsForRequest(source, request);
  return grants.length > 0 ? { grants, status: null } : { grants, status: 'Needs Routing' };
}

export function findGrantsForRequest(source: PmsDataSource, request: PmsGrantLookupRequest): PmsGrant[] {
  const subaccount = request.subaccountNumber.trim();
  const payeeAccount = request.payeeAccountNumber.trim();
  if (subaccount === '' || payeeAccount === '') return [];

  const lineItem = source.findLineItems(subaccount, payeeAccount).find(isOpenPmsLineItem);
  if (!lineItem) return [];

  const parsedDocumentNumber = request.documentNumber.trim();
  const summary =
    (parsedDocumentNumber !== '' ? source.findDocumentSummary(parsedDocumentNumber) : null) ??
    source.findDocumentSummary(lineItem.documentNumber.trim());
  if (!summary) return [];

  const fains = splitCombinedFain(source, summary.fain);
  if (fains.length === 0) return [];
  if (fains.length === 1) return [summary];
  const grants: PmsGrant[] = [];
  for (const fain of fains) {
    const grant = source.findGrantByFain(fain);
    if (grant) grants.push(grant);
  }
  return grants;
}
