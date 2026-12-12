// ST-017 (FR-MPA-08, N-04): this stdin entry point is retired. It accepted a decision user from the input document,
// which is not an authenticated actor. Decisions are recorded only through the signed-in route in server.ts
// (POST /payment-requests/<Request ID>/decision), which passes the authenticated user to recordPaymentRequestDecision.
export {};
