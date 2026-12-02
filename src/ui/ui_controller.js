import { detectBoardFromFrame, detectPlayerColor } from "../vision/board_detector.js";
import { chooseBestMove } from "../ai/ai_engine.js";
import {
  checkGitHubUpdate,
  installUpdate,
  getAppInfo,
  isNative,
  onNativeEvent,
} from "../updater/github_updater.js";

const state = {
  overlayActive: false,
  aiLevel: "weak", // "weak" | "medium" | "strong"
  playerColor: "auto", // "auto" | "white" | "black"
  themePreset: "classic",
  pieceStyle: "flat_2d",
  offlineMode: true,
  autoGithubUpdate: true,
};

const levelLabels = { weak: "ضعيف", medium: "متوسط", strong: "قوي" };

const $ = (id) => document.getElementById(id);
const toggleOverlayBtn = $("toggleOverlayBtn");
const overlayStatusText = $("overlayStatusText");
const floatingBubble = $("floatingBubble");
const bubbleLevelTag = $("bubbleLevelTag");
const bestMoveText = $("bestMoveText");
const evalText = $("evalText");
const canvas = $("chessOverlayCanvas");
const ctx = canvas.getContext("2d");

// حدة الرسم على الشاشات عالية الكثافة
const CSS_SIZE = 320;
const dpr = Math.min(window.devicePixelRatio || 1, 3);
canvas.width = CSS_SIZE * dpr;
canvas.height = CSS_SIZE * dpr;
ctx.scale(dpr, dpr);

function native() {
  return isNative() ? window.ChessNative : null;
}

function renderOverlayState() {
  toggleOverlayBtn.classList.toggle("active-overlay", state.overlayActive);
  toggleOverlayBtn.textContent = state.overlayActive ? "إيقاف المساعد" : "تشغيل المساعد";
  overlayStatusText.textContent = state.overlayActive
    ? `نشط فوق التطبيقات. المستوى: ${levelLabels[state.aiLevel]}`
    : "متوقف. عند التشغيل يظهر زر عائم فوق لعبة الشطرنج.";
  // داخل التطبيق الزر العائم حقيقي (خدمة أندرويد)، وفي المتصفح نعرض محاكاة له
  floatingBubble.classList.toggle("hidden", !state.overlayActive || isNative());
  bubbleLevelTag.textContent = levelLabels[state.aiLevel] || state.aiLevel;
}

function setActive(groupSelector, attr, value) {
  document.querySelectorAll(`${groupSelector} > button`).forEach((b) => {
    b.classList.toggle("active", b.dataset[attr] === value);
  });
}

// ===== مستوى الذكاء =====
document.querySelectorAll("#aiLevelGroup .level-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.aiLevel = btn.dataset.level;
    setActive("#aiLevelGroup", "level", state.aiLevel);
    native()?.updateOverlayLevel(state.aiLevel);
    renderOverlayState();
    runSampleAnalysis();
  });
});

// ===== لون اللاعب =====
document.querySelectorAll("#playerColorGroup .seg-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    state.playerColor = btn.dataset.color;
    setActive("#playerColorGroup", "color", state.playerColor);
    runSampleAnalysis();
  });
});

$("themePreset").addEventListener("change", (e) => {
  state.themePreset = e.target.value;
  runSampleAnalysis();
});
$("pieceStyle").addEventListener("change", (e) => { state.pieceStyle = e.target.value; });
$("offlineMode").addEventListener("change", (e) => { state.offlineMode = e.target.checked; });
$("autoGithubUpdate").addEventListener("change", (e) => { state.autoGithubUpdate = e.target.checked; });

// ===== تشغيل / إيقاف المساعد فوق التطبيقات =====
toggleOverlayBtn.addEventListener("click", () => {
  const bridge = native();
  if (!state.overlayActive) {
    if (bridge) {
      // false = ما زال إذن الظهور فوق التطبيقات غير ممنوح (فُتحت شاشة الإذن)
      if (!bridge.startOverlay(state.aiLevel)) return;
    }
    state.overlayActive = true;
  } else {
    bridge?.stopOverlay();
    state.overlayActive = false;
  }
  renderOverlayState();
});

// عند الرجوع من شاشة الإذن أو فتح التطبيق من الزر العائم نزامن الحالة
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "visible" || !isNative()) return;
  state.overlayActive = !!getAppInfo().overlayActive;
  renderOverlayState();
});

// ===== التحديثات =====
const updateBanner = $("updateBanner");
const updateProgress = $("updateProgress");
const updateProgressBar = $("updateProgressBar");
const installBtn = $("installUpdateBtn");

function showUpdate(result) {
  $("updateTitle").textContent = `تحديث جديد متاح${result.remoteVersion ? ` (${result.remoteVersion})` : ""}`;
  $("updateNotes").textContent = (result.notes || "").split("\n")[0];
  updateBanner.classList.remove("hidden");
}

async function runUpdateCheck() {
  $("updateStatus").textContent = "جاري الفحص...";
  const result = await checkGitHubUpdate();
  $("updateStatus").textContent = result.message;
  if (result.hasUpdate) showUpdate(result);
  return result;
}

$("checkUpdateBtn").addEventListener("click", runUpdateCheck);

installBtn.addEventListener("click", () => {
  installBtn.disabled = true;
  installBtn.textContent = "جاري التنزيل...";
  updateProgress.classList.remove("hidden");
  updateProgressBar.style.width = "0%";
  installUpdate();
});

onNativeEvent((type, data) => {
  if (type === "update_progress") {
    updateProgressBar.style.width = `${data.percent}%`;
  } else if (type === "update_ready") {
    installBtn.disabled = false;
    installBtn.textContent = "تحديث الآن";
    $("updateStatus").textContent = "اكتمل التنزيل، أكمل التثبيت";
  } else if (type === "update_error") {
    installBtn.disabled = false;
    installBtn.textContent = "تحديث الآن";
    updateProgress.classList.add("hidden");
    $("updateStatus").textContent = data.message || "فشل التحديث";
  }
});

// ===== رسم الرقعة وسهم أفضل نقلة =====
const PALETTES = {
  classic: { light: "#e9e1cb", dark: "#5e7f4f" },
  duolingo: { light: "#eef6d5", dark: "#58cc02" },
  dark_neon: { light: "#3b4a63", dark: "#16202e" },
  custom: { light: "#e9e1cb", dark: "#5e7f4f" },
};

// نستخدم الرموز المصمتة للونين، ونميّز اللون بالتعبئة. \uFE0E يمنع ظهورها كإيموجي
const GLYPHS = { K: "♚", Q: "♛", R: "♜", B: "♝", N: "♞", P: "♟" };

function drawBoardAndArrow(board, move, flipped = false) {
  const size = CSS_SIZE / 8;
  const palette = PALETTES[state.themePreset] || PALETTES.classic;
  ctx.clearRect(0, 0, CSS_SIZE, CSS_SIZE);

  const rowAt = (r) => (flipped ? 7 - r : r);
  const colAt = (c) => (flipped ? 7 - c : c);

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const isLight = (r + c) % 2 === 0;
      ctx.fillStyle = isLight ? palette.light : palette.dark;
      ctx.fillRect(c * size, r * size, size, size);

      // إحداثيات الرقعة (a-h و 1-8)
      ctx.font = `600 ${Math.floor(size * 0.2)}px sans-serif`;
      ctx.fillStyle = isLight ? palette.dark : palette.light;
      if (c === 0) {
        ctx.textAlign = "left";
        ctx.textBaseline = "top";
        ctx.fillText(String(8 - rowAt(r)), c * size + 3, r * size + 2);
      }
      if (r === 7) {
        ctx.textAlign = "right";
        ctx.textBaseline = "bottom";
        ctx.fillText("abcdefgh"[colAt(c)], (c + 1) * size - 3, (r + 1) * size - 2);
      }
    }
  }

  // تمييز مربعي البداية والنهاية
  const sq = (pos) => ({ r: flipped ? 7 - pos.row : pos.row, c: flipped ? 7 - pos.col : pos.col });
  if (move?.from && move?.to) {
    const f = sq(move.from);
    const t = sq(move.to);
    ctx.fillStyle = "rgba(217, 164, 65, 0.45)";
    ctx.fillRect(f.c * size, f.r * size, size, size);
    ctx.fillRect(t.c * size, t.r * size, size, size);
  }

  // القطع
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[rowAt(r)]?.[colAt(c)];
      if (!piece || !GLYPHS[piece[1]]) continue;
      const white = piece[0] === "w";
      ctx.font = `${Math.floor(size * 0.78)}px "Segoe UI Symbol", "Noto Sans Symbols 2", serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const x = c * size + size / 2;
      const y = r * size + size / 2 + 1;
      ctx.lineWidth = 2;
      ctx.strokeStyle = white ? "#1b1b1b" : "#f5f1e4";
      ctx.strokeText(GLYPHS[piece[1]] + "\uFE0E", x, y);
      ctx.fillStyle = white ? "#ffffff" : "#15191f";
      ctx.fillText(GLYPHS[piece[1]] + "\uFE0E", x, y);
    }
  }

  if (move?.from && move?.to) {
    const f = sq(move.from);
    const t = sq(move.to);
    const fromX = (f.c + 0.5) * size;
    const fromY = (f.r + 0.5) * size;
    const toX = (t.c + 0.5) * size;
    const toY = (t.r + 0.5) * size;
    const angle = Math.atan2(toY - fromY, toX - fromX);
    const headLen = 16;
    // نقصّر الخط قليلاً ليبقى رأس السهم واضحاً
    const endX = toX - Math.cos(angle) * headLen * 0.6;
    const endY = toY - Math.sin(angle) * headLen * 0.6;

    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = "#d9a441";
    ctx.fillStyle = "#d9a441";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(fromX, fromY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(toX - headLen * Math.cos(angle - Math.PI / 6), toY - headLen * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(toX - headLen * Math.cos(angle + Math.PI / 6), toY - headLen * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }
}

function runSampleAnalysis() {
  const detected = detectBoardFromFrame(null, { themePreset: state.themePreset });
  const resolvedColor = detectPlayerColor(detected.board, state.playerColor);
  const result = chooseBestMove(detected.board, resolvedColor, state.aiLevel);
  const colorName = resolvedColor === "white" ? "أبيض" : "أسود";

  bestMoveText.textContent = result.from ? result.notation : result.notation;
  evalText.textContent = `${levelLabels[state.aiLevel]} · ${colorName} · نقاط ${result.score}`;
  drawBoardAndArrow(detected.board, result);
}

$("demoAnalyzeBtn").addEventListener("click", runSampleAnalysis);

// ===== البدء =====
const info = getAppInfo();
$("versionChip").textContent = info.versionName === "web" ? "معاينة المتصفح" : `v${info.versionName}`;
state.overlayActive = !!info.overlayActive;
renderOverlayState();
runSampleAnalysis();

if (state.autoGithubUpdate) runUpdateCheck();
