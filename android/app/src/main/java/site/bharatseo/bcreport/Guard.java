package site.bharatseo.bcreport;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;

/**
 * Phone settings the report alarm needs to stay full screen and come back when the BC leaves it:
 *   overlay        – "Display over other apps": lets the app re-open the alarm screen from the background
 *   full screen    – Android 14+: alarm/call may cover the screen (otherwise only a small banner)
 *   battery        – no battery optimisation, so the phone does not kill the alarm
 */
final class Guard {
    private Guard() {
    }

    static boolean overlayOk(Context c) {
        return Build.VERSION.SDK_INT < 23 || Settings.canDrawOverlays(c);
    }

    static boolean fullScreenOk(Context c) {
        if (Build.VERSION.SDK_INT < 34) {
            return true;
        }
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        return nm == null || nm.canUseFullScreenIntent();
    }

    static boolean batteryOk(Context c) {
        PowerManager pm = c.getSystemService(PowerManager.class);
        return pm == null || pm.isIgnoringBatteryOptimizations(c.getPackageName());
    }

    static boolean allOk(Context c) {
        return overlayOk(c) && fullScreenOk(c) && batteryOk(c);
    }

    /** Short list of missing settings for the server ("overlay,fullscreen,battery"), empty when all fine. */
    static String missing(Context c) {
        StringBuilder s = new StringBuilder();
        if (!overlayOk(c)) s.append("overlay,");
        if (!fullScreenOk(c)) s.append("fullscreen,");
        if (!batteryOk(c)) s.append("battery,");
        if (Oem.needsAutostart() && !Prefs.oemAsked(c)) s.append("autostart,");
        return s.length() == 0 ? "" : s.substring(0, s.length() - 1);
    }

    /** Opens the ring screen right now. Works from the background only with the overlay permission. */
    static boolean openRingScreen(Context c, String mode) {
        if (!overlayOk(c)) {
            return false;
        }
        try {
            c.startActivity(new Intent(c, RingActivity.class).putExtra("mode", mode)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_NO_USER_ACTION));
            return true;
        } catch (RuntimeException e) {
            return false;
        }
    }

    /** After login: explain and open the next missing setting. Shown again every time the app opens. */
    static void ask(Activity a) {
        if (Prefs.token(a).isEmpty() || a.isFinishing()) {
            return;
        }
        // Standard Android permissions are all set: last step is the OEM auto-start screen (once).
        if (allOk(a)) {
            if (Oem.needsAutostart() && !Prefs.oemAsked(a)) {
                askOem(a);
            }
            return;
        }
        final String what;
        final Intent go;
        if (!overlayOk(a)) {
            what = "अनुमति: \"Display over other apps\" (दूसरे ऐप के ऊपर दिखाएँ)\n\n"
                    + "1) नीचे \"Setting खोलें\" दबाएँ\n"
                    + "2) list में \"NDB BHARAT\" ढूँढें\n"
                    + "3) switch को ON करें\n"
                    + "4) back दबाकर वापस इसी app में आएँ";
            go = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + a.getPackageName()));
        } else if (!fullScreenOk(a)) {
            what = "अनुमति: \"Full screen notifications\" (पूरी स्क्रीन सूचना)\n\n"
                    + "1) नीचे \"Setting खोलें\" दबाएँ\n"
                    + "2) \"NDB BHARAT\" का switch ON करें\n"
                    + "3) back दबाकर वापस आएँ";
            go = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + a.getPackageName()));
        } else {
            what = "Battery: \"Unrestricted\" (बिना रोक)\n\n"
                    + "1) नीचे \"Setting खोलें\" दबाएँ\n"
                    + "2) Battery par tap karein\n"
                    + "3) \"Unrestricted\" / \"Don't optimise\" चुनें\n"
                    + "4) back दबाकर वापस आएँ";
            go = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + a.getPackageName()));
        }
        new AlertDialog.Builder(a)
                .setTitle("Alarm / Call ke liye setting")
                .setMessage("रिपोर्ट का alarm और call समय पर और पूरी स्क्रीन पर आए, इसके लिए NDB BHARAT को यह setting चाहिए।\n\n" + what)
                .setCancelable(false)
                .setPositiveButton("Setting खोलें", (d, w) -> open(a, go))
                .setNegativeButton("बाद में", null)
                .show();
    }

    private static void open(Activity a, Intent go) {
        try {
            a.startActivity(go);
        } catch (ActivityNotFoundException | SecurityException e) {
            try {
                a.startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + a.getPackageName())));
            } catch (ActivityNotFoundException ignored) {
            }
        }
    }

    /**
     * Xiaomi/Oppo/Vivo etc.: open the OEM auto-start screen once. Android cannot tell us whether the
     * BC actually enabled it, so this is shown a single time (the BC marks it done himself).
     */
    private static void askOem(Activity a) {
        new AlertDialog.Builder(a)
                .setTitle("एक आख़िरी setting")
                .setMessage("आपके फ़ोन में alarm और call तभी सही आएँगे जब NDB BHARAT के लिए "
                        + "\"Auto-start / अपने आप चालू\" और \"background में चलने\" की अनुमति चालू हो।\n\n"
                        + "नीचे बटन दबाएँ, खुलने वाली list में NDB BHARAT ढूँढकर उसे चालू (ON) करें, फिर वापस आएँ।")
                .setCancelable(false)
                .setPositiveButton("Setting खोलें", (d, w) -> {
                    Prefs.setOemAsked(a, true);
                    if (!Oem.openAutostart(a)) {
                        open(a, new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + a.getPackageName())));
                    }
                })
                .setNegativeButton("बाद में", (d, w) -> Prefs.setOemAsked(a, true))
                .show();
    }
}
