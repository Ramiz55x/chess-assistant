package com.nuqta.chessassistant;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.widget.Toast;

import org.json.JSONObject;

/** الجسر بين واجهة الويب (JS) والكود الأصلي (Java) */
public class NativeBridge {

    private final MainActivity activity;
    private final Updater updater;

    public NativeBridge(MainActivity activity) {
        this.activity = activity;
        this.updater = new Updater(activity, (type, data) -> activity.sendToJs(type, data));
    }

    @JavascriptInterface
    public String getAppInfo() {
        JSONObject o = new JSONObject();
        try {
            o.put("versionName", BuildConfig.VERSION_NAME);
            o.put("versionCode", BuildConfig.VERSION_CODE);
            o.put("repo", BuildConfig.GITHUB_REPO);
            o.put("overlayActive", OverlayService.isRunning());
        } catch (Exception ignored) { }
        return o.toString();
    }

    @JavascriptInterface
    public void checkUpdate() {
        updater.check();
    }

    @JavascriptInterface
    public void installUpdate() {
        updater.downloadAndInstall();
    }

    @JavascriptInterface
    public boolean startOverlay(String level) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(activity)) {
            activity.runOnUiThread(() -> {
                Intent intent = new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:" + activity.getPackageName()));
                activity.startActivity(intent);
                Toast.makeText(activity, "فعّل إذن الظهور فوق التطبيقات ثم ارجع واضغط التشغيل", Toast.LENGTH_LONG).show();
            });
            return false;
        }
        Intent i = new Intent(activity, OverlayService.class);
        i.putExtra("ai_level", level);
        activity.startService(i);
        return true;
    }

    @JavascriptInterface
    public void updateOverlayLevel(String level) {
        if (OverlayService.isRunning()) {
            Intent i = new Intent(activity, OverlayService.class);
            i.putExtra("ai_level", level);
            activity.startService(i);
        }
    }

    @JavascriptInterface
    public void stopOverlay() {
        activity.stopService(new Intent(activity, OverlayService.class));
    }
}
