package gov.acf.pam.mpa.dto;

import java.math.BigDecimal;

public record IngestDto(String documentNumber, BigDecimal amount, String reason, String subaccount) {}
