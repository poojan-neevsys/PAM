package gov.acf.pam.mpa.service;

import gov.acf.pam.mpa.domain.PaymentRequest;
import gov.acf.pam.mpa.domain.RequestStatus;
import gov.acf.pam.mpa.repo.PaymentRequestRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.concurrent.ThreadLocalRandom;

/**
 * Turns an inbound payment request (in PAM, a parsed PMS email) into a PaymentRequest, then routes it.
 * In production an inbox poller calls this; here an API endpoint does.
 */
@Service
public class IngestService {
    public record InboundRequest(String documentNumber, BigDecimal amount, String reason, String subaccount) {}

    private static final DateTimeFormatter YMD = DateTimeFormatter.ofPattern("yyyyMMdd").withZone(ZoneOffset.UTC);
    private final PaymentRequestRepository repo;
    private final RoutingService routing;

    public IngestService(PaymentRequestRepository repo, RoutingService routing) {
        this.repo = repo; this.routing = routing;
    }

    @Transactional
    public PaymentRequest ingest(InboundRequest in) {
        Instant now = Instant.now();
        PaymentRequest req = new PaymentRequest();
        req.setRequestId("PR-" + YMD.format(now) + "-" + ThreadLocalRandom.current().nextInt(1000, 10000));
        req.setGrantDocNumber(in.documentNumber());
        req.setGrantSubaccountNumber(in.subaccount());
        req.setRequestAmount(in.amount());
        req.setRequestReason(in.reason());
        req.setReceivedTs(now);
        req.setDueTs(BusinessDays.computeDue(now));
        req.setStatus(RequestStatus.NeedsRouting);

        RoutingService.RoutingResult r = routing.route(req);
        if (r.routed()) {
            req.setAssignedEmails(r.inboxAddress());
            req.setStatus(RequestStatus.InReview);
            req.addEvent("Routed", "System", "Routed to " + r.inboxAddress() + " (" + r.grantProgram() + ").");
        } else {
            req.addEvent("Needs Routing", "System", r.reason());
        }
        return repo.save(req);
    }
}
