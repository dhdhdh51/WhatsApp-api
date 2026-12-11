package site.bharatseo.bcreport;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import java.util.Calendar;
import java.util.TimeZone;

/** Schedules the daily call (default 17:00) and alarm (default 17:30) on the phone itself – exact, no internet needed. */
final class AlarmScheduler {
    static final String ACTION_RING = "site.bharatseo.bcreport.RING";

    private AlarmScheduler() {
    }

    static void scheduleAll(Context c) {
        schedule(c, "call", Prefs.callTime(c), 101);
        schedule(c, "alarm", Prefs.alarmTime(c), 102);
    }

    static final int RC_REPEAT_CALL = 103;
    static final int RC_REPEAT_ALARM = 104;
    static final int REPEAT_MIN = 10;

    private static int repeatCode(String mode) {
        return "call".equals(mode) ? RC_REPEAT_CALL : RC_REPEAT_ALARM;
    }

    private static PendingIntent repeatIntent(Context c, String mode) {
        Intent i = new Intent(c, AlarmReceiver.class).setAction(ACTION_RING).putExtra("mode", mode).putExtra("repeat", true);
        return PendingIntent.getBroadcast(c, repeatCode(mode), i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Ring a call/alarm again in REPEAT_MIN minutes until the report is submitted (or cutoff). */
    static void scheduleRepeat(Context c, String mode) {
        scheduleRepeatIn(c, mode, REPEAT_MIN * 60_000L);
    }

    /**
     * After a reboot the pending alarm is gone. If today's alarm time has passed and the
     * report is still due, ring again a minute later (Android 15 forbids starting the alarm
     * service straight from the boot broadcast, but allows it from an exact alarm).
     */
    static void resumeAfterBoot(Context c) {
        if (!Prefs.alarmEnabled(c) || Prefs.token(c).isEmpty() || Prefs.reportDoneToday(c)) {
            return;
        }
        String hhmm = Prefs.alarmTime(c);
        if (hhmm == null || !hhmm.matches("\\d{1,2}:\\d{2}")) {
            return;
        }
        String[] t = hhmm.split(":");
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"));
        int nowMin = cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
        int alarmMin = Integer.parseInt(t[0]) * 60 + Integer.parseInt(t[1]);
        if (nowMin >= alarmMin && nowMin < 23 * 60 + 59) {
            scheduleRepeatIn(c, "alarm", 60_000L);
        }
    }

    private static void scheduleRepeatIn(Context c, String mode, long delayMs) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null || Prefs.token(c).isEmpty()) {
            return;
        }
        long at = System.currentTimeMillis() + delayMs;
        int rc = repeatCode(mode);
        if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) {
            PendingIntent show = PendingIntent.getActivity(c, rc, new Intent(c, MainActivity.class),
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), repeatIntent(c, mode));
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, repeatIntent(c, mode));
        }
    }

    static void cancelRepeat(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am != null) {
            am.cancel(repeatIntent(c, "call"));
            am.cancel(repeatIntent(c, "alarm"));
        }
    }

    private static PendingIntent pending(Context c, String mode, int rc) {
        Intent i = new Intent(c, AlarmReceiver.class).setAction(ACTION_RING).putExtra("mode", mode);
        return PendingIntent.getBroadcast(c, rc, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void schedule(Context c, String mode, String hhmm, int rc) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) {
            return;
        }
        PendingIntent p = pending(c, mode, rc);
        am.cancel(p);
        if (!Prefs.alarmEnabled(c) || Prefs.token(c).isEmpty() || hhmm == null || !hhmm.matches("\\d{1,2}:\\d{2}")) {
            return;
        }
        String[] t = hhmm.split(":");
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"));
        cal.set(Calendar.HOUR_OF_DAY, Integer.parseInt(t[0]));
        cal.set(Calendar.MINUTE, Integer.parseInt(t[1]));
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= System.currentTimeMillis() + 1000) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }
        long at = cal.getTimeInMillis();
        boolean exact = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
        if (exact) {
            PendingIntent show = PendingIntent.getActivity(c, rc, new Intent(c, MainActivity.class),
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), p);
        } else {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, p);
        }
    }
}
