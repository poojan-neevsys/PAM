package gov.acf.pam.mpa.domain;

/** The decision a GMO/GMS can record on a payment request. */
public enum DecisionType {
    Approve, Reject, ReturnOfFunds, Cancel;

    /** Case-insensitive parse, like Enum.TryParse(..., ignoreCase: true) in the .NET POC. */
    public static DecisionType parse(String s) {
        if (s == null) return null;
        for (DecisionType t : values()) if (t.name().equalsIgnoreCase(s.trim())) return t;
        return null;
    }
}
