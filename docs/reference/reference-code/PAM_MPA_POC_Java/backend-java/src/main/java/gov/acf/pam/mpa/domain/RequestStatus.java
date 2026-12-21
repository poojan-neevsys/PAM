package gov.acf.pam.mpa.domain;

/** Mirrors PAM R20 MPA (Managed Payment Approval) states. Names match the .NET POC so the React UI is unchanged. */
public enum RequestStatus {
    NeedsRouting,   // document number not matched to a Payment Review Inbox
    InReview,       // routed, awaiting a GMO/GMS decision
    Overdue,        // past 8 PM ET on the 3rd business day; Cancel only
    Approved,
    Rejected,
    ReturnOfFunds,  // recipient is returning funds; a PMS email is sent
    Cancelled
}
