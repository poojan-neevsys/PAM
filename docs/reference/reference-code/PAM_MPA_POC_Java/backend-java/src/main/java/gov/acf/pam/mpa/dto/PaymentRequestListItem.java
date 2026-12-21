package gov.acf.pam.mpa.dto;

import java.math.BigDecimal;
import java.time.Instant;

/** Same JSON shape as the .NET POC, so the React frontend works unchanged. */
public record PaymentRequestListItem(
    Integer id, String requestId, String status, BigDecimal amount,
    String docNumber, String fain, String grantProgram, String assignedInbox,
    Instant receivedTs, Instant dueTs, boolean overdue) {}
