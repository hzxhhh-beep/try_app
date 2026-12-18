package cn.yanzhou.reader;

import java.time.*;

/** Recalculate by local calendar date, including after zone changes and DST. */
final class ReminderPlan {
    final boolean due;
    final long next;
    final String day;
    ReminderPlan(ZonedDateTime now, String time, String last, String skip) {
        LocalDate date=now.toLocalDate();
        day=date.toString();
        LocalTime clock=LocalTime.parse(time);
        ZonedDateTime today=date.atTime(clock).atZone(now.getZone());
        boolean eligible=!day.equals(last)&&!day.equals(skip);
        due=eligible&&!now.isBefore(today);
        ZonedDateTime upcoming=eligible&&!due?today:date.plusDays(1).atTime(clock).atZone(now.getZone());
        next=upcoming.toInstant().toEpochMilli();
    }
    static String skipOnSave(ZonedDateTime now,String time) {
        return now.toLocalTime().withSecond(0).withNano(0).isAfter(LocalTime.parse(time))
            ?now.toLocalDate().toString():"";
    }
}
