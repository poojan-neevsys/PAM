package gov.acf.pam.mpa.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record PaymentRequestDetail(
    Integer id, String requestId, String status, BigDecimal amount, String requestReason,
    String docNumber, String fain, String grantPk, String subaccount, String recipientUei,
    String grantProgram, String assignedInbox,
    Instant receivedTs, Instant dueTs, boolean overdue,
    String decisionUser, Instant decisionTs, String decisionDetail,
    List<EventDto> history) {}
