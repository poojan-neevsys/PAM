package gov.acf.pam.mpa;

import gov.acf.pam.mpa.domain.EmailTemplate;
import gov.acf.pam.mpa.domain.PaymentReviewInbox;
import gov.acf.pam.mpa.domain.PmsGrantSummary;
import gov.acf.pam.mpa.repo.EmailTemplateRepository;
import gov.acf.pam.mpa.repo.PaymentReviewInboxRepository;
import gov.acf.pam.mpa.repo.PmsGrantSummaryRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import java.math.BigDecimal;
import java.util.List;

/** Synthetic data only — fake document numbers, grants, programs. No production records. */
@Component
public class SeedData implements CommandLineRunner {
    private final PaymentReviewInboxRepository inboxes;
    private final PmsGrantSummaryRepository pms;
    private final EmailTemplateRepository templates;

    public SeedData(PaymentReviewInboxRepository inboxes, PmsGrantSummaryRepository pms, EmailTemplateRepository templates) {
        this.inboxes = inboxes; this.pms = pms; this.templates = templates;
    }

    @Override
    public void run(String... args) {
        if (inboxes.count() > 0) return;

        inboxes.saveAll(List.of(
            // Inactive inbox for the same program: routing must skip it (R20.1 hotfix behaviour).
            new PaymentReviewInbox("Head Start", "old-headstart-payments@example.gov", false),
            new PaymentReviewInbox("Head Start", "headstart-payments@example.gov", true),
            new PaymentReviewInbox("Child Care", "childcare-payments@example.gov", true),
            new PaymentReviewInbox("Community Strengthening", "community-payments@example.gov", true)));

        pms.saveAll(List.of(
            new PmsGrantSummary("2501HSXX01", "90HS0001", "G-0001", "ABC123DEF456", "Head Start", new BigDecimal("500000"), new BigDecimal("120000")),
            new PmsGrantSummary("2501CCXX02", "90CC0002", "G-0002", "GHI789JKL012", "Child Care", new BigDecimal("250000"), new BigDecimal("90000")),
            new PmsGrantSummary("2501CSXX03", "90CS0003", "G-0003", "MNO345PQR678", "Community Strengthening", new BigDecimal("180000"), new BigDecimal("180000"))
            // NOTE: document number "2701IASOSR" is intentionally absent -> demonstrates the Needs-Routing path.
        ));

        templates.save(new EmailTemplate("ReturnOfFunds", "Return of Funds — {docNumber}", "{wording}"));
    }
}
