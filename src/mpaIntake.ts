// Re-exports the modules in src/mpaIntake/ under their original names, so existing imports keep working.

export { MpaIntakeSettings, readMpaIntakeSettings, MpaInboundAttachment, MpaInboundEmail, MpaIntakeOutcome, MpaIntakeResult, ensureMpaIntakeSchema } from './mpaIntake/schema';
export { storeRequestedAmount, storeRequestDetails, withRequestChanges, recordPaymentRequestReply, PaymentRequestAttachment, readPaymentRequestAttachments } from './mpaIntake/requests';
export { MAX_PAYMENT_REQUEST_DATABASE_ID, formatPaymentRequestId } from './mpaIntake/routingEmails';
export { extractAddress, senderDomain, isAddressedToIntake, decideMpaIntake, receiveMpaEmail, MpaIntakeMessage } from './mpaIntake/receive';
export { parseMpaIntakeMessage, matchGrantFound, MPA_REQUEST_REASONS, readMpaRequestReasons, ParsedMpaEmailDetails, htmlBodyToText, parseMpaEmailDetails, parseMpaRoutingDetails, MpaRequestDetails, parseMpaRequestDetails } from './mpaIntake/parse';
export { processMpaIntakeMessage } from './mpaIntake/process';
export { rerouteMpaPaymentRequest } from './mpaIntake/reroute';

// AB#ST-006, criterion 2: maskPaymentRequestId lives in paymentRequestMask.ts and is re-exported here for existing callers.
export { maskPaymentRequestId } from './paymentRequestMask';
