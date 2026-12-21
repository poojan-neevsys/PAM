package gov.acf.pam.mpa.repo;

import gov.acf.pam.mpa.domain.PmsGrantSummary;
import org.springframework.data.jpa.repository.JpaRepository;

public interface PmsGrantSummaryRepository extends JpaRepository<PmsGrantSummary, String> {}
