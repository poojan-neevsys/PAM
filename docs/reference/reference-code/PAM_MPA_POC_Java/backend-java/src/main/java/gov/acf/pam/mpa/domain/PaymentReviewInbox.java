package gov.acf.pam.mpa.domain;

import jakarta.persistence.*;

/** GMPA_GRANT_PROGRAM_PAYMENT_REVIEW / UPV2 Payment Review Inbox — the routing table. */
@Entity
@Table(name = "payment_review_inbox")
public class PaymentReviewInbox {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;
    private String grantProgram = "";
    private String inboxAddress = "";
    /** R20.1 hotfix: inactive inboxes are skipped during routing. */
    private boolean active = true;

    public PaymentReviewInbox() {}
    public PaymentReviewInbox(String grantProgram, String inboxAddress, boolean active) {
        this.grantProgram = grantProgram; this.inboxAddress = inboxAddress; this.active = active;
    }
    public Integer getId() { return id; }
    public String getGrantProgram() { return grantProgram; }
    public String getInboxAddress() { return inboxAddress; }
    public boolean isActive() { return active; }
}
