/**
 * مستوى الذكاء الاصطناعي: متوسط (Medium)
 * بحث Alpha-Beta بعمق 2 مع عشوائية خفيفة
 */

import { evaluateWeak, noMove } from "./ai_weak.js";
import { findBestMove } from "./chess_engine.js";

export function evaluateMedium(board, playerColor = "white") {
  let bonus = 0;
  for (const [r, c] of [[3, 3], [3, 4], [4, 3], [4, 4]]) {
    const piece = board[r]?.[c];
    if (!piece) continue;
    bonus += (piece[0] === "w" ? "white" : "black") === playerColor ? 20 : -20;
  }
  return evaluateWeak(board, playerColor) + bonus;
}

export function getMediumMove(board, playerColor = "white") {
  const best = findBestMove(board, playerColor, 2, 5);
  if (!best) return noMove("medium");
  return { ...best, level: "medium" };
}
