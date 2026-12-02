/**
 * مستوى الذكاء الاصطناعي: قوي (Strong)
 * بحث Alpha-Beta بعمق 3 بدون عشوائية
 */

import { evaluateMedium } from "./ai_medium.js";
import { noMove } from "./ai_weak.js";
import { findBestMove } from "./chess_engine.js";

export function evaluateStrong(board, playerColor = "white") {
  return evaluateMedium(board, playerColor) + 10;
}

export function getStrongMove(board, playerColor = "white") {
  const best = findBestMove(board, playerColor, 3, 0);
  if (!best) return noMove("strong");
  return { ...best, level: "strong" };
}
