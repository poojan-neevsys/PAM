package gov.acf.pam.mpa.service;

import org.junit.jupiter.api.Test;
import java.time.*;
import static org.junit.jupiter.api.Assertions.*;

/** Checks the R20 due-time rule with the examples from the R20 release notes. */
class BusinessDaysTest {
    private static final ZoneId ET = ZoneId.of("America/New_York");

    private static Instant et(int y, int m, int d, int h, int min) {
        return LocalDateTime.of(y, m, d, h, min).atZone(ET).toInstant();
    }

    @Test
    void receivedBefore8pmIsDueOn3rdBusinessDay() {
        // Received Thursday 11/19 at 5:00 PM ET -> due Tuesday 11/24 at 8:00 PM ET
        assertEquals(et(2026, 11, 24, 20, 0), BusinessDays.computeDue(et(2026, 11, 19, 17, 0)));
    }

    @Test
    void receivedAfter8pmIsDueOn4thBusinessDay() {
        // Received Thursday 11/19 at 9:00 PM ET -> due Wednesday 11/25 at 8:00 PM ET
        assertEquals(et(2026, 11, 25, 20, 0), BusinessDays.computeDue(et(2026, 11, 19, 21, 0)));
    }

    @Test
    void overdueOnlyAfterDueTime() {
        Instant due = et(2026, 11, 24, 20, 0);
        assertFalse(BusinessDays.isOverdue(due, due.minusSeconds(60)));
        assertTrue(BusinessDays.isOverdue(due, due.plusSeconds(60)));
    }
}
