/**
 * محرك شطرنج محلي صغير (يعمل بدون إنترنت)
 * - توليد الحركات القانونية مع منع ترك الملك في كش
 * - بحث Negamax مع Alpha-Beta
 * - ترقية الجندي إلى وزير تلقائياً
 * ملاحظة: التبييت (Castling) والأخذ بالمرور (En passant) غير مدعومين حالياً
 *
 * اللوحة: مصفوفة 8x8، الصف 0 = الرتبة 8 (جهة الأسود)، قطعة مثل "wP" أو "bK".
 */

export const PIECE_VALUES = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 20000 };

const KNIGHT_STEPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const BISHOP_DIRS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
const colorOf = (p) => (p[0] === "w" ? "white" : "black");
const opposite = (color) => (color === "white" ? "black" : "white");

export function squareName(row, col) {
  return "abcdefgh"[col] + (8 - row);
}

/** حركات شبه قانونية (قبل فحص الكش) */
function pseudoMoves(board, color) {
  const moves = [];
  const prefix = color === "white" ? "w" : "b";
  const dir = color === "white" ? -1 : 1;
  const startRow = color === "white" ? 6 : 1;
  const lastRow = color === "white" ? 0 : 7;

  const push = (r, c, tr, tc, piece, captured, promo = false) =>
    moves.push({ from: { row: r, col: c }, to: { row: tr, col: tc }, piece, captured, promo });

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const piece = board[r][c];
      if (!piece || piece[0] !== prefix) continue;
      const type = piece[1];

      if (type === "P") {
        const tr = r + dir;
        if (inside(tr, c) && !board[tr][c]) {
          push(r, c, tr, c, piece, null, tr === lastRow);
          const tr2 = r + 2 * dir;
          if (r === startRow && !board[tr2][c]) push(r, c, tr2, c, piece, null);
        }
        for (const dc of [-1, 1]) {
          const tc = c + dc;
          if (!inside(tr, tc)) continue;
          const target = board[tr][tc];
          if (target && target[0] !== prefix) push(r, c, tr, tc, piece, target, tr === lastRow);
        }
      } else if (type === "N" || type === "K") {
        for (const [dr, dc] of type === "N" ? KNIGHT_STEPS : KING_STEPS) {
          const tr = r + dr, tc = c + dc;
          if (!inside(tr, tc)) continue;
          const target = board[tr][tc];
          if (!target || target[0] !== prefix) push(r, c, tr, tc, piece, target);
        }
      } else {
        const dirs = type === "B" ? BISHOP_DIRS : type === "R" ? ROOK_DIRS : [...BISHOP_DIRS, ...ROOK_DIRS];
        for (const [dr, dc] of dirs) {
          let tr = r + dr, tc = c + dc;
          while (inside(tr, tc)) {
            const target = board[tr][tc];
            if (!target) push(r, c, tr, tc, piece, null);
            else {
              if (target[0] !== prefix) push(r, c, tr, tc, piece, target);
              break;
            }
            tr += dr; tc += dc;
          }
        }
      }
    }
  }
  return moves;
}

export function applyMove(board, move) {
  const next = board.map((row) => row.slice());
  next[move.to.row][move.to.col] = move.promo ? move.piece[0] + "Q" : move.piece;
  next[move.from.row][move.from.col] = null;
  return next;
}

/** هل المربع (row, col) مهاجَم من لون معيّن؟ */
export function isSquareAttacked(board, row, col, byColor) {
  const prefix = byColor === "white" ? "w" : "b";
  const pawnRow = row + (byColor === "white" ? 1 : -1);
  for (const dc of [-1, 1]) {
    if (inside(pawnRow, col + dc) && board[pawnRow][col + dc] === prefix + "P") return true;
  }
  for (const [dr, dc] of KNIGHT_STEPS) {
    const r = row + dr, c = col + dc;
    if (inside(r, c) && board[r][c] === prefix + "N") return true;
  }
  for (const [dr, dc] of KING_STEPS) {
    const r = row + dr, c = col + dc;
    if (inside(r, c) && board[r][c] === prefix + "K") return true;
  }
  const slide = (dirs, types) => {
    for (const [dr, dc] of dirs) {
      let r = row + dr, c = col + dc;
      while (inside(r, c)) {
        const p = board[r][c];
        if (p) {
          if (p[0] === prefix && types.includes(p[1])) return true;
          break;
        }
        r += dr; c += dc;
      }
    }
    return false;
  };
  return slide(BISHOP_DIRS, "BQ") || slide(ROOK_DIRS, "RQ");
}

export function isInCheck(board, color) {
  const king = (color === "white" ? "w" : "b") + "K";
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (board[r][c] === king) return isSquareAttacked(board, r, c, opposite(color));
    }
  }
  return false; // لا يوجد ملك على اللوحة (حالة تجريبية)
}

export function legalMoves(board, color) {
  return pseudoMoves(board, color).filter((m) => !isInCheck(applyMove(board, m), color));
}

/** تقييم ثابت من وجهة نظر color (مادة + مركز + تقدم الجنود) */
export function staticEval(board, color) {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const side = colorOf(p) === color ? 1 : -1;
      let v = PIECE_VALUES[p[1]] || 0;
      const centerDist = Math.abs(3.5 - r) + Math.abs(3.5 - c); // 1..7
      if (p[1] === "N" || p[1] === "B") v += (4 - centerDist) * 6;
      else if (p[1] === "P") {
        const adv = p[0] === "w" ? 6 - r : r - 1;
        v += adv * 6 + (4 - centerDist) * 2;
      } else if (p[1] === "Q") v += (4 - centerDist);
      score += side * v;
    }
  }
  return score;
}

const MATE = 100000;

function orderMoves(moves) {
  return moves.sort((a, b) => {
    const sa = (a.captured ? PIECE_VALUES[a.captured[1]] * 10 - PIECE_VALUES[a.piece[1]] : 0) + (a.promo ? 800 : 0);
    const sb = (b.captured ? PIECE_VALUES[b.captured[1]] * 10 - PIECE_VALUES[b.piece[1]] : 0) + (b.promo ? 800 : 0);
    return sb - sa;
  });
}

function negamax(board, color, depth, alpha, beta, ply) {
  const moves = legalMoves(board, color);
  if (moves.length === 0) {
    return isInCheck(board, color) ? -MATE + ply : 0; // كش مات أو تعادل (Stalemate)
  }
  if (depth === 0) return staticEval(board, color);
  let best = -Infinity;
  for (const m of orderMoves(moves)) {
    const score = -negamax(applyMove(board, m), opposite(color), depth - 1, -beta, -alpha, ply + 1);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

/**
 * أفضل حركة. randomness (بالنقاط) يسمح باختيار حركات قريبة في القيمة لتقليل القوة.
 * يرجع null إذا لا توجد حركات قانونية.
 */
export function findBestMove(board, color, depth = 2, randomness = 0) {
  const moves = legalMoves(board, color);
  if (moves.length === 0) return null;
  const scored = orderMoves(moves).map((m) => ({
    move: m,
    score: -negamax(applyMove(board, m), opposite(color), depth - 1, -Infinity, Infinity, 1),
  }));
  scored.sort((a, b) => b.score - a.score);
  let pick = scored[0];
  if (randomness > 0) {
    const pool = scored.filter((s) => s.score >= scored[0].score - randomness);
    pick = pool[Math.floor(Math.random() * pool.length)];
  }
  const m = pick.move;
  return {
    from: m.from,
    to: m.to,
    notation: `${squareName(m.from.row, m.from.col)} → ${squareName(m.to.row, m.to.col)}`,
    score: pick.score,
    capture: !!m.captured,
  };
}
