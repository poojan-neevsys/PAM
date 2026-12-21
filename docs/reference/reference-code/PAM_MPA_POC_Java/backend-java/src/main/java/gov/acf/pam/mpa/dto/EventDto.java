package gov.acf.pam.mpa.dto;

import java.time.Instant;

public record EventDto(String eventName, String user, String comment, Instant timestamp) {}
