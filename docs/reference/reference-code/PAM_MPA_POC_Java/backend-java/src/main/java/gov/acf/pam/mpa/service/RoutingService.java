package gov.acf.pam.mpa.service;

import gov.acf.pam.mpa.domain.PaymentRequest;
import gov.acf.pam.mpa.domain.PaymentReviewInbox;
import gov.acf.pam.mpa.domain.PmsGrantSummary;
import gov.acf.pam.mpa.repo.PaymentReviewInboxRepository;
import gov.acf.pam.mpa.repo.PmsGrantSummaryRepository;
import org.springframework.stereotype.Service;
import java.util.Optional;

/**
 * Replicates PAM routing: document number -> PMS summary -> grant program -> Payment Review Inbox.
 * If the document number is not found, the request stays in "Needs Routing" (the real 2701IASOSR behaviour).
 * R20.1 hotfix: inactive Payment Review Inboxes are never used.
 */
@Service
public class RoutingService {
    public record RoutingResult(boolean routed, String grantProgram, String inboxAddress, String reason) {}

    private final PmsGrantSummaryRepository pms;
    private final PaymentReviewInboxRepository inboxes;

    public RoutingService(PmsGrantSummaryRepository pms, PaymentReviewInboxRepository inboxes) {
        this.pms = pms; this.inboxes = inboxes;
    }

    public RoutingResult route(PaymentRequest req) {
        String doc = req.getGrantDocNumber();
        if (doc == null || doc.isBlank())
            return new RoutingResult(false, null, null, "No document number on the request.");

        Optional<PmsGrantSummary> found = pms.findById(doc);
        if (found.isEmpty())
            return new RoutingResult(false, null, null,
                "Document number " + doc + " not found in PMS data — cannot resolve grant program.");

        PmsGrantSummary s = found.get();
        // enrich the request from the matched grant
        req.setGrantPk(s.getGrantPk());
        req.setGrantFain(s.getFain());
        req.setRecipientUei(s.getRecipientUei());
        req.setGrantProgram(s.getGrantProgram());

        if (s.getGrantProgram() == null || s.getGrantProgram().isBlank())
            return new RoutingResult(false, null, null, "Grant has no grant program mapped.");

        Optional<PaymentReviewInbox> inbox = inboxes.findFirstByGrantProgramAndActiveTrue(s.getGrantProgram());
        if (inbox.isEmpty())
            return new RoutingResult(false, s.getGrantProgram(), null,
                "No active Payment Review Inbox configured for program " + s.getGrantProgram() + ".");

        return new RoutingResult(true, s.getGrantProgram(), inbox.get().getInboxAddress(), "Routed.");
    }
}
