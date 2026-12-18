package cn.yanzhou.reader;
import java.time.*;
public final class ReminderPlanTest {
    public static void main(String[] args) {
        ZonedDateTime now=ZonedDateTime.parse("2026-12-18T08:01:15+08:00[Asia/Shanghai]");
        ReminderPlan late=new ReminderPlan(now,"08:00","","");
        assert late.due;
        assert late.next==now.plusDays(1).with(LocalTime.of(8,0)).toInstant().toEpochMilli();
        assert !new ReminderPlan(now,"08:00","2026-12-18","").due;
        assert !new ReminderPlan(now,"08:00","",ReminderPlan.skipOnSave(now,"08:00")).due;
        assert new ReminderPlan(now,"08:01","",ReminderPlan.skipOnSave(now,"08:01")).due;
        assert !new ReminderPlan(now,"08:02","","").due;
        assert new ReminderPlan(now.plusDays(1),"08:01","2026-12-18","2026-12-18").due;
        ZonedDateTime dst=ZonedDateTime.parse("2026-03-07T09:00:00-05:00[America/New_York]");
        assert new ReminderPlan(dst,"08:00","","").next==dst.plusHours(22).toInstant().toEpochMilli();
        System.out.println("PASS reminder calendar, same-minute save, missed alarm, duplicate guard, DST");
    }
}
