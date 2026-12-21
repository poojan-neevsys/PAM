package gov.acf.pam.mpa.domain;

import jakarta.persistence.*;
import java.time.Instant;

/** PAM_WF_PAYMENT_REQUEST_EVENT_HISTORY — audit trail. */
@Entity
@Table(name = "payment_request_event")
public class PaymentRequestEvent {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Integer id;
    @ManyToOne(fetch = FetchType.LAZY) @JoinColumn(name = "payment_request_id")
    private PaymentRequest paymentRequest;
    private String eventName = "";
    @Column(name = "event_user")   // "user" is a reserved word in PostgreSQL
    private String user;
    @Column(length = 2000)
    private String comment;
    private Instant timestamp = Instant.now();

    public Integer getId() { return id; }
    public PaymentRequest getPaymentRequest() { return paymentRequest; }
    public void setPaymentRequest(PaymentRequest v) { paymentRequest = v; }
    public String getEventName() { return eventName; }
    public void setEventName(String v) { eventName = v; }
    public String getUser() { return user; }
    public void setUser(String v) { user = v; }
    public String getComment() { return comment; }
    public void setComment(String v) { comment = v; }
    public Instant getTimestamp() { return timestamp; }
    public void setTimestamp(Instant v) { timestamp = v; }
}
