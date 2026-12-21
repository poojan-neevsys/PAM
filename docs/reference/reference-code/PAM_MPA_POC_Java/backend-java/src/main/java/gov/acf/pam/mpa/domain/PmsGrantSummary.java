package gov.acf.pam.mpa.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;

/** Minimal PMS summary used to resolve a document number -> grant/program. */
@Entity
@Table(name = "pms_grant_summary")
public class PmsGrantSummary {
    @Id
    private String documentNumber;
    private String fain;
    private String grantPk;
    private String recipientUei;
    private String grantProgram;
    private BigDecimal totalAuthorized;
    private BigDecimal totalDisbursed;

    public PmsGrantSummary() {}
    public PmsGrantSummary(String doc, String fain, String grantPk, String uei, String program,
                           BigDecimal authorized, BigDecimal disbursed) {
        this.documentNumber = doc; this.fain = fain; this.grantPk = grantPk; this.recipientUei = uei;
        this.grantProgram = program; this.totalAuthorized = authorized; this.totalDisbursed = disbursed;
    }
    public String getDocumentNumber() { return documentNumber; }
    public String getFain() { return fain; }
    public String getGrantPk() { return grantPk; }
    public String getRecipientUei() { return recipientUei; }
    public String getGrantProgram() { return grantProgram; }
}
