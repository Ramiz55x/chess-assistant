/**
 * مستوى الذكاء الاصطناعي: ضعيف (Weak)
 * بحث بعمق 1 مع عشوائية، سريع وخفيف لتوفير البطارية
 */

import { PIECE_VALUES, staticEval, findBestMove } from "./chess_engine.js";

export function evaluateWeak(board, playerColor = "white") {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r]?.[c];
      if (!piece) continue;
      const color = piece[0] === "w" ? "white" : "black";
      const val = PIECE_VALUES[piece[1]] || 0;
      score += color === playerColor ? val : -val;
    }
  }
  return score;
}

export function getWeakMove(board, playerColor = "white") {
  const best = findBestMove(board, playerColor, 1, 60);
  if (!best) return noMove("weak");
  return { ...best, level: "weak" };
}

export function noMove(level) {
  return { from: null, to: null, notation: "لا توجد حركات قانونية", score: 0, level };
}

export { staticEval };
