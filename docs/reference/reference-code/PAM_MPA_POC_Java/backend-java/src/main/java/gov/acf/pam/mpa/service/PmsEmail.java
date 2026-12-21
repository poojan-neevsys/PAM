package gov.acf.pam.mpa.service;

import gov.acf.pam.mpa.domain.ReturnOfFundsOption;

/**
 * The exact PMS email wording for Return of Funds (final R20 wording, GC-3241, approved 11/10).
 * A Cancel sends NO email to PMS (confirmed behaviour).
 */
public final class PmsEmail {
    public static final String DO_NOT_REOPEN =
        "ACF will not reopen the document number. Please process funds as miscellaneous receipts.";
    public static final String REOPEN =
        "ACF will work to reopen the document number so the funds can be credited to the appropriate grant.";

    private PmsEmail() {}

    public static String forReturnOfFunds(ReturnOfFundsOption option) {
        return switch (option) {
            case DoNotReopen -> DO_NOT_REOPEN;
            case Reopen -> REOPEN;
        };
    }
}
