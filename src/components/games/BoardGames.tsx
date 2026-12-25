import { useEffect, useMemo, useState } from "react";
import { RotateCcw, Users } from "lucide-react";
import { playSfx, type GameDifficulty } from "./gamesData";

interface CommonProps {
  difficulty: GameDifficulty;
  onFinish: (score: number) => void;
}

// ============================================================================
// 1. TIC TAC TOE (Minimax AI + 2-Player Local)
// ============================================================================
const TTT_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkTttWinner(b: Array<"X" | "O" | null>): "X" | "O" | "draw" | null {
  for (const [a, c, d] of TTT_LINES) {
    if (b[a] && b[a] === b[c] && b[a] === b[d]) return b[a];
  }
  return b.every(Boolean) ? "draw" : null;
}

function minimaxTtt(board: Array<"X" | "O" | null>, isMax: boolean): number {
  const w = checkTttWinner(board);
  if (w === "O") return 10;
  if (w === "X") return -10;
  if (w === "draw") return 0;

  let best = isMax ? -Infinity : Infinity;
  for (let i = 0; i < 9; i++) {
    if (board[i]) continue;
    board[i] = isMax ? "O" : "X";
    const val = minimaxTtt(board, !isMax);
    board[i] = null;
    best = isMax ? Math.max(best, val) : Math.min(best, val);
  }
  return best;
}

export function TicTacToeGame({ difficulty, onFinish }: CommonProps) {
  const [board, setBoard] = useState<Array<"X" | "O" | null>>(Array(9).fill(null));
  const [turn, setTurn] = useState<"X" | "O">("X");
  const [twoPlayer, setTwoPlayer] = useState(false);
  const [wins, setWins] = useState(0);
  const winner = checkTttWinner(board);

  useEffect(() => {
    if (winner === "X") {
      playSfx("win");
      const next = wins + 1;
      setWins(next);
      onFinish(next);
    } else if (winner === "O") {
      playSfx("bad");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [winner]);

  useEffect(() => {
    if (twoPlayer || winner || turn !== "O") return;
    const timer = window.setTimeout(() => {
      const empties = board.map((v, i) => (v === null ? i : -1)).filter((i) => i >= 0);
      if (empties.length === 0) return;
      let move = empties[Math.floor(Math.random() * empties.length)];
      if (difficulty === "hard" || (difficulty === "medium" && Math.random() > 0.35)) {
        let bestScore = -Infinity;
        for (const idx of empties) {
          const copy = [...board];
          copy[idx] = "O";
          const sc = minimaxTtt(copy, false);
          if (sc > bestScore) {
            bestScore = sc;
            move = idx;
          }
        }
      }
      const next = [...board];
      next[move] = "O";
      setBoard(next);
      setTurn("X");
      playSfx("tap");
    }, 360);
    return () => window.clearTimeout(timer);
  }, [board, difficulty, turn, twoPlayer, winner]);

  const clickCell = (i: number) => {
    if (board[i] || winner) return;
    if (!twoPlayer && turn !== "X") return;
    const next = [...board];
    next[i] = turn;
    setBoard(next);
    setTurn(turn === "X" ? "O" : "X");
    playSfx("tap");
  };

  const reset = () => {
    setBoard(Array(9).fill(null));
    setTurn("X");
  };

  return (
    <div className="mx-auto max-w-sm space-y-4">
      <div className="flex items-center justify-between gap-2 text-xs text-[#CBD5E1]">
        <span className="tabular-nums">
          انتصاراتك: <strong className="text-white">{wins}</strong> · الدور:{" "}
          <strong className={turn === "X" ? "text-[#60A5FA]" : "text-[#A78BFA]"}>{turn}</strong>
        </span>
        <button
          type="button"
          onClick={() => {
            setTwoPlayer((v) => !v);
            reset();
          }}
          className="flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.1] px-2.5 text-[11px] hover:text-white"
        >
          <Users className="h-3.5 w-3.5" />
          <span>{twoPlayer ? "لاعبان محلياً" : "ضد الذكاء"}</span>
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        {board.map((val, i) => (
          <button
            key={i}
            type="button"
            onClick={() => clickCell(i)}
            className="flex aspect-square items-center justify-center rounded-2xl border border-white/[0.1] bg-[#0B0E17] text-4xl font-bold transition-transform active:scale-95 hover:border-[#3B82F6]/60"
          >
            <span className={val === "X" ? "text-[#60A5FA]" : "text-[#C084FC]"}>{val ?? ""}</span>
          </button>
        ))}
      </div>

      {winner && (
        <div className="rounded-xl border border-white/[0.12] bg-[#0F1526] p-3 text-center text-sm font-semibold text-white">
          {winner === "draw"
            ? "تعادل!"
            : winner === "X"
            ? "مبروك! فاز اللاعب X"
            : twoPlayer
            ? "فاز اللاعب O"
            : "فاز الذكاء الاصطناعي (O)"}
        </div>
      )}

      <button
        type="button"
        onClick={reset}
        className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#7C3AED] text-xs font-semibold text-white"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        <span>جولة جديدة</span>
      </button>
    </div>
  );
}

// ============================================================================
// 2. CHESS (Real Rules, Promotion, Check/Checkmate, AI Bot + Local 2-Player)
// ============================================================================
type PieceColor = "w" | "b";
type PieceType = "K" | "Q" | "R" | "B" | "N" | "P";
interface ChessPiece {
  color: PieceColor;
  type: PieceType;
}
type ChessBoard = Array<Array<ChessPiece | null>>;

const PIECE_GLYPH: Record<PieceColor, Record<PieceType, string>> = {
  w: { K: "♔", Q: "♕", R: "♖", B: "♗", N: "♘", P: "♙" },
  b: { K: "♚", Q: "♛", R: "♜", B: "♝", N: "♞", P: "♟" },
};
const PIECE_VALUE: Record<PieceType, number> = { P: 10, N: 30, B: 32, R: 50, Q: 90, K: 900 };

function initChessBoard(): ChessBoard {
  const back: PieceType[] = ["R", "N", "B", "Q", "K", "B", "N", "R"];
  const board: ChessBoard = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: "b", type: back[c] };
    board[1][c] = { color: "b", type: "P" };
    board[6][c] = { color: "w", type: "P" };
    board[7][c] = { color: "w", type: back[c] };
  }
  return board;
}

function cloneBoard(b: ChessBoard): ChessBoard {
  return b.map((row) => row.map((p) => (p ? { ...p } : null)));
}

function pseudoMoves(b: ChessBoard, r: number, c: number): Array<[number, number]> {
  const p = b[r][c];
  if (!p) return [];
  const res: Array<[number, number]> = [];
  const inB = (rr: number, cc: number) => rr >= 0 && rr < 8 && cc >= 0 && cc < 8;
  const slide = (dr: number, dc: number) => {
    let rr = r + dr;
    let cc = c + dc;
    while (inB(rr, cc)) {
      if (!b[rr][cc]) res.push([rr, cc]);
      else {
        if (b[rr][cc]!.color !== p.color) res.push([rr, cc]);
        break;
      }
      rr += dr;
      cc += dc;
    }
  };
  if (p.type === "P") {
    const dir = p.color === "w" ? -1 : 1;
    const startRow = p.color === "w" ? 6 : 1;
    if (inB(r + dir, c) && !b[r + dir][c]) {
      res.push([r + dir, c]);
      if (r === startRow && !b[r + 2 * dir][c]) res.push([r + 2 * dir, c]);
    }
    for (const dc of [-1, 1]) {
      if (inB(r + dir, c + dc) && b[r + dir][c + dc] && b[r + dir][c + dc]!.color !== p.color) {
        res.push([r + dir, c + dc]);
      }
    }
  } else if (p.type === "N") {
    for (const [dr, dc] of [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]]) {
      const rr = r + dr;
      const cc = c + dc;
      if (inB(rr, cc) && (!b[rr][cc] || b[rr][cc]!.color !== p.color)) res.push([rr, cc]);
    }
  } else if (p.type === "B") {
    slide(-1, -1); slide(-1, 1); slide(1, -1); slide(1, 1);
  } else if (p.type === "R") {
    slide(-1, 0); slide(1, 0); slide(0, -1); slide(0, 1);
  } else if (p.type === "Q") {
    slide(-1, -1); slide(-1, 1); slide(1, -1); slide(1, 1);
    slide(-1, 0); slide(1, 0); slide(0, -1); slide(0, 1);
  } else if (p.type === "K") {
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const rr = r + dr;
        const cc = c + dc;
        if (inB(rr, cc) && (!b[rr][cc] || b[rr][cc]!.color !== p.color)) res.push([rr, cc]);
      }
    }
  }
  return res;
}

function isInCheck(b: ChessBoard, color: PieceColor): boolean {
  let kr = -1;
  let kc = -1;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (b[r][c]?.color === color && b[r][c]?.type === "K") {
        kr = r; kc = c;
      }
    }
  }
  if (kr === -1) return true;
  const opp: PieceColor = color === "w" ? "b" : "w";
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (b[r][c]?.color === opp) {
        if (pseudoMoves(b, r, c).some(([mr, mc]) => mr === kr && mc === kc)) return true;
      }
    }
  }
  return false;
}

function applyChessMove(b: ChessBoard, r1: number, c1: number, r2: number, c2: number): ChessBoard {
  const nb = cloneBoard(b);
  const p = nb[r1][c1];
  nb[r1][c1] = null;
  if (p && p.type === "P" && (r2 === 0 || r2 === 7)) {
    nb[r2][c2] = { color: p.color, type: "Q" };
  } else {
    nb[r2][c2] = p;
  }
  return nb;
}

function legalMoves(b: ChessBoard, r: number, c: number): Array<[number, number]> {
  const p = b[r][c];
  if (!p) return [];
  return pseudoMoves(b, r, c).filter(([r2, c2]) => !isInCheck(applyChessMove(b, r, c, r2, c2), p.color));
}

function allLegalMoves(b: ChessBoard, color: PieceColor): Array<[number, number, number, number]> {
  const all: Array<[number, number, number, number]> = [];
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if (b[r][c]?.color === color) {
        for (const [r2, c2] of legalMoves(b, r, c)) {
          all.push([r, c, r2, c2]);
        }
      }
    }
  }
  return all;
}

function evalChess(b: ChessBoard): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p) continue;
      const centerBonus = p.type === "P" || p.type === "N" ? (3.5 - Math.abs(r - 3.5)) * 0.4 + (3.5 - Math.abs(c - 3.5)) * 0.4 : 0;
      const v = PIECE_VALUE[p.type] + centerBonus;
      score += p.color === "b" ? v : -v;
    }
  }
  return score;
}

export function ChessGame({ difficulty, onFinish }: CommonProps) {
  const [board, setBoard] = useState<ChessBoard>(() => initChessBoard());
  const [turn, setTurn] = useState<PieceColor>("w");
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [twoPlayer, setTwoPlayer] = useState(false);
  const [lastMove, setLastMove] = useState<string>("");
  const [status, setStatus] = useState<"playing" | "w_win" | "b_win" | "draw">("playing");
  const [wins, setWins] = useState(0);

  const validTargets = useMemo(() => {
    if (!selected) return new Set<string>();
    return new Set(legalMoves(board, selected[0], selected[1]).map(([r, c]) => `${r},${c}`));
  }, [board, selected]);

  const checkEnd = (nb: ChessBoard, nextTurn: PieceColor) => {
    const moves = allLegalMoves(nb, nextTurn);
    if (moves.length === 0) {
      if (isInCheck(nb, nextTurn)) {
        const res = nextTurn === "w" ? "b_win" : "w_win";
        setStatus(res);
        if (res === "w_win") {
          playSfx("win");
          const w = wins + 1;
          setWins(w);
          onFinish(w);
        } else {
          playSfx("bad");
        }
      } else {
        setStatus("draw");
      }
      return true;
    }
    return false;
  };

  useEffect(() => {
    if (twoPlayer || status !== "playing" || turn !== "b") return;
    const timer = window.setTimeout(() => {
      const moves = allLegalMoves(board, "b");
      if (moves.length === 0) {
        checkEnd(board, "b");
        return;
      }
      let chosen = moves[Math.floor(Math.random() * moves.length)];
      if (difficulty !== "easy") {
        let best = -Infinity;
        for (const m of moves) {
          const nb = applyChessMove(board, m[0], m[1], m[2], m[3]);
          let sc = evalChess(nb);
          if (difficulty === "hard") {
            const wMoves = allLegalMoves(nb, "w");
            let worstForBlack = sc;
            for (const wm of wMoves.slice(0, 18)) {
              const wb = applyChessMove(nb, wm[0], wm[1], wm[2], wm[3]);
              worstForBlack = Math.min(worstForBlack, evalChess(wb));
            }
            sc = worstForBlack;
          }
          if (sc > best + (Math.random() * 0.4 - 0.2)) {
            best = sc;
            chosen = m;
          }
        }
      }
      const nb = applyChessMove(board, chosen[0], chosen[1], chosen[2], chosen[3]);
      setBoard(nb);
      setTurn("w");
      setLastMove(`${String.fromCharCode(97 + chosen[1])}${8 - chosen[0]}→${String.fromCharCode(97 + chosen[3])}${8 - chosen[2]}`);
      playSfx("tap");
      checkEnd(nb, "w");
    }, 450);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, difficulty, status, turn, twoPlayer]);

  const handleClick = (r: number, c: number) => {
    if (status !== "playing") return;
    if (!twoPlayer && turn !== "w") return;
    const p = board[r][c];
    if (selected && validTargets.has(`${r},${c}`)) {
      const nb = applyChessMove(board, selected[0], selected[1], r, c);
      setBoard(nb);
      setLastMove(`${String.fromCharCode(97 + selected[1])}${8 - selected[0]}→${String.fromCharCode(97 + c)}${8 - r}`);
      setSelected(null);
      const nextTurn: PieceColor = turn === "w" ? "b" : "w";
      setTurn(nextTurn);
      playSfx(p ? "good" : "tap");
      checkEnd(nb, nextTurn);
      return;
    }
    if (p && p.color === turn) {
      setSelected([r, c]);
    } else {
      setSelected(null);
    }
  };

  const reset = () => {
    setBoard(initChessBoard());
    setTurn("w");
    setSelected(null);
    setStatus("playing");
    setLastMove("");
  };

  const inCheckNow = status === "playing" && isInCheck(board, turn);

  return (
    <div className="mx-auto max-w-md space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#CBD5E1]">
        <span>
          الدور: <strong className="text-white">{turn === "w" ? "الأبيض ♔" : "الأسود ♚"}</strong>
          {inCheckNow && <span className="ms-2 text-[#F59E0B] font-semibold">· كش!</span>}
          {lastMove && <span className="ms-2 font-mono text-[#8F9BB3]">{lastMove}</span>}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => { setTwoPlayer((v) => !v); reset(); }}
            className="h-8 rounded-lg border border-white/[0.1] px-2.5 text-[11px] hover:text-white"
          >
            {twoPlayer ? "لاعبان" : "ضد الذكاء"}
          </button>
          <button
            type="button"
            onClick={reset}
            className="h-8 rounded-lg border border-white/[0.1] px-2.5 text-[11px] hover:text-white"
          >
            إعادة
          </button>
        </div>
      </div>

      <div className="grid grid-cols-8 overflow-hidden rounded-xl border border-white/[0.12] aspect-square select-none">
        {board.map((row, r) =>
          row.map((piece, c) => {
            const isLight = (r + c) % 2 === 0;
            const isSel = selected?.[0] === r && selected?.[1] === c;
            const isTarget = validTargets.has(`${r},${c}`);
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => handleClick(r, c)}
                className={`relative flex items-center justify-center text-2xl sm:text-3xl transition-colors ${
                  isSel
                    ? "bg-[#2563EB]"
                    : isLight
                    ? "bg-[#263047]"
                    : "bg-[#121828]"
                }`}
              >
                {piece && (
                  <span className={piece.color === "w" ? "text-white drop-shadow" : "text-[#93C5FD] drop-shadow"}>
                    {PIECE_GLYPH[piece.color][piece.type]}
                  </span>
                )}
                {isTarget && (
                  <span
                    className={`pointer-events-none absolute rounded-full ${
                      piece ? "inset-1 border-2 border-[#10B981]" : "h-2.5 w-2.5 bg-[#10B981]/80"
                    }`}
                  />
                )}
              </button>
            );
          })
        )}
      </div>

      {status !== "playing" && (
        <div className="rounded-xl border border-white/[0.12] bg-[#0F1526] p-3 text-center text-sm font-semibold text-white">
          {status === "w_win" ? "كش مات! فاز الأبيض" : status === "b_win" ? "كش مات! فاز الأسود" : "تعادل (Stalemate)"}
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 3. CHECKERS (Real 8x8 Rules, Captures, Kings, AI Bot + 2-Player)
// ============================================================================
type ChPiece = { color: "w" | "b"; king: boolean } | null;

function initCheckers(): ChPiece[][] {
  const b: ChPiece[][] = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) b[r][c] = { color: "b", king: false };
    }
  }
  for (let r = 5; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      if ((r + c) % 2 === 1) b[r][c] = { color: "w", king: false };
    }
  }
  return b;
}

interface ChMove {
  r1: number;
  c1: number;
  r2: number;
  c2: number;
  cap?: [number, number];
}

function getCheckersMoves(b: ChPiece[][], color: "w" | "b"): ChMove[] {
  const normal: ChMove[] = [];
  const caps: ChMove[] = [];
  const inB = (r: number, c: number) => r >= 0 && r < 8 && c >= 0 && c < 8;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = b[r][c];
      if (!p || p.color !== color) continue;
      const dirs = p.king ? [-1, 1] : color === "w" ? [-1] : [1];
      for (const dr of dirs) {
        for (const dc of [-1, 1]) {
          const nr = r + dr;
          const nc = c + dc;
          if (inB(nr, nc) && !b[nr][nc]) normal.push({ r1: r, c1: c, r2: nr, c2: nc });
          const jr = r + 2 * dr;
          const jc = c + 2 * dc;
          if (inB(jr, jc) && !b[jr][jc] && b[nr]?.[nc] && b[nr][nc]!.color !== color) {
            caps.push({ r1: r, c1: c, r2: jr, c2: jc, cap: [nr, nc] });
          }
        }
      }
    }
  }
  return caps.length > 0 ? caps : normal;
}

export function CheckersGame({ difficulty, onFinish }: CommonProps) {
  const [board, setBoard] = useState<ChPiece[][]>(() => initCheckers());
  const [turn, setTurn] = useState<"w" | "b">("w");
  const [sel, setSel] = useState<[number, number] | null>(null);
  const [twoPlayer, setTwoPlayer] = useState(false);
  const [winner, setWinner] = useState<"w" | "b" | null>(null);
  const [wins, setWins] = useState(0);

  const moves = useMemo(() => getCheckersMoves(board, turn), [board, turn]);

  const applyMove = (b: ChPiece[][], m: ChMove): ChPiece[][] => {
    const nb = b.map((row) => row.map((p) => (p ? { ...p } : null)));
    const p = nb[m.r1][m.c1]!;
    nb[m.r1][m.c1] = null;
    if (m.cap) nb[m.cap[0]][m.cap[1]] = null;
    if ((p.color === "w" && m.r2 === 0) || (p.color === "b" && m.r2 === 7)) p.king = true;
    nb[m.r2][m.c2] = p;
    return nb;
  };

  useEffect(() => {
    if (winner) return;
    if (moves.length === 0) {
      const w = turn === "w" ? "b" : "w";
      setWinner(w);
      if (w === "w") {
        playSfx("win");
        const nextW = wins + 1;
        setWins(nextW);
        onFinish(nextW);
      } else {
        playSfx("bad");
      }
      return;
    }
    if (!twoPlayer && turn === "b") {
      const timer = window.setTimeout(() => {
        let pick = moves[Math.floor(Math.random() * moves.length)];
        if (difficulty !== "easy") {
          const capMoves = moves.filter((m) => m.cap);
          if (capMoves.length > 0) pick = capMoves[0];
          else if (difficulty === "hard") {
            pick = [...moves].sort((a, b) => b.r2 - a.r2)[0];
          }
        }
        setBoard(applyMove(board, pick));
        setTurn("w");
        playSfx(pick.cap ? "good" : "tap");
      }, 420);
      return () => window.clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, difficulty, moves, turn, twoPlayer, winner]);

  const handleCell = (r: number, c: number) => {
    if (winner || (!twoPlayer && turn !== "w")) return;
    if (sel) {
      const found = moves.find((m) => m.r1 === sel[0] && m.c1 === sel[1] && m.r2 === r && m.c2 === c);
      if (found) {
        setBoard(applyMove(board, found));
        setSel(null);
        setTurn(turn === "w" ? "b" : "w");
        playSfx(found.cap ? "good" : "tap");
        return;
      }
    }
    if (moves.some((m) => m.r1 === r && m.c1 === c)) setSel([r, c]);
    else setSel(null);
  };

  const reset = () => {
    setBoard(initCheckers());
    setTurn("w");
    setSel(null);
    setWinner(null);
  };

  const targets = new Set(
    sel ? moves.filter((m) => m.r1 === sel[0] && m.c1 === sel[1]).map((m) => `${m.r2},${m.c2}`) : []
  );

  return (
    <div className="mx-auto max-w-md space-y-3">
      <div className="flex items-center justify-between gap-2 text-xs text-[#CBD5E1]">
        <span>الدور: <strong className="text-white">{turn === "w" ? "الأزرق (أنت)" : "البنفسجي"}</strong></span>
        <div className="flex gap-1.5">
          <button type="button" onClick={() => { setTwoPlayer((v) => !v); reset(); }} className="h-8 rounded-lg border border-white/[0.1] px-2.5 text-[11px] hover:text-white">
            {twoPlayer ? "لاعبان" : "ضد الذكاء"}
          </button>
          <button type="button" onClick={reset} className="h-8 rounded-lg border border-white/[0.1] px-2.5 text-[11px] hover:text-white">
            إعادة
          </button>
        </div>
      </div>

      <div className="grid grid-cols-8 overflow-hidden rounded-xl border border-white/[0.12] aspect-square select-none">
        {board.map((row, r) =>
          row.map((p, c) => {
            const dark = (r + c) % 2 === 1;
            const isSel = sel?.[0] === r && sel?.[1] === c;
            const isTarget = targets.has(`${r},${c}`);
            return (
              <button
                key={`${r}-${c}`}
                type="button"
                onClick={() => handleCell(r, c)}
                className={`relative flex items-center justify-center ${dark ? "bg-[#121828]" : "bg-[#263047]"} ${isSel ? "ring-2 ring-inset ring-[#60A5FA]" : ""}`}
              >
                {p && (
                  <span
                    className={`flex h-4/5 w-4/5 items-center justify-center rounded-full border-2 text-xs font-bold text-white shadow ${
                      p.color === "w"
                        ? "border-[#93C5FD] bg-[#2563EB]"
                        : "border-[#DDD6FE] bg-[#7C3AED]"
                    }`}
                  >
                    {p.king ? "♛" : ""}
                  </span>
                )}
                {isTarget && <span className="h-3 w-3 rounded-full bg-[#10B981]/85" />}
              </button>
            );
          })
        )}
      </div>

      {winner && (
        <div className="rounded-xl border border-white/[0.12] bg-[#0F1526] p-3 text-center text-sm font-semibold text-white">
          {winner === "w" ? "فاز اللاعب الأزرق!" : "فاز اللاعب البنفسجي!"}
        </div>
      )}
    </div>
  );
}
