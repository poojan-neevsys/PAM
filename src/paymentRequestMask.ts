// AB#ST-006, criterion 2 (NFR-SEC-07): a Payment Request ID shared outside the team is masked. The 8-digit database
// segment is hidden and the prefix and received date are kept, so the ID cannot be traced back to a request.
// Assumption: the masked form is "PA-********-YYYYMMDD". Only a well-formed ID is accepted; anything else is
// fully masked, so no part of an unexpected value is shown.
export function maskPaymentRequestId(paymentRequestId: string): string {
  const match = /^PA-\d{8}-(\d{8})$/.exec(paymentRequestId);
  return match ? `PA-********-${match[1]}` : 'PA-********-********';
}

// AB#ST-006, criterion 2: masks every Payment Request ID that appears inside a piece of text (for example a cell of
// an export that is shared outside the team). Text without an ID is returned unchanged.
export function maskPaymentRequestIdsInText(text: string): string {
  return text.replace(/PA-\d{8}-\d{8}/g, (id) => maskPaymentRequestId(id));
}

// AB#ST-006, criterion 1 (NFR-SEC-07): the personal data PAM stores. Only names, work emails and phone numbers of
// ACF staff and recipient contacts are kept. Social Security numbers and bank details are never stored.
export const STORED_CONTACT_PERSONAL_DATA: readonly string[] = ['name', 'workEmail', 'phoneNumber'];

// AB#ST-006, criterion 1: personal data categories that PAM must not store.
export const NOT_STORED_PERSONAL_DATA: readonly string[] = ['socialSecurityNumber', 'bankDetails'];
