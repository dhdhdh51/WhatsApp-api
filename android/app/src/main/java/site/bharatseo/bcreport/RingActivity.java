package site.bharatseo.bcreport;

import android.app.Activity;
import android.content.Intent;
import android.content.BroadcastReceiver;
import android.content.IntentFilter;
import android.graphics.Color;
import android.graphics.Typeface;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.io.File;
import java.util.Locale;

/**
 * "Incoming call" screen (call mode: ring until Accept, then the recorded message plays)
 * or alarm screen (alarm mode: the message repeats until today's report is submitted).
 */
public class RingActivity extends Activity {

    private static final AudioAttributes LOUD = new AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build();

    private final Handler handler = new Handler(Looper.getMainLooper());
    private Ringtone tone;
    private MediaPlayer player;
    private MediaPlayer ringPlayer;
    private TextToSpeech tts;
    private Vibrator vibrator;
    private boolean alarm;
    private boolean finished;
    private LinearLayout buttons;
    private TextView status;
    private boolean reportReceiverRegistered;
    private final BroadcastReceiver reportDoneReceiver = new BroadcastReceiver() {
        @Override public void onReceive(android.content.Context context, Intent intent) {
            if (Ringer.ACTION_REPORT_DONE.equals(intent.getAction())) {
                AlarmScheduler.cancelRepeat(getApplicationContext());
                done();
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= 27) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        Ringer.cancel(this); // stop the notification sound, this screen takes over
        alarm = !"call".equals(getIntent().getStringExtra("mode"));
        vibrator = getSystemService(Vibrator.class);

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor(alarm ? "#8A3B0B" : "#0B8A5A"));
        root.setPadding(48, 96, 48, 96);

        TextView icon = text(alarm ? "ALARM" : "CALL", 30, true);
        TextView title = text("BC Report", 30, true);
        TextView sub = text(alarm ? "Aaj ki report abhi baaki hai!" : "BC Supervisor – call", 18, false);
        status = text(alarm ? "Sandesh chal raha hai…" : "Call aa rahi hai…", 16, false);
        root.addView(icon);
        root.addView(title);
        root.addView(sub);
        root.addView(status);

        buttons = new LinearLayout(this);
        buttons.setOrientation(LinearLayout.VERTICAL);
        buttons.setPadding(0, 64, 0, 0);
        root.addView(buttons, new LinearLayout.LayoutParams(-1, -2));
        setContentView(root);
        hideSystemBars();
        IntentFilter reportDone = new IntentFilter(Ringer.ACTION_REPORT_DONE);
        if (Build.VERSION.SDK_INT >= 33) {
            registerReceiver(reportDoneReceiver, reportDone, RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(reportDoneReceiver, reportDone);
        }
        reportReceiverRegistered = true;

        if (alarm) {
            vibrate();
            raiseAlarmVolume();
            if (hasVoiceFile()) {
                playMessage(true);   // a recorded voice message is set
            } else {
                startAlarmRing();    // guaranteed loud alarm tone (phones without Hindi TTS were silent)
            }
            showAfterButtons();
        } else {
            startTone();
            addButton("Call uthayein", "#2E7D32", v -> accept());
        }
        // Both call and alarm remain active/repeat until today's report is submitted.
        watchReport();
    }

    private TextView text(String s, int sp, boolean bold) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(Color.WHITE);
        t.setGravity(Gravity.CENTER);
        t.setPadding(0, 12, 0, 12);
        if (bold) {
            t.setTypeface(Typeface.DEFAULT_BOLD);
        }
        return t;
    }

    private void addButton(String label, String color, android.view.View.OnClickListener l) {
        Button b = new Button(this);
        b.setText(label);
        b.setTextSize(20);
        b.setTextColor(Color.WHITE);
        b.setAllCaps(false);
        b.setBackgroundColor(Color.parseColor(color));
        b.setOnClickListener(l);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.setMargins(0, 16, 0, 16);
        buttons.addView(b, lp);
    }

    private void showAfterButtons() {
        buttons.removeAllViews();
        addButton("Report bharein", "#1565C0", v -> openReport());
        if (!alarm) {
            addButton("Dobara sunein", "#2E7D32", v -> playMessage(false));
        }

    }

    private void accept() {
        stopTone();
        status.setText("Sandesh sunein…");
        playMessage(true);
        showAfterButtons();
    }

    private void startTone() {
        tone = RingtoneManager.getRingtone(this, Ringer.uri(RingtoneManager.TYPE_RINGTONE));
        if (tone != null) {
            tone.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE).build());
            if (Build.VERSION.SDK_INT >= 28) {
                tone.setLooping(true);
            }
            tone.play();
        }
        vibrate();
    }

    private void vibrate() {
        if (vibrator != null && vibrator.hasVibrator()) {
            vibrator.vibrate(VibrationEffect.createWaveform(new long[]{0, 900, 700}, 0));
        }
    }

    private void stopTone() {
        if (tone != null) {
            tone.stop();
            tone = null;
        }
        if (vibrator != null) {
            vibrator.cancel();
        }
    }

    /** Recorded audio if downloaded, otherwise the text in Hindi voice. */
    private void playMessage(boolean loop) {
        stopMessage();
        File f = new File(getFilesDir(), alarm ? "alarm_audio" : "call_audio");
        if (alarm && !(f.exists() && f.length() > 0) && !Prefs.alarmOnlyText(this).isEmpty()) {
            f = new File(getFilesDir(), "no_file"); // alarm text set, no alarm audio -> speak alarm text
        } else if (alarm && !(f.exists() && f.length() > 0)) {
            f = new File(getFilesDir(), "call_audio"); // nothing for alarm -> use the call audio
        }
        if (f.exists() && f.length() > 0) {
            try {
                player = new MediaPlayer();
                player.setAudioAttributes(LOUD);
                player.setDataSource(f.getPath());
                player.prepare();
                player.setOnCompletionListener(mp -> {
                    if (loop && !finished) {
                        handler.postDelayed(() -> {
                            if (!finished && player != null) {
                                player.seekTo(0);
                                player.start();
                            }
                        }, 1500);
                    }
                });
                player.start();
                return;
            } catch (Exception e) {
                stopMessage();
            }
        }
        speak(loop);
    }

    private void speak(boolean loop) {
        final String own = alarm && !Prefs.alarmOnlyText(this).isEmpty() ? Prefs.alarmOnlyText(this) : Prefs.alarmText(this);
        final String msg = own.isEmpty()
                ? "Namaste. Aapki aaj ki report abhi tak nahi aayi hai. Kripya abhi BC Report app kholkar report bhejein."
                : own;
        tts = new TextToSpeech(this, st -> {
            if (st != TextToSpeech.SUCCESS || tts == null) {
                return;
            }
            int r = tts.setLanguage(new Locale("hi", "IN"));
            if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) {
                tts.setLanguage(Locale.getDefault());
            }
            tts.setAudioAttributes(LOUD);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String id) {
                }

                @Override
                public void onDone(String id) {
                    if (loop && !finished) {
                        handler.postDelayed(() -> {
                            if (!finished && tts != null) {
                                tts.speak(msg, TextToSpeech.QUEUE_FLUSH, null, "bc");
                            }
                        }, 1500);
                    }
                }

                @Override
                public void onError(String id) {
                }
            });
            tts.speak(msg, TextToSpeech.QUEUE_FLUSH, null, "bc");
        });
    }

    private void stopMessage() {
        if (player != null) {
            try {
                player.stop();
            } catch (Exception ignored) {
            }
            player.release();
            player = null;
        }
        if (tts != null) {
            tts.stop();
            tts.shutdown();
            tts = null;
        }
    }

    private void openReport() {
        startActivity(new Intent(this, MainActivity.class).putExtra("hash", "home")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP));
        done();
    }

    private boolean hasVoiceFile() {
        File a = new File(getFilesDir(), "alarm_audio");
        File c = new File(getFilesDir(), "call_audio");
        return (a.exists() && a.length() > 0) || (c.exists() && c.length() > 0);
    }

    /** Bring the alarm stream up so a BC who silenced it still hears the alarm. */
    private void raiseAlarmVolume() {
        AudioManager am = getSystemService(AudioManager.class);
        if (am == null) {
            return;
        }
        int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM);
        try {
            am.setStreamVolume(AudioManager.STREAM_ALARM, Math.max(1, Math.round(max * 0.9f)), 0);
        } catch (SecurityException ignored) {
            // Do Not Disturb can block this
        }
    }

    /** Loud looping alarm tone – used when no recorded voice message is set (TTS may be missing). */
    private void startAlarmRing() {
        stopAlarmRing();
        try {
            ringPlayer = new MediaPlayer();
            ringPlayer.setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            ringPlayer.setDataSource(this, Ringer.uri(RingtoneManager.TYPE_ALARM));
            ringPlayer.setLooping(true);
            ringPlayer.prepare();
            ringPlayer.start();
        } catch (Exception e) {
            stopAlarmRing();
            speak(true); // last resort
        }
    }

    private void stopAlarmRing() {
        if (ringPlayer != null) {
            try {
                ringPlayer.stop();
            } catch (Exception ignored) {
            }
            ringPlayer.release();
            ringPlayer = null;
        }
    }

    private void done() {
        if (finished) {
            return;
        }
        finished = true;
        handler.removeCallbacksAndMessages(null);
        stopTone();
        stopMessage();
        stopAlarmRing();
        finish();
    }

    /** Calls and alarms cannot be dismissed in-app; the report (or server status) stops them. */
    @Override
    public void onBackPressed() {
        // Intentionally no-op.
    }

    /** While the alarm screen is open, check every minute if the report has arrived. */
    private void watchReport() {
        handler.postDelayed(() -> {
            if (finished) {
                return;
            }
            new Thread(() -> {
                Boolean ring = Api.shouldRing(getApplicationContext());
                handler.post(() -> {
                    if (Boolean.FALSE.equals(ring)) {
                        AlarmScheduler.cancelRepeat(getApplicationContext());
                        AlarmService.stop(getApplicationContext());
                        done();
                    } else {
                        watchReport();
                    }
                });
            }).start();
        }, 60_000);
    }

    @Override
    protected void onResume() {
        super.onResume();
        AlarmService.ringScreenVisible = true;
        hideSystemBars();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            hideSystemBars();
        }
    }

    /** Full screen: no status bar, no navigation bar (they come back only for a moment on swipe). */
    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        android.view.Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
            android.view.WindowInsetsController ic = w.getInsetsController();
            if (ic != null) {
                ic.hide(android.view.WindowInsets.Type.systemBars());
                ic.setSystemBarsBehavior(android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            w.getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_FULLSCREEN
                    | android.view.View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | android.view.View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | android.view.View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | android.view.View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    @Override
    protected void onPause() {
        AlarmService.ringScreenVisible = false;
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        finished = true;
        handler.removeCallbacksAndMessages(null);
        stopTone();
        stopMessage();
        stopAlarmRing();
        if (reportReceiverRegistered) {
            try { unregisterReceiver(reportDoneReceiver); } catch (IllegalArgumentException ignored) { }
            reportReceiverRegistered = false;
        }
        super.onDestroy();
    }
}
