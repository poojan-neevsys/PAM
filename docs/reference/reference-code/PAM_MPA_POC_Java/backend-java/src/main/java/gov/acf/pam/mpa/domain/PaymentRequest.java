package gov.acf.pam.mpa.domain;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/** PAM_WF_PAYMENT_REQUEST — the core MPA workflow record. */
@Entity
@Table(name = "payment_request")
public class PaymentRequest {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;
    private String requestId;
    @Enumerated(EnumType.STRING)
    private RequestStatus status = RequestStatus.NeedsRouting;
    private String requestReason;
    private BigDecimal requestAmount;

    // Grant identifiers (from the inbound request / PMS lookup).
    private String grantPk;
    private String grantFain;
    private String grantDocNumber;
    private String grantSubaccountNumber;
    private String recipientUei;

    // Routing outcome.
    private String assignedEmails;   // the Payment Review Inbox this routed to
    private String grantProgram;

    // Timing — R20 rule: due 8 PM ET on the 3rd business day.
    private Instant receivedTs;
    private Instant dueTs;

    // Decision.
    private Integer emailIdReceived;
    private Integer emailIdDecision;
    private String decisionKey;
    private String decisionUser;
    @Column(length = 2000)
    private String decisionDetail;
    private Instant decisionTs;

    @OneToMany(mappedBy = "paymentRequest", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @OrderBy("timestamp ASC")
    private List<PaymentRequestEvent> history = new ArrayList<>();

    public void addEvent(String name, String user, String comment) {
        PaymentRequestEvent e = new PaymentRequestEvent();
        e.setEventName(name); e.setUser(user); e.setComment(comment); e.setTimestamp(Instant.now());
        e.setPaymentRequest(this);
        history.add(e);
    }

    public Integer getId() { return id; }
    public String getRequestId() { return requestId; }
    public void setRequestId(String v) { requestId = v; }
    public RequestStatus getStatus() { return status; }
    public void setStatus(RequestStatus v) { status = v; }
    public String getRequestReason() { return requestReason; }
    public void setRequestReason(String v) { requestReason = v; }
    public BigDecimal getRequestAmount() { return requestAmount; }
    public void setRequestAmount(BigDecimal v) { requestAmount = v; }
    public String getGrantPk() { return grantPk; }
    public void setGrantPk(String v) { grantPk = v; }
    public String getGrantFain() { return grantFain; }
    public void setGrantFain(String v) { grantFain = v; }
    public String getGrantDocNumber() { return grantDocNumber; }
    public void setGrantDocNumber(String v) { grantDocNumber = v; }
    public String getGrantSubaccountNumber() { return grantSubaccountNumber; }
    public void setGrantSubaccountNumber(String v) { grantSubaccountNumber = v; }
    public String getRecipientUei() { return recipientUei; }
    public void setRecipientUei(String v) { recipientUei = v; }
    public String getAssignedEmails() { return assignedEmails; }
    public void setAssignedEmails(String v) { assignedEmails = v; }
    public String getGrantProgram() { return grantProgram; }
    public void setGrantProgram(String v) { grantProgram = v; }
    public Instant getReceivedTs() { return receivedTs; }
    public void setReceivedTs(Instant v) { receivedTs = v; }
    public Instant getDueTs() { return dueTs; }
    public void setDueTs(Instant v) { dueTs = v; }
    public String getDecisionUser() { return decisionUser; }
    public void setDecisionUser(String v) { decisionUser = v; }
    public String getDecisionDetail() { return decisionDetail; }
    public void setDecisionDetail(String v) { decisionDetail = v; }
    public Instant getDecisionTs() { return decisionTs; }
    public void setDecisionTs(Instant v) { decisionTs = v; }
    public List<PaymentRequestEvent> getHistory() { return history; }
}
