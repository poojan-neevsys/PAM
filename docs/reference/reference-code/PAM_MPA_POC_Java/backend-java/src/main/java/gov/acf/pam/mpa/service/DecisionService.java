package gov.acf.pam.mpa.service;

import gov.acf.pam.mpa.domain.*;
import gov.acf.pam.mpa.repo.PaymentRequestRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.util.EnumSet;

@Service
public class DecisionService {
    public record DecisionInput(DecisionType type, String user, ReturnOfFundsOption returnOption, String note) {}

    private static final EnumSet<RequestStatus> DECIDED = EnumSet.of(
        RequestStatus.Approved, RequestStatus.Rejected, RequestStatus.Cancelled, RequestStatus.ReturnOfFunds);

    private final PaymentRequestRepository repo;
    private final EmailSender email;

    public DecisionService(PaymentRequestRepository repo, EmailSender email) {
        this.repo = repo; this.email = email;
    }

    @Transactional
    public PaymentRequest decide(PaymentRequest req, DecisionInput in) {
        // R20 rule: once overdue, only Cancel is allowed.
        req.setStatus(reconcileStatus(req));
        if (req.getStatus() == RequestStatus.Overdue && in.type() != DecisionType.Cancel)
            throw new IllegalStateException("Request is overdue — only Cancel is allowed.");
        if (DECIDED.contains(req.getStatus()))
            throw new IllegalStateException("Request already decided (" + req.getStatus() + ").");

        req.setDecisionUser(in.user());
        req.setDecisionTs(Instant.now());
        req.setDecisionDetail(in.note());

        switch (in.type()) {
            case Approve -> {
                req.setStatus(RequestStatus.Approved);
                req.addEvent("Approved", in.user(), in.note());
            }
            case Reject -> {
                req.setStatus(RequestStatus.Rejected);
                req.addEvent("Rejected", in.user(), in.note());
            }
            case Cancel -> {
                req.setStatus(RequestStatus.Cancelled);
                req.addEvent("Cancelled", in.user(), in.note());
                // No PMS email is sent on cancel.
            }
            case ReturnOfFunds -> {
                if (in.returnOption() == null)
                    throw new IllegalStateException("Return of Funds requires a processing option.");
                req.setStatus(RequestStatus.ReturnOfFunds);
                String body = PmsEmail.forReturnOfFunds(in.returnOption());
                req.setDecisionDetail(in.returnOption() + ": " + body);
                req.addEvent("Return of Funds", in.user(), body);
                email.send(req.getAssignedEmails() != null ? req.getAssignedEmails() : "pms@example.gov",
                           "Return of Funds — " + req.getGrantDocNumber(), body);
            }
        }
        return repo.save(req);
    }

    /** Recompute Overdue from the due time each time we touch the request. */
    public static RequestStatus reconcileStatus(PaymentRequest req) {
        if (req.getStatus() == RequestStatus.InReview && BusinessDays.isOverdue(req.getDueTs()))
            return RequestStatus.Overdue;
        return req.getStatus();
    }
}
