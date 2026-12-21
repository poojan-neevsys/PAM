package gov.acf.pam.mpa.repo;

import gov.acf.pam.mpa.domain.PaymentRequest;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface PaymentRequestRepository extends JpaRepository<PaymentRequest, Integer> {
    List<PaymentRequest> findAllByOrderByReceivedTsDesc();

    @EntityGraph(attributePaths = "history")
    Optional<PaymentRequest> findWithHistoryById(Integer id);
}
