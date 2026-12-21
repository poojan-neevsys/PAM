package gov.acf.pam.mpa.service;

import java.time.*;

/**
 * R20 MPA timing: a request is due at 8 PM ET on the 3rd business day after it is received.
 * If received after 8 PM ET, the clock starts the next business day (effectively the 4th day).
 */
public final class BusinessDays {
    private static final ZoneId ET = ZoneId.of("America/New_York");
    private static final LocalTime CUTOFF = LocalTime.of(20, 0);

    private BusinessDays() {}

    public static Instant computeDue(Instant received) {
        ZonedDateTime etReceived = received.atZone(ET);
        LocalDate start = etReceived.toLocalDate();
        if (etReceived.toLocalTime().isAfter(CUTOFF)) {
            start = addBusinessDays(start, 1); // received after 8 PM ET -> start next business day
        }
        LocalDate dueDay = addBusinessDays(start, 3);
        return dueDay.atTime(CUTOFF).atZone(ET).toInstant(); // 8 PM ET, DST-aware
    }

    public static boolean isOverdue(Instant due) {
        return isOverdue(due, Instant.now());
    }

    public static boolean isOverdue(Instant due, Instant now) {
        return due != null && now.isAfter(due);
    }

    static LocalDate addBusinessDays(LocalDate d, int n) {
        while (n > 0) {
            d = d.plusDays(1);
            DayOfWeek w = d.getDayOfWeek();
            if (w != DayOfWeek.SATURDAY && w != DayOfWeek.SUNDAY) n--;
        }
        return d;
    }
}
