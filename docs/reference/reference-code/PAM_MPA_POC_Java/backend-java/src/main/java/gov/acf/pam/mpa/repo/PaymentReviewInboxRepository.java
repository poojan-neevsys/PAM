package gov.acf.pam.mpa.repo;

import gov.acf.pam.mpa.domain.PaymentReviewInbox;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

public interface PaymentReviewInboxRepository extends JpaRepository<PaymentReviewInbox, Integer> {
    /** R20.1: only active inboxes are eligible for routing. */
    Optional<PaymentReviewInbox> findFirstByGrantProgramAndActiveTrue(String grantProgram);
}
