package site.bharatseo.bcreport;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;

import java.util.Calendar;
import java.util.TimeZone;

/**
 * Keeps the report alarm ringing until today's report is submitted.
 *
 * The sound lives in a foreground service, so closing the alarm screen, pressing Home or
 * swiping the app away does not stop it. It goes quiet only while the alarm screen itself
 * is showing (that screen plays the spoken message) and for a short grace period while the
 * BC is inside the app filling the report. It stops when the web app reports the
 * submission, when the server says no ring is needed, or at the end of the day.
 */
public class AlarmService extends Service {
    private static final String CHANNEL = "bc_alarm_sticky_v1";
    private static final int NID = 7002;
    private static final String ACTION_STOP = "site.bharatseo.bcreport.ALARM_STOP";
    /** Time the BC may spend inside the app (in total, per alarm) before it rings there too. */
    private static final long FILL_GRACE_MS = 5 * 60_000L;
    private static final long CHECK_MS = 60_000L;
    private static final long TICK_MS = 1_000L;
    /** BC left the alarm screen (Home / recent apps): bring it back after this long. */
    private static final long REOPEN_MS = 15_000L;

    // Set by the activities on the main thread; read by the service tick on the main thread.
    static boolean ringScreenVisible;
    static boolean appVisible;
    private static boolean running;
    /** "alarm" or "call" – which screen to bring back. */
    static String mode = "alarm";

    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private long graceUsedMs;
    private long lastTick;
    private long lastCheck;
    private int savedVolume = -1;
    private long leftAt;

    /** Returns false if Android did not allow starting the service (caller falls back to the old ring). */
    static boolean start(Context c) {
        return start(c, "alarm");
    }

    static boolean start(Context c, String m) {
        mode = "call".equals(m) ? "call" : "alarm";
        try {
            Intent i = new Intent(c, AlarmService.class);
            if (Build.VERSION.SDK_INT >= 26) {
                c.startForegroundService(i);
            } else {
                c.startService(i);
            }
            return true;
        } catch (RuntimeException e) {
            return false; // e.g. ForegroundServiceStartNotAllowedException
        }
    }

    static void stop(Context c) {
        if (!running) {
            return;
        }
        try {
            c.startService(new Intent(c, AlarmService.class).setAction(ACTION_STOP));
        } catch (RuntimeException e) {
            c.stopService(new Intent(c, AlarmService.class));
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        Notification n = notification();
        if (Build.VERSION.SDK_INT >= 29) {
            startForeground(NID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NID, n);
        }
        if (Prefs.reportDoneToday(this) || !Prefs.alarmEnabled(this) || Prefs.token(this).isEmpty()) {
            stopSelf();
            return START_NOT_STICKY;
        }
        if (!running) {
            running = true;
            graceUsedMs = 0;
            lastTick = System.currentTimeMillis();
            lastCheck = lastTick;
            vibrator = getSystemService(Vibrator.class);
            PowerManager pm = getSystemService(PowerManager.class);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "bcreport:alarm");
                wakeLock.acquire(Math.max(60_000L, endOfDay() - System.currentTimeMillis()));
            }
            raiseVolume();
            handler.post(this::tick);
        }
        // Killed by the system while ringing? Come back.
        return START_STICKY;
    }

    private void tick() {
        if (!running) {
            return;
        }
        long now = System.currentTimeMillis();
        if (Prefs.reportDoneToday(this) || now >= endOfDay()) {
            stopSelf();
            return;
        }
        if (appVisible && !ringScreenVisible) {
            graceUsedMs += now - lastTick;
        }
        lastTick = now;
        // The ring notification plays its own sound until the ring screen opens, so stay quiet meanwhile.
        boolean inGrace = appVisible && graceUsedMs < FILL_GRACE_MS;
        boolean quiet = ringScreenVisible || Ringer.isShowing(this) || inGrace;
        // Left the screen without filling the report: put it back in front.
        if (ringScreenVisible || inGrace) {
            leftAt = 0;
        } else if (leftAt == 0) {
            leftAt = now;
        } else if (now - leftAt >= REOPEN_MS) {
            leftAt = now;
            if (!Guard.openRingScreen(this, mode)) {
                Ringer.ring(this, mode); // no overlay permission: full-screen notification instead
            }
        }
        if (quiet) {
            silence();
        } else {
            sound();
        }
        if (now - lastCheck >= CHECK_MS) {
            lastCheck = now;
            checkServer();
        }
        handler.postDelayed(this::tick, TICK_MS);
    }

    private void checkServer() {
        final Context c = getApplicationContext();
        new Thread(() -> {
            Boolean ring = Api.shouldRing(c);
            // No internet keeps it ringing: better a late stop than a missed report.
            if (Boolean.FALSE.equals(ring)) {
                handler.post(() -> {
                    AlarmScheduler.cancelRepeat(c);
                    Ringer.stopActive(c);
                    stopSelf();
                });
            }
        }).start();
    }

    private void sound() {
        if (player == null) {
            try {
                player = new MediaPlayer();
                player.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_ALARM)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
                player.setDataSource(this, Ringer.uri(RingtoneManager.TYPE_ALARM));
                player.setLooping(true);
                player.prepare();
                player.start();
            } catch (Exception e) {
                releasePlayer();
            }
            if (vibrator != null && vibrator.hasVibrator()) {
                vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0, 1000, 500}, 0));
            }
        }
    }

    private void silence() {
        if (player != null) {
            releasePlayer();
            if (vibrator != null) {
                vibrator.cancel();
            }
        }
    }

    private void releasePlayer() {
        if (player != null) {
            try {
                player.stop();
            } catch (Exception ignored) {
            }
            player.release();
            player = null;
        }
    }

    /** A BC who turned the alarm volume down would never hear it; bring it to 80% while ringing. */
    private void raiseVolume() {
        AudioManager am = getSystemService(AudioManager.class);
        if (am == null) {
            return;
        }
        int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
        int cur = am.getStreamVolume(AudioManager.STREAM_ALARM);
        int want = Math.max(1, Math.round(max * 0.8f));
        if (cur < want) {
            savedVolume = cur;
            try {
                am.setStreamVolume(AudioManager.STREAM_ALARM, want, 0);
            } catch (SecurityException ignored) {
                savedVolume = -1; // Do Not Disturb policy can block this
            }
        }
    }

    private void restoreVolume() {
        AudioManager am = getSystemService(AudioManager.class);
        if (am != null && savedVolume >= 0) {
            try {
                am.setStreamVolume(AudioManager.STREAM_ALARM, savedVolume, 0);
            } catch (SecurityException ignored) {
            }
        }
        savedVolume = -1;
    }

    /** 23:59 today, India time: never ring into the next day even when offline. */
    private static long endOfDay() {
        Calendar cal = Calendar.getInstance(TimeZone.getTimeZone("Asia/Kolkata"));
        cal.set(Calendar.HOUR_OF_DAY, 23);
        cal.set(Calendar.MINUTE, 59);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }

    private Notification notification() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null && nm.getNotificationChannel(CHANNEL) == null) {
            NotificationChannel ch = new NotificationChannel(CHANNEL, "Report alarm (until submitted)", NotificationManager.IMPORTANCE_HIGH);
            ch.setSound(null, null); // the service plays the sound itself
            ch.enableVibration(false);
            ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            nm.createNotificationChannel(ch);
        }
        PendingIntent ring = PendingIntent.getActivity(this, 203,
                new Intent(this, RingActivity.class).putExtra("mode", "alarm")
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        PendingIntent report = PendingIntent.getActivity(this, 204,
                new Intent(this, MainActivity.class).putExtra("hash", "home")
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_lock_idle_alarm)
                .setContentTitle("⏰ Aaj ki report abhi baaki hai")
                .setContentText("Report bharne tak alarm band nahi hoga")
                .setCategory(Notification.CATEGORY_ALARM)
                .setFullScreenIntent(ring, true)
                .setContentIntent(report)
                .addAction(new Notification.Action.Builder(null, "Report bharein", report).build())
                .setOngoing(true)
                .build();
    }

    @Override
    public void onDestroy() {
        running = false;
        handler.removeCallbacksAndMessages(null);
        releasePlayer();
        if (vibrator != null) {
            vibrator.cancel();
        }
        restoreVolume();
        if (wakeLock != null && wakeLock.isHeld()) {
            wakeLock.release();
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
