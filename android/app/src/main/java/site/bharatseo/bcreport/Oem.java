package site.bharatseo.bcreport;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;

import java.util.Locale;

/**
 * Xiaomi/Oppo/Realme/Vivo/Huawei etc. kill background apps unless an OEM-specific "Auto-start /
 * background pop-up" switch is on. Android cannot read or request that switch, so we can only open
 * the OEM screen for the BC to turn it on — we cannot detect whether they did.
 */
final class Oem {
    private Oem() {
    }

    /** Manufacturers that need the extra auto-start / background pop-up switch. */
    static boolean needsAutostart() {
        String m = (Build.MANUFACTURER == null ? "" : Build.MANUFACTURER).toLowerCase(Locale.ROOT);
        String b = (Build.BRAND == null ? "" : Build.BRAND).toLowerCase(Locale.ROOT);
        String s = m + " " + b;
        for (String k : new String[]{"xiaomi", "redmi", "poco", "oppo", "realme", "oneplus",
                "vivo", "iqoo", "huawei", "honor", "letv", "meizu", "asus", "tecno", "infinix", "transsion"}) {
            if (s.contains(k)) {
                return true;
            }
        }
        return false;
    }

    /** OEM auto-start screens, tried in order; first one that exists on the phone is opened. */
    private static final String[][] SCREENS = {
        // Xiaomi / Redmi / POCO (MIUI / HyperOS)
        {"com.miui.securitycenter", "com.miui.permcenter.autostart.AutoStartManagementActivity"},
        // Oppo / Realme / OnePlus (ColorOS)
        {"com.coloros.safecenter", "com.coloros.safecenter.permission.startup.StartupAppListActivity"},
        {"com.coloros.safecenter", "com.coloros.safecenter.startupapp.StartupAppListActivity"},
        {"com.oppo.safe", "com.oppo.safe.permission.startup.StartupAppListActivity"},
        {"com.coloros.safecenter", "com.coloros.privacypermissionsentry.PermissionTopActivity"},
        // Vivo / iQOO (FuntouchOS / OriginOS)
        {"com.vivo.permissionmanager", "com.vivo.permissionmanager.activity.BgStartUpManagerActivity"},
        {"com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.AddWhiteListActivity"},
        {"com.iqoo.secure", "com.iqoo.secure.ui.phoneoptimize.BgStartUpManager"},
        // Huawei / Honor (EMUI / MagicOS)
        {"com.huawei.systemmanager", "com.huawei.systemmanager.startupmgr.ui.StartupNormalAppListActivity"},
        {"com.huawei.systemmanager", "com.huawei.systemmanager.optimize.process.ProtectActivity"},
        // Letv / Meizu / Asus
        {"com.letv.android.letvsafe", "com.letv.android.letvsafe.AutobootManageActivity"},
        {"com.meizu.safe", "com.meizu.safe.security.SHOW_APPSEC"},
        {"com.asus.mobilemanager", "com.asus.mobilemanager.autostart.AutoStartActivity"},
    };

    /** Opens the phone's auto-start screen. Returns false if none exists (caller can skip). */
    static boolean openAutostart(Context c) {
        PackageManager pm = c.getPackageManager();
        for (String[] s : SCREENS) {
            Intent i = new Intent().setComponent(new ComponentName(s[0], s[1]))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            if (i.resolveActivity(pm) != null) {
                try {
                    c.startActivity(i);
                    return true;
                } catch (RuntimeException ignored) {
                    // try the next candidate
                }
            }
        }
        return false;
    }
}
