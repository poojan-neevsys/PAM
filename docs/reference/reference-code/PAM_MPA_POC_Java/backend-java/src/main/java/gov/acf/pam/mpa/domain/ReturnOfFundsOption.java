package gov.acf.pam.mpa.domain;

/** Return-of-Funds processing options. Email text is the final R20 wording (GC-3241, approved 11/10). */
public enum ReturnOfFundsOption {
    DoNotReopen, // "ACF will not reopen the document number. Please process funds as miscellaneous receipts."
    Reopen;      // "ACF will work to reopen the document number so the funds can be credited to the appropriate grant."

    public static ReturnOfFundsOption parse(String s) {
        if (s == null) return null;
        for (ReturnOfFundsOption o : values()) if (o.name().equalsIgnoreCase(s.trim())) return o;
        return null;
    }
}
