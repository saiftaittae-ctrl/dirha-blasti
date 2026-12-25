import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, HelpCircle, RotateCcw } from "lucide-react";
import { playSfx, type GameDifficulty } from "./gamesData";

interface CommonProps {
  difficulty: GameDifficulty;
  onFinish: (score: number) => void;
}

// ============================================================================
// 1. SUDOKU (9×9 real generated puzzles via base grid permutation)
// ============================================================================
const SUDOKU_BASE: number[][] = [
  [5, 3, 4, 6, 7, 8, 9, 1, 2],
  [6, 7, 2, 1, 9, 5, 3, 4, 8],
  [1, 9, 8, 3, 4, 2, 5, 6, 7],
  [8, 5, 9, 7, 6, 1, 4, 2, 3],
  [4, 2, 6, 8, 5, 3, 7, 9, 1],
  [7, 1, 3, 9, 2, 4, 8, 5, 6],
  [9, 6, 1, 5, 3, 7, 2, 8, 4],
  [2, 8, 7, 4, 1, 9, 6, 3, 5],
  [3, 4, 5, 2, 8, 6, 1, 7, 9],
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function generateSudoku(difficulty: GameDifficulty): {
  puzzle: number[];
  solution: number[];
  fixed: boolean[];
} {
  const digits = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  const bandOrder = shuffle([0, 1, 2]);
  const stackOrder = shuffle([0, 1, 2]);

  const rows: number[] = [];
  for (const b of bandOrder) {
    for (const r of shuffle([0, 1, 2])) rows.push(b * 3 + r);
  }
  const cols: number[] = [];
  for (const s of stackOrder) {
    for (const c of shuffle([0, 1, 2])) cols.push(s * 3 + c);
  }

  const solution: number[] = [];
  for (let r = 0; r < 9; r++) {
    for (let c = 0; c < 9; c++) {
      solution.push(digits[SUDOKU_BASE[rows[r]][cols[c]] - 1]);
    }
  }

  const holes = difficulty === "easy" ? 30 : difficulty === "medium" ? 42 : 52;
  const puzzle = [...solution];
  const indices = shuffle(Array.from({ length: 81 }, (_, i) => i));
  for (let i = 0; i < holes; i++) {
    puzzle[indices[i]] = 0;
  }
  const fixed = puzzle.map((v) => v !== 0);
  return { puzzle, solution, fixed };
}

export function SudokuGame({ difficulty, onFinish }: CommonProps) {
  const [data, setData] = useState(() => generateSudoku(difficulty));
  const [board, setBoard] = useState<number[]>(() => [...data.puzzle]);
  const [selected, setSelected] = useState<number | null>(null);
  const [mistakes, setMistakes] = useState(0);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [won, setWon] = useState(false);

  const reset = useCallback(
    (diff: GameDifficulty = difficulty) => {
      const next = generateSudoku(diff);
      setData(next);
      setBoard([...next.puzzle]);
      setSelected(null);
      setMistakes(0);
      setHintsUsed(0);
      setWon(false);
    },
    [difficulty]
  );

  useEffect(() => {
    reset(difficulty);
  }, [difficulty, reset]);

  const placeNumber = (num: number) => {
    if (won || selected === null || data.fixed[selected]) return;
    const next = [...board];
    next[selected] = num;
    setBoard(next);

    if (num !== 0 && num !== data.solution[selected]) {
      playSfx("bad");
      setMistakes((m) => m + 1);
      return;
    }
    playSfx("tap");

    if (next.every((v, i) => v === data.solution[i])) {
      setWon(true);
      playSfx("win");
      const base = difficulty === "hard" ? 300 : difficulty === "medium" ? 200 : 120;
      const score = Math.max(40, base - mistakes * 15 - hintsUsed * 20);
      onFinish(score);
    }
  };

  const giveHint = () => {
    if (won) return;
    const empties = board
      .map((v, i) => (v !== data.solution[i] ? i : -1))
      .filter((i) => i >= 0);
    if (empties.length === 0) return;
    const target = selected !== null && board[selected] !== data.solution[selected]
      ? selected
      : empties[Math.floor(Math.random() * empties.length)];
    const next = [...board];
    next[target] = data.solution[target];
    setBoard(next);
    setSelected(target);
    setHintsUsed((h) => h + 1);
    playSfx("good");

    if (next.every((v, i) => v === data.solution[i])) {
      setWon(true);
      playSfx("win");
      const base = difficulty === "hard" ? 300 : difficulty === "medium" ? 200 : 120;
      onFinish(Math.max(40, base - mistakes * 15 - (hintsUsed + 1) * 20));
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between text-xs text-[#9AA3B8]">
        <span>
          الأخطاء: <strong className="tabular-nums text-white">{mistakes}</strong>
          <span className="mx-2 opacity-40">·</span>
          التلميحات: <strong className="tabular-nums text-white">{hintsUsed}</strong>
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={giveHint}
            className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0E1322] px-2.5 text-xs text-[#CBD5E1] hover:bg-white/[0.06]"
          >
            <HelpCircle className="h-3.5 w-3.5 text-[#60A5FA]" />
            تلميح
          </button>
          <button
            type="button"
            onClick={() => reset(difficulty)}
            className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0E1322] px-2.5 text-xs text-[#CBD5E1] hover:bg-white/[0.06]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            جديد
          </button>
        </div>
      </div>

      {won && (
        <div className="w-full rounded-xl border border-[#10B981]/30 bg-[#0D1A16] px-4 py-2.5 text-center text-sm font-semibold text-[#6EE7B7]">
          أحسنت! أكملت لغز السودوكو بنجاح.
        </div>
      )}

      <div
        dir="ltr"
        className="grid aspect-square w-full grid-cols-9 overflow-hidden rounded-xl border-2 border-[#3B82F6]/50 bg-[#0A0D16]"
      >
        {board.map((val, idx) => {
          const r = Math.floor(idx / 9);
          const c = idx % 9;
          const isFixed = data.fixed[idx];
          const isWrong = val !== 0 && val !== data.solution[idx];
          const isSelected = selected === idx;
          const sameLine =
            selected !== null &&
            (Math.floor(selected / 9) === r ||
              selected % 9 === c ||
              (Math.floor(Math.floor(selected / 9) / 3) === Math.floor(r / 3) &&
                Math.floor((selected % 9) / 3) === Math.floor(c / 3)));

          return (
            <button
              key={idx}
              type="button"
              onClick={() => setSelected(idx)}
              className={`flex items-center justify-center text-base font-semibold tabular-nums transition-colors sm:text-lg ${
                c % 3 === 2 && c !== 8 ? "border-r-2 border-r-[#3B82F6]/45" : "border-r border-r-white/[0.07]"
              } ${
                r % 3 === 2 && r !== 8 ? "border-b-2 border-b-[#3B82F6]/45" : "border-b border-b-white/[0.07]"
              } ${
                isSelected
                  ? "bg-[#2563EB]/45 text-white"
                  : sameLine
                  ? "bg-[#151D33]"
                  : "bg-transparent hover:bg-white/[0.04]"
              } ${
                isWrong
                  ? "text-[#F87171]"
                  : isFixed
                  ? "text-[#E2E8F0]"
                  : "text-[#60A5FA]"
              }`}
            >
              {val === 0 ? "" : val}
            </button>
          );
        })}
      </div>

      <div dir="ltr" className="grid w-full grid-cols-5 gap-2 sm:grid-cols-10">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => placeNumber(n)}
            className="flex h-11 items-center justify-center rounded-lg border border-white/[0.1] bg-[#121728] text-sm font-semibold text-white tabular-nums hover:border-[#3B82F6]/60 hover:bg-[#1B2340]"
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          onClick={() => placeNumber(0)}
          className="flex h-11 items-center justify-center rounded-lg border border-white/[0.1] bg-[#121728] text-xs font-medium text-[#9AA3B8] hover:text-white"
        >
          مسح
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// 2. MEMORY MATCH
// ============================================================================
const MEMORY_SYMBOLS = ["★", "◆", "▲", "●", "✦", "♛", "♪", "⚡", "✿", "❄", "☾", "☀"];

interface MemCard {
  id: number;
  symbol: string;
  matched: boolean;
}

export function MemoryGame({ difficulty, onFinish }: CommonProps) {
  const pairsCount = difficulty === "easy" ? 6 : difficulty === "medium" ? 8 : 10;

  const makeDeck = useCallback((pairs: number): MemCard[] => {
    const picked = MEMORY_SYMBOLS.slice(0, pairs);
    return shuffle([...picked, ...picked]).map((symbol, i) => ({
      id: i,
      symbol,
      matched: false,
    }));
  }, []);

  const [cards, setCards] = useState<MemCard[]>(() => makeDeck(pairsCount));
  const [flipped, setFlipped] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);
  const [won, setWon] = useState(false);

  useEffect(() => {
    setCards(makeDeck(pairsCount));
    setFlipped([]);
    setMoves(0);
    setLocked(false);
    setWon(false);
  }, [pairsCount, makeDeck]);

  const flipCard = (idx: number) => {
    if (locked || won || flipped.includes(idx) || cards[idx].matched) return;
    playSfx("tap");
    const nextFlip = [...flipped, idx];
    setFlipped(nextFlip);

    if (nextFlip.length === 2) {
      setMoves((m) => m + 1);
      const [a, b] = nextFlip;
      if (cards[a].symbol === cards[b].symbol) {
        playSfx("good");
        const nextCards = cards.map((c, i) =>
          i === a || i === b ? { ...c, matched: true } : c
        );
        setCards(nextCards);
        setFlipped([]);
        if (nextCards.every((c) => c.matched)) {
          setWon(true);
          playSfx("win");
          const score = Math.max(20, pairsCount * 30 - (moves + 1 - pairsCount) * 8);
          onFinish(score);
        }
      } else {
        setLocked(true);
        window.setTimeout(() => {
          setFlipped([]);
          setLocked(false);
        }, 650);
      }
    }
  };

  const reset = () => {
    setCards(makeDeck(pairsCount));
    setFlipped([]);
    setMoves(0);
    setLocked(false);
    setWon(false);
  };

  const colsClass = pairsCount === 6 ? "grid-cols-4" : pairsCount === 8 ? "grid-cols-4" : "grid-cols-5";

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between text-xs text-[#9AA3B8]">
        <span>
          المحاولات: <strong className="tabular-nums text-white">{moves}</strong>
          <span className="mx-2 opacity-40">·</span>
          المتطابق: <strong className="tabular-nums text-white">{cards.filter((c) => c.matched).length / 2}/{pairsCount}</strong>
        </span>
        <button
          type="button"
          onClick={reset}
          className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0E1322] px-2.5 text-xs text-[#CBD5E1] hover:bg-white/[0.06]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          إعادة
        </button>
      </div>

      {won && (
        <div className="w-full rounded-xl border border-[#10B981]/30 bg-[#0D1A16] px-4 py-2.5 text-center text-sm font-semibold text-[#6EE7B7]">
          ممتاز! أنهيت لعبة الذاكرة في {moves} محاولة.
        </div>
      )}

      <div dir="ltr" className={`grid w-full gap-2.5 ${colsClass}`}>
        {cards.map((card, idx) => {
          const shown = card.matched || flipped.includes(idx);
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => flipCard(idx)}
              className={`flex aspect-square items-center justify-center rounded-xl border text-2xl font-bold transition-all sm:text-3xl ${
                card.matched
                  ? "border-[#10B981]/45 bg-[#0E211A] text-[#6EE7B7]"
                  : shown
                  ? "border-[#7C3AED]/60 bg-[#1B1734] text-white"
                  : "border-white/[0.09] bg-[#0E1322] text-[#4E5A75] hover:border-[#3B82F6]/50 hover:bg-[#13192D]"
              }`}
            >
              {shown ? card.symbol : "؟"}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// 3. SLIDING 15-PUZZLE
// ============================================================================
function makeSolvableSliding(size: number): number[] {
  const arr = Array.from({ length: size * size }, (_, i) => (i + 1) % (size * size));
  let empty = arr.length - 1;
  const steps = size === 3 ? 60 : 120;
  let prev = -1;
  for (let s = 0; s < steps; s++) {
    const r = Math.floor(empty / size);
    const c = empty % size;
    const neighbors: number[] = [];
    if (r > 0) neighbors.push(empty - size);
    if (r < size - 1) neighbors.push(empty + size);
    if (c > 0) neighbors.push(empty - 1);
    if (c < size - 1) neighbors.push(empty + 1);
    const filtered = neighbors.filter((n) => n !== prev);
    const pick = filtered[Math.floor(Math.random() * filtered.length)] ?? neighbors[0];
    [arr[empty], arr[pick]] = [arr[pick], arr[empty]];
    prev = empty;
    empty = pick;
  }
  return arr;
}

export function SlidingPuzzleGame({ difficulty, onFinish }: CommonProps) {
  const size = difficulty === "easy" ? 3 : 4;
  const [tiles, setTiles] = useState<number[]>(() => makeSolvableSliding(size));
  const [moves, setMoves] = useState(0);
  const [won, setWon] = useState(false);

  useEffect(() => {
    setTiles(makeSolvableSliding(size));
    setMoves(0);
    setWon(false);
  }, [size]);

  const moveTile = (idx: number) => {
    if (won) return;
    const empty = tiles.indexOf(0);
    const r1 = Math.floor(idx / size);
    const c1 = idx % size;
    const r2 = Math.floor(empty / size);
    const c2 = empty % size;
    if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;

    const next = [...tiles];
    [next[idx], next[empty]] = [next[empty], next[idx]];
    setTiles(next);
    setMoves((m) => m + 1);
    playSfx("tap");

    const solved = next.every((v, i) => v === (i + 1) % (size * size));
    if (solved) {
      setWon(true);
      playSfx("win");
      const base = size === 4 ? 300 : 150;
      onFinish(Math.max(30, base - moves));
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between text-xs text-[#9AA3B8]">
        <span>
          الحركات: <strong className="tabular-nums text-white">{moves}</strong>
          <span className="mx-2 opacity-40">·</span>
          الحجم: <strong className="tabular-nums text-white">{size}×{size}</strong>
        </span>
        <button
          type="button"
          onClick={() => {
            setTiles(makeSolvableSliding(size));
            setMoves(0);
            setWon(false);
          }}
          className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0E1322] px-2.5 text-xs text-[#CBD5E1] hover:bg-white/[0.06]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          خلط
        </button>
      </div>

      {won && (
        <div className="w-full rounded-xl border border-[#10B981]/30 bg-[#0D1A16] px-4 py-2.5 text-center text-sm font-semibold text-[#6EE7B7]">
          رائع! رتّبت الأرقام في {moves} حركة.
        </div>
      )}

      <div
        dir="ltr"
        className={`grid aspect-square w-full gap-2 rounded-2xl border border-white/[0.09] bg-[#0A0D16] p-3 ${
          size === 3 ? "grid-cols-3" : "grid-cols-4"
        }`}
      >
        {tiles.map((val, idx) =>
          val === 0 ? (
            <div key="empty" className="rounded-xl bg-white/[0.02]" />
          ) : (
            <button
              key={val}
              type="button"
              onClick={() => moveTile(idx)}
              className={`flex items-center justify-center rounded-xl border text-xl font-bold tabular-nums transition-colors sm:text-2xl ${
                val === idx + 1
                  ? "border-[#10B981]/40 bg-[#0F241D] text-[#6EE7B7]"
                  : "border-[#3B82F6]/30 bg-[#141C33] text-white hover:bg-[#1D2847]"
              }`}
            >
              {val}
            </button>
          )
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 4. 2048
// ============================================================================
function spawn2048(board: number[]): number[] {
  const empties = board.map((v, i) => (v === 0 ? i : -1)).filter((i) => i >= 0);
  if (empties.length === 0) return board;
  const pick = empties[Math.floor(Math.random() * empties.length)];
  const next = [...board];
  next[pick] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function init2048(): number[] {
  return spawn2048(spawn2048(Array(16).fill(0)));
}

function slideLine(line: number[]): { result: number[]; gained: number } {
  const nonZero = line.filter((v) => v !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < nonZero.length; i++) {
    if (nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      merged.push(val);
      gained += val;
      i++;
    } else {
      merged.push(nonZero[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  return { result: merged, gained };
}

function canMove2048(b: number[]): boolean {
  if (b.some((v) => v === 0)) return true;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const v = b[r * 4 + c];
      if (c < 3 && b[r * 4 + c + 1] === v) return true;
      if (r < 3 && b[(r + 1) * 4 + c] === v) return true;
    }
  }
  return false;
}

const TILE_COLORS: Record<number, string> = {
  0: "bg-white/[0.03] text-transparent",
  2: "bg-[#1A2136] text-[#E2E8F0]",
  4: "bg-[#222B45] text-[#F1F5F9]",
  8: "bg-[#2563EB]/75 text-white",
  16: "bg-[#3B82F6] text-white",
  32: "bg-[#6366F1] text-white",
  64: "bg-[#7C3AED] text-white",
  128: "bg-[#9333EA] text-white",
  256: "bg-[#C026D3] text-white",
  512: "bg-[#DB2777] text-white",
  1024: "bg-[#EA580C] text-white",
  2048: "bg-[#F59E0B] text-[#07080D]",
};

export function Game2048({ onFinish }: CommonProps) {
  const [board, setBoard] = useState<number[]>(() => init2048());
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const scoreRef = useRef(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const move = useCallback(
    (dir: "left" | "right" | "up" | "down") => {
      if (over) return;
      let gainedTotal = 0;
      const next = [...board];

      const getLine = (i: number): number[] => {
        if (dir === "left") return [next[i * 4], next[i * 4 + 1], next[i * 4 + 2], next[i * 4 + 3]];
        if (dir === "right") return [next[i * 4 + 3], next[i * 4 + 2], next[i * 4 + 1], next[i * 4]];
        if (dir === "up") return [next[i], next[i + 4], next[i + 8], next[i + 12]];
        return [next[i + 12], next[i + 8], next[i + 4], next[i]];
      };

      const setLine = (i: number, line: number[]) => {
        if (dir === "left") {
          for (let k = 0; k < 4; k++) next[i * 4 + k] = line[k];
        } else if (dir === "right") {
          for (let k = 0; k < 4; k++) next[i * 4 + (3 - k)] = line[k];
        } else if (dir === "up") {
          for (let k = 0; k < 4; k++) next[i + k * 4] = line[k];
        } else {
          for (let k = 0; k < 4; k++) next[i + (3 - k) * 4] = line[k];
        }
      };

      let changed = false;
      for (let i = 0; i < 4; i++) {
        const line = getLine(i);
        const { result, gained } = slideLine(line);
        if (result.some((v, idx) => v !== line[idx])) changed = true;
        gainedTotal += gained;
        setLine(i, result);
      }

      if (!changed) return;
      const spawned = spawn2048(next);
      setBoard(spawned);
      const nextScore = scoreRef.current + gainedTotal;
      scoreRef.current = nextScore;
      setScore(nextScore);
      playSfx(gainedTotal > 0 ? "good" : "tap");

      if (!canMove2048(spawned)) {
        setOver(true);
        playSfx("bad");
        onFinish(nextScore);
      }
    },
    [board, over, onFinish]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); move("left"); }
      if (e.key === "ArrowRight") { e.preventDefault(); move("right"); }
      if (e.key === "ArrowUp") { e.preventDefault(); move("up"); }
      if (e.key === "ArrowDown") { e.preventDefault(); move("down"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [move]);

  const reset = () => {
    setBoard(init2048());
    scoreRef.current = 0;
    setScore(0);
    setOver(false);
  };

  const maxTile = useMemo(() => Math.max(...board), [board]);

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between text-xs text-[#9AA3B8]">
        <span>
          النقاط: <strong className="tabular-nums text-white">{score}</strong>
          <span className="mx-2 opacity-40">·</span>
          أعلى مربع: <strong className="tabular-nums text-[#FBBF24]">{maxTile}</strong>
        </span>
        <button
          type="button"
          onClick={reset}
          className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0E1322] px-2.5 text-xs text-[#CBD5E1] hover:bg-white/[0.06]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          جديد
        </button>
      </div>

      {over && (
        <div className="w-full rounded-xl border border-[#EF4444]/35 bg-[#1B1014] px-4 py-2.5 text-center text-sm font-semibold text-[#FCA5A5]">
          انتهت الحركات! مجموع نقاطك: {score}
        </div>
      )}

      <div
        dir="ltr"
        onTouchStart={(e) => {
          const t = e.touches[0];
          touchStart.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchEnd={(e) => {
          if (!touchStart.current) return;
          const t = e.changedTouches[0];
          const dx = t.clientX - touchStart.current.x;
          const dy = t.clientY - touchStart.current.y;
          touchStart.current = null;
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
          if (Math.abs(dx) > Math.abs(dy)) move(dx > 0 ? "right" : "left");
          else move(dy > 0 ? "down" : "up");
        }}
        className="grid aspect-square w-full touch-none grid-cols-4 gap-2.5 rounded-2xl border border-white/[0.09] bg-[#0A0D16] p-3"
      >
        {board.map((val, idx) => (
          <div
            key={idx}
            className={`flex items-center justify-center rounded-xl font-display font-bold tabular-nums transition-colors ${
              TILE_COLORS[val] ?? "bg-[#F59E0B] text-[#07080D]"
            } ${val >= 1024 ? "text-xl" : "text-2xl"}`}
          >
            {val > 0 ? val : ""}
          </div>
        ))}
      </div>

      <div dir="ltr" className="grid grid-cols-3 gap-2">
        <div />
        <button
          type="button"
          onClick={() => move("up")}
          aria-label="Up"
          className="flex h-12 w-14 items-center justify-center rounded-xl border border-white/[0.1] bg-[#121728] text-white hover:bg-[#1D2540]"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
        <div />
        <button
          type="button"
          onClick={() => move("left")}
          aria-label="Left"
          className="flex h-12 w-14 items-center justify-center rounded-xl border border-white/[0.1] bg-[#121728] text-white hover:bg-[#1D2540]"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => move("down")}
          aria-label="Down"
          className="flex h-12 w-14 items-center justify-center rounded-xl border border-white/[0.1] bg-[#121728] text-white hover:bg-[#1D2540]"
        >
          <ArrowDown className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => move("right")}
          aria-label="Right"
          className="flex h-12 w-14 items-center justify-center rounded-xl border border-white/[0.1] bg-[#121728] text-white hover:bg-[#1D2540]"
        >
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
}
