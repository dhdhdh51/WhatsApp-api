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
        if (Prefs.token(a).isEmpty() || allOk(a) || a.isFinishing()) {
            return;
        }
        final String what;
        final Intent go;
        if (!overlayOk(a)) {
            what = "\"Display over other apps / दूसरे ऐप के ऊपर दिखाएँ\" चालू करें।";
            go = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION, Uri.parse("package:" + a.getPackageName()));
        } else if (!fullScreenOk(a)) {
            what = "\"Full screen notifications / पूरी स्क्रीन सूचना\" चालू करें।";
            go = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + a.getPackageName()));
        } else {
            what = "Battery में \"Unrestricted / Don't optimise\" चुनें।";
            go = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + a.getPackageName()));
        }
        new AlertDialog.Builder(a)
                .setTitle("Alarm के लिए setting ज़रूरी है")
                .setMessage("रिपोर्ट का alarm और call पूरी स्क्रीन पर आए और बीच में बंद न हो, इसके लिए:\n\n" + what
                        + "\n\nनीचे बटन दबाएँ, फिर NDB BHARAT के लिए यह setting चालू करके वापस आएँ।")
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
}
