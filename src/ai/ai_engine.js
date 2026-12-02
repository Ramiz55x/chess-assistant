/**
 * موزع مستويات الذكاء الاصطناعي (يعمل محلياً بدون إنترنت)
 */

import { getWeakMove } from "./ai_weak.js";
import { getMediumMove } from "./ai_medium.js";
import { getStrongMove } from "./ai_strong.js";

export function chooseBestMove(board, playerColor = "white", level = "weak") {
  switch (level) {
    case "medium":
      return getMediumMove(board, playerColor);
    case "strong":
      return getStrongMove(board, playerColor);
    case "weak":
    default:
      return getWeakMove(board, playerColor);
  }
}
