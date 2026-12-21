package gov.acf.pam.mpa.repo;

import gov.acf.pam.mpa.domain.EmailTemplate;
import org.springframework.data.jpa.repository.JpaRepository;

public interface EmailTemplateRepository extends JpaRepository<EmailTemplate, Integer> {}
