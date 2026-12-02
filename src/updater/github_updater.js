/**
 * التحديث التلقائي من GitHub
 *
 * داخل التطبيق: يعمل عبر الجسر الأصلي (Updater.java) الذي يفحص آخر Release في GitHub
 * ويحمّل ملف APK ويفتح شاشة التثبيت.
 * كل push على main يبني GitHub Actions نسخة جديدة تلقائياً (انظر .github/workflows/build-apk.yml).
 *
 * خارج التطبيق (معاينة المتصفح): لا يوجد تحديث، فقط رسالة توضيحية.
 */

const listeners = new Set();

// يستقبل أحداث Java: update_checked / update_progress / update_ready / update_error
window.onNativeEvent = (type, data) => {
  listeners.forEach((fn) => {
    try { fn(type, data); } catch (_e) { /* تجاهل أخطاء المستمعين */ }
  });
};

export function onNativeEvent(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function isNative() {
  return typeof window.ChessNative !== "undefined";
}

export function getAppInfo() {
  if (!isNative()) return { versionName: "web", versionCode: 0, repo: "", overlayActive: false };
  try {
    return JSON.parse(window.ChessNative.getAppInfo());
  } catch (_e) {
    return { versionName: "?", versionCode: 0, repo: "", overlayActive: false };
  }
}

/** فحص التحديثات. تصل النتيجة عبر حدث update_checked وتُرجَع هنا أيضاً */
export function checkGitHubUpdate() {
  if (!isNative()) {
    return Promise.resolve({
      hasUpdate: false,
      message: "التحديث التلقائي يعمل داخل التطبيق فقط",
    });
  }
  if (navigator.onLine === false) {
    return Promise.resolve({ hasUpdate: false, message: "بدون إنترنت (وضع محلي)" });
  }
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      off();
      resolve({ hasUpdate: false, message: "انتهت مهلة الفحص" });
    }, 15000);
    const off = onNativeEvent((type, data) => {
      if (type !== "update_checked") return;
      clearTimeout(timer);
      off();
      resolve(data);
    });
    window.ChessNative.checkUpdate();
  });
}

/** تنزيل آخر نسخة وفتح شاشة التثبيت */
export function installUpdate() {
  if (isNative()) window.ChessNative.installUpdate();
}
