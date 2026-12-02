/**
 * وحدة التعرف على الرقعة والمربعات والقطع ولون اللاعب
 * مصممة لتكون قابلة للتطوير وتدعم أنماط ألوان وأشكال قطع مختلفة
 * (مثل تطبيقات الشطرنج المختلفة وDuolingo)
 */

export const PIECE_TYPES = {
  PAWN: "P",
  ROOK: "R",
  KNIGHT: "N",
  BISHOP: "B",
  QUEEN: "Q",
  KING: "K",
};

// قوالب مبدئية للتعرف على أشكال القطع والمربعات حسب النمط
export const THEME_PROFILES = {
  classic: {
    lightSquareLumaMin: 170,
    darkSquareLumaMax: 165,
    pieceContrastThreshold: 45,
  },
  duolingo: {
    lightSquareLumaMin: 185,
    darkSquareLumaMax: 180,
    pieceContrastThreshold: 40,
  },
  dark_neon: {
    lightSquareLumaMin: 70,
    darkSquareLumaMax: 45,
    pieceContrastThreshold: 35,
  },
  custom: {
    lightSquareLumaMin: 140,
    darkSquareLumaMax: 140,
    pieceContrastThreshold: 38,
  },
};

/**
 * إرجاع رقعة ابتدائية بدائية (تُستبدل بمعالجة الإطار الفعلي من الشاشة)
 */
export function getInitialBoard() {
  return [
    ["bR", "bN", "bB", "bQ", "bK", "bB", "bN", "bR"],
    ["bP", "bP", "bP", "bP", "bP", "bP", "bP", "bP"],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null],
    ["wP", "wP", "wP", "wP", "wP", "wP", "wP", "wP"],
    ["wR", "wN", "wB", "wQ", "wK", "wB", "wN", "wR"],
  ];
}

/**
 * تصنيف مربع واحد: هل هو فاتح (أبيض/فاتح) أم داكن (أسود/داكن)
 * يعتمد على متوسط الإضاءة (Luma) ليتكيف مع اختلاف ألوان المربعات في التطبيقات
 */
export function classifySquareTone(rgb, profile = THEME_PROFILES.classic) {
  const { r = 128, g = 128, b = 128 } = rgb || {};
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;
  return luma >= profile.lightSquareLumaMin ? "light" : "dark";
}

/**
 * تعرف بدائي على نوع القطعة ولونها داخل مربع مقصوص
 * سيتم تطويره لاحقاً بقوالب صور / شبكة خفيفة تعمل محلياً على الهاتف
 */
export function classifyPieceInSquare(squareStats, profile = THEME_PROFILES.classic) {
  if (!squareStats || !squareStats.hasPiece) {
    return null;
  }
  const color = squareStats.pieceColor === "black" ? "b" : "w";
  // تصنيف بدائي يبدأ بالجنود (P) ثم بقية القطع حسب كثافة الحواف/الارتفاع
  const ratio = squareStats.fillRatio || 0.25;
  let type = PIECE_TYPES.PAWN;
  if (ratio > 0.58) type = PIECE_TYPES.QUEEN;
  else if (ratio > 0.52) type = PIECE_TYPES.KING;
  else if (ratio > 0.45) type = PIECE_TYPES.ROOK;
  else if (ratio > 0.38) type = PIECE_TYPES.BISHOP;
  else if (ratio > 0.31) type = PIECE_TYPES.KNIGHT;
  else type = PIECE_TYPES.PAWN;

  return `${color}${type}`;
}

/**
 * التعرف على لون اللاعب (أبيض أو أسود)
 * إذا كان الاختيار "auto" يحاول استنتاج جهة اللاعب من مواقع الجنود
 */
export function detectPlayerColor(board, preferredColor = "auto") {
  if (preferredColor === "white" || preferredColor === "black") {
    return preferredColor;
  }
  // في الوضع التلقائي: إذا كانت الجنود البيضاء في الصف السفلي (الصف 6 أو 7) فغالباً يلعب بالأبيض
  const bottomWhitePawns = (board[6] || []).filter((p) => p === "wP").length;
  const bottomBlackPawns = (board[6] || []).filter((p) => p === "bP").length;
  return bottomBlackPawns > bottomWhitePawns ? "black" : "white";
}

/**
 * قراءة إطار الشاشة وإرجاع الرقعة 8x8 مع معلومات المربعات والقطع
 */
export function detectBoardFromFrame(frameData, options = {}) {
  const profile = THEME_PROFILES[options.themePreset] || THEME_PROFILES.classic;
  const board = getInitialBoard();

  // إذا تم تمرير مصفوفة إحصاءات مربعات 8x8 من طبقة الرؤية الحاسوبية، نطبق التصنيف عليها
  if (Array.isArray(frameData?.squares) && frameData.squares.length === 8) {
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const sq = frameData.squares[r][c];
        board[r][c] = classifyPieceInSquare(sq, profile);
      }
    }
  }

  return {
    board,
    profile,
    detectedAt: Date.now(),
  };
}
