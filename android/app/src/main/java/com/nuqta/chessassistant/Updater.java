package com.nuqta.chessassistant;

import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * التحديث التلقائي من GitHub Releases.
 * كل push على main يبني GitHub Actions نسخة جديدة ويرفعها كـ Release بوسم build-N
 * (N = رقم التشغيل = versionCode). التطبيق يقارن N مع versionCode الحالي.
 */
public class Updater {

    public interface Listener {
        void onEvent(String type, JSONObject data);
    }

    private final Context context;
    private final Listener listener;
    private volatile String pendingUrl;
    private volatile int pendingCode;
    private volatile boolean downloading = false;

    public Updater(Context context, Listener listener) {
        this.context = context.getApplicationContext();
        this.listener = listener;
    }

    private void emit(String type, JSONObject data) {
        if (listener != null) listener.onEvent(type, data);
    }

    /** فحص آخر Release (في خيط خلفي) */
    public void check() {
        new Thread(() -> {
            JSONObject out = new JSONObject();
            try {
                String api = "https://api.github.com/repos/" + BuildConfig.GITHUB_REPO + "/releases/latest";
                HttpURLConnection c = (HttpURLConnection) new URL(api).openConnection();
                c.setConnectTimeout(6000);
                c.setReadTimeout(8000);
                c.setRequestProperty("Accept", "application/vnd.github+json");
                c.setRequestProperty("User-Agent", "ChessAssistant");
                int code = c.getResponseCode();
                if (code == 404) {
                    out.put("hasUpdate", false);
                    out.put("message", "لا توجد إصدارات منشورة بعد");
                    emit("update_checked", out);
                    return;
                }
                if (code != 200) throw new Exception("HTTP " + code);

                StringBuilder sb = new StringBuilder();
                try (InputStream in = c.getInputStream()) {
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = in.read(buf)) > 0) sb.append(new String(buf, 0, n, "UTF-8"));
                }
                JSONObject rel = new JSONObject(sb.toString());
                String tag = rel.optString("tag_name", "");
                int remoteCode = parseBuildNumber(tag);
                String apkUrl = null;
                JSONArray assets = rel.optJSONArray("assets");
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject a = assets.getJSONObject(i);
                        if (a.optString("name").endsWith(".apk")) {
                            apkUrl = a.optString("browser_download_url");
                            break;
                        }
                    }
                }
                boolean has = remoteCode > BuildConfig.VERSION_CODE && apkUrl != null;
                if (has) {
                    pendingUrl = apkUrl;
                    pendingCode = remoteCode;
                }
                out.put("hasUpdate", has);
                out.put("remoteVersion", rel.optString("name", tag));
                out.put("notes", rel.optString("body", ""));
                out.put("message", has ? "تحديث جديد متاح" : "التطبيق محدّث");
                emit("update_checked", out);
            } catch (Exception e) {
                try {
                    out.put("hasUpdate", false);
                    out.put("message", "تعذّر الفحص (تأكد من الإنترنت)");
                } catch (Exception ignored) { }
                emit("update_checked", out);
            }
        }).start();
    }

    private int parseBuildNumber(String tag) {
        try {
            return Integer.parseInt(tag.replaceAll("[^0-9]", ""));
        } catch (Exception e) {
            return 0;
        }
    }

    /** تنزيل APK ثم فتح شاشة التثبيت */
    public void downloadAndInstall() {
        if (downloading) return;
        if (pendingUrl == null) {
            emit("update_error", json("message", "افحص التحديثات أولاً"));
            return;
        }
        // إذن "تثبيت تطبيقات غير معروفة" لهذا التطبيق
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                && !context.getPackageManager().canRequestPackageInstalls()) {
            Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:" + context.getPackageName()));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(i);
            emit("update_error", json("message", "فعّل «السماح بالتثبيت من هذا المصدر» ثم اضغط تحديث مرة أخرى"));
            return;
        }
        downloading = true;
        final String url = pendingUrl;
        new Thread(() -> {
            try {
                File dir = new File(context.getCacheDir(), "updates");
                if (!dir.exists()) dir.mkdirs();
                File apk = new File(dir, "ChessAssistant.apk");
                if (apk.exists()) apk.delete();

                HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                c.setInstanceFollowRedirects(true);
                c.setConnectTimeout(10000);
                c.setReadTimeout(20000);
                c.setRequestProperty("User-Agent", "ChessAssistant");
                if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
                long total = c.getContentLengthLong();
                long done = 0;
                int lastPct = -1;
                try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(apk)) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        done += n;
                        if (total > 0) {
                            int pct = (int) (done * 100 / total);
                            if (pct != lastPct) {
                                lastPct = pct;
                                emit("update_progress", json("percent", pct));
                            }
                        }
                    }
                }
                emit("update_progress", json("percent", 100));

                Uri uri = FileProvider.getUriForFile(context,
                        context.getPackageName() + ".fileprovider", apk);
                Intent install = new Intent(Intent.ACTION_VIEW);
                install.setDataAndType(uri, "application/vnd.android.package-archive");
                install.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                context.startActivity(install);
                emit("update_ready", new JSONObject());
            } catch (Exception e) {
                emit("update_error", json("message", "فشل التنزيل: " + e.getMessage()));
            } finally {
                downloading = false;
            }
        }).start();
    }

    private static JSONObject json(String k, Object v) {
        JSONObject o = new JSONObject();
        try { o.put(k, v); } catch (Exception ignored) { }
        return o;
    }
}
