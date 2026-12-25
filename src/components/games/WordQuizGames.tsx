import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, RotateCcw, XCircle } from "lucide-react";
import {
  ARABIC_WORDS_5,
  ENGLISH_WORDS_5,
  playSfx,
  type GameDifficulty,
  type QuizQuestion,
} from "./gamesData";

interface CommonProps {
  difficulty: GameDifficulty;
  onFinish: (score: number) => void;
}

// ============================================================================
// 1. WORD GUESS (Arabic & English 5-letter word game)
// ============================================================================
type LetterState = "correct" | "present" | "absent";

function evaluateGuess(guess: string, target: string): LetterState[] {
  const g = Array.from(guess);
  const t = Array.from(target);
  const res: LetterState[] = Array(5).fill("absent");
  const used = Array(5).fill(false);

  for (let i = 0; i < 5; i++) {
    if (g[i] === t[i]) {
      res[i] = "correct";
      used[i] = true;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (res[i] === "correct") continue;
    const found = t.findIndex((ch, idx) => !used[idx] && ch === g[i]);
    if (found >= 0) {
      res[i] = "present";
      used[found] = true;
    }
  }
  return res;
}

export function WordGuessGame({ difficulty, onFinish }: CommonProps) {
  const [lang, setLang] = useState<"ar" | "en">("ar");
  const [target, setTarget] = useState(() => ARABIC_WORDS_5[Math.floor(Math.random() * ARABIC_WORDS_5.length)]);
  const [guesses, setGuesses] = useState<string[]>([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const maxAttempts = difficulty === "easy" ? 7 : difficulty === "medium" ? 6 : 5;

  const pickNew = useCallback((nextLang: "ar" | "en") => {
    const bank = nextLang === "ar" ? ARABIC_WORDS_5 : ENGLISH_WORDS_5;
    setTarget(bank[Math.floor(Math.random() * bank.length)]);
    setGuesses([]);
    setInput("");
    setError("");
  }, []);

  const lastWon = guesses.length > 0 && guesses[guesses.length - 1] === target;
  const lost = !lastWon && guesses.length >= maxAttempts;

  const submitGuess = (e: React.FormEvent) => {
    e.preventDefault();
    if (lastWon || lost) return;
    const clean = lang === "en" ? input.trim().toUpperCase() : input.trim();
    const chars = Array.from(clean);
    if (chars.length !== 5) {
      setError("أدخل كلمة من 5 أحرف بالضبط.");
      return;
    }
    setError("");
    const next = [...guesses, clean];
    setGuesses(next);
    setInput("");
    if (clean === target) {
      playSfx("win");
      onFinish(Math.max(40, (maxAttempts - next.length + 1) * 40));
    } else if (next.length >= maxAttempts) {
      playSfx("bad");
      onFinish(0);
    } else {
      playSfx("tap");
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between">
        <div className="flex gap-1 rounded-lg bg-[#090B12] p-1">
          {(["ar", "en"] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => {
                setLang(l);
                pickNew(l);
              }}
              className={`rounded-md px-3 py-1 text-xs font-medium whitespace-nowrap ${
                lang === l ? "bg-[#2563EB] text-white" : "text-[#8C98B2] hover:text-white"
              }`}
            >
              {l === "ar" ? "عربي" : "English"}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => pickNew(lang)}
          className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0E1322] px-2.5 text-xs text-[#CBD5E1] hover:bg-white/[0.06]"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          كلمة جديدة
        </button>
      </div>

      <div dir={lang === "ar" ? "rtl" : "ltr"} className="flex w-full flex-col gap-2">
        {Array.from({ length: maxAttempts }).map((_, rowIdx) => {
          const word = guesses[rowIdx];
          const states = word ? evaluateGuess(word, target) : null;
          const chars = word ? Array.from(word) : Array(5).fill("");
          return (
            <div key={rowIdx} className="grid grid-cols-5 gap-2">
              {chars.map((ch, colIdx) => {
                const st = states?.[colIdx];
                return (
                  <div
                    key={colIdx}
                    className={`flex h-12 items-center justify-center rounded-xl border text-lg font-bold transition-colors ${
                      st === "correct"
                        ? "border-[#10B981]/60 bg-[#10B981]/25 text-[#A7F3D0]"
                        : st === "present"
                        ? "border-[#F59E0B]/60 bg-[#F59E0B]/25 text-[#FDE68A]"
                        : st === "absent"
                        ? "border-white/[0.07] bg-white/[0.04] text-[#7D88A3]"
                        : "border-white/[0.1] bg-[#0B0F1A] text-white"
                    }`}
                  >
                    {ch}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>

      {lastWon && (
        <div className="w-full rounded-xl border border-[#10B981]/30 bg-[#0D1A16] px-4 py-2.5 text-center text-sm font-semibold text-[#6EE7B7]">
          ممتاز! الكلمة الصحيحة هي: {target}
        </div>
      )}
      {lost && (
        <div className="w-full rounded-xl border border-[#EF4444]/35 bg-[#1B1014] px-4 py-2.5 text-center text-sm font-semibold text-[#FCA5A5]">
          انتهت المحاولات! الكلمة كانت: {target}
        </div>
      )}

      {!lastWon && !lost && (
        <form onSubmit={submitGuess} className="flex w-full gap-2">
          <input
            dir={lang === "ar" ? "rtl" : "ltr"}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            maxLength={5}
            placeholder={lang === "ar" ? "اكتب كلمة من 5 أحرف..." : "Type 5-letter word..."}
            className="h-11 flex-1 rounded-xl border border-white/[0.12] bg-[#0B0F1A] px-3.5 text-sm text-white placeholder-[#68738A] focus:border-[#3B82F6]/60 focus:outline-none"
          />
          <button
            type="submit"
            className="h-11 rounded-xl bg-[#2563EB] px-5 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap"
          >
            تحقق
          </button>
        </form>
      )}
      {error && <p className="text-xs text-[#FCA5A5]">{error}</p>}
      <p className="text-center text-[11px] text-[#7A859E]">
        الأخضر: حرف ومكان صحيح · الأصفر: حرف موجود بمكان آخر
      </p>
    </div>
  );
}

// ============================================================================
// 2. QUIZ GAME (General Knowledge & Football Trivia)
// ============================================================================
interface QuizProps extends CommonProps {
  questions: QuizQuestion[];
  title: string;
}

export function QuizGame({ questions, title, difficulty, onFinish }: QuizProps) {
  const count = difficulty === "easy" ? 6 : difficulty === "medium" ? 8 : Math.min(12, questions.length);
  const [deck, setDeck] = useState<QuizQuestion[]>(() =>
    [...questions].sort(() => Math.random() - 0.5).slice(0, count)
  );
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);

  const reset = useCallback(() => {
    setDeck([...questions].sort(() => Math.random() - 0.5).slice(0, count));
    setIdx(0);
    setPicked(null);
    setScore(0);
    setDone(false);
  }, [questions, count]);

  useEffect(() => {
    reset();
  }, [reset]);

  const current = deck[idx];

  const handlePick = (optIdx: number) => {
    if (picked !== null || !current) return;
    setPicked(optIdx);
    const correct = optIdx === current.answer;
    if (correct) {
      playSfx("good");
      setScore((s) => s + 10);
    } else {
      playSfx("bad");
    }
  };

  const nextQuestion = () => {
    if (idx + 1 >= deck.length) {
      setDone(true);
      playSfx("win");
      onFinish(score);
    } else {
      setIdx((i) => i + 1);
      setPicked(null);
    }
  };

  if (done) {
    const maxScore = deck.length * 10;
    return (
      <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-white/[0.09] bg-[#0B0F1A] p-6 text-center">
        <p className="text-xs text-[#9AA3B8]">{title}</p>
        <p className="font-display text-4xl font-bold text-white tabular-nums">
          {score} / {maxScore}
        </p>
        <p className="text-sm text-[#CBD5E1]">
          {score >= maxScore * 0.8
            ? "نتيجة ممتازة! معلوماتك قوية جداً."
            : score >= maxScore * 0.5
            ? "أداء جيد! يمكنك تحطيم رقمك في الجولة القادمة."
            : "محاولة رائعة! جرّب جولة جديدة لتتعلم المزيد."}
        </p>
        <button
          type="button"
          onClick={reset}
          className="flex h-10 items-center gap-2 rounded-xl bg-[#2563EB] px-5 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
        >
          <RotateCcw className="h-4 w-4" />
          جولة جديدة
        </button>
      </div>
    );
  }

  if (!current) return null;

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4">
      <div className="flex items-center justify-between text-xs text-[#9AA3B8]">
        <span>
          السؤال <strong className="tabular-nums text-white">{idx + 1}</strong> من {deck.length}
        </span>
        <span>
          النقاط: <strong className="tabular-nums text-[#60A5FA]">{score}</strong>
        </span>
      </div>

      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
        <div
          className="h-full bg-[#2563EB] transition-all"
          style={{ width: `${((idx + 1) / deck.length) * 100}%` }}
        />
      </div>

      <div className="rounded-2xl border border-white/[0.09] bg-[#0B0F1A] p-5">
        <h3 className="text-base font-semibold leading-relaxed text-white sm:text-lg">
          {current.q}
        </h3>
        <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {current.options.map((opt, optIdx) => {
            const isPicked = picked === optIdx;
            const isAnswer = optIdx === current.answer;
            let cls = "border-white/[0.09] bg-[#101627] text-[#E2E8F0] hover:border-[#3B82F6]/50";
            if (picked !== null) {
              if (isAnswer) cls = "border-[#10B981]/60 bg-[#0D231B] text-[#A7F3D0]";
              else if (isPicked) cls = "border-[#EF4444]/60 bg-[#231015] text-[#FCA5A5]";
              else cls = "border-white/[0.05] bg-[#0C101B] text-[#68738A]";
            }
            return (
              <button
                key={opt}
                type="button"
                onClick={() => handlePick(optIdx)}
                disabled={picked !== null}
                className={`flex min-h-[48px] items-center justify-between gap-2 rounded-xl border px-4 py-3 text-start text-sm font-medium transition-colors ${cls}`}
              >
                <span>{opt}</span>
                {picked !== null && isAnswer && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#10B981]" />}
                {picked !== null && isPicked && !isAnswer && <XCircle className="h-4 w-4 shrink-0 text-[#EF4444]" />}
              </button>
            );
          })}
        </div>

        {picked !== null && (
          <div className="mt-4 flex flex-col gap-3 border-t border-white/[0.07] pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-[#CBD5E1]">{current.explain}</p>
            <button
              type="button"
              onClick={nextQuestion}
              className="h-10 shrink-0 rounded-xl bg-[#2563EB] px-5 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap"
            >
              {idx + 1 >= deck.length ? "عرض النتيجة" : "السؤال التالي"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ============================================================================
// 3. MATH RUSH
// ============================================================================
function makeMathProblem(difficulty: GameDifficulty): {
  prompt: string;
  answer: number;
  options: number[];
} {
  const max = difficulty === "easy" ? 15 : difficulty === "medium" ? 30 : 60;
  const ops = difficulty === "easy" ? ["+", "-"] : ["+", "-", "×"];
  const op = ops[Math.floor(Math.random() * ops.length)];
  let a = 1 + Math.floor(Math.random() * max);
  let b = 1 + Math.floor(Math.random() * (op === "×" ? 12 : max));
  if (op === "-" && b > a) [a, b] = [b, a];
  const answer = op === "+" ? a + b : op === "-" ? a - b : a * b;
  const set = new Set<number>([answer]);
  while (set.size < 4) {
    const delta = (Math.floor(Math.random() * 9) + 1) * (Math.random() < 0.5 ? 1 : -1);
    const cand = Math.max(0, answer + delta);
    set.add(cand);
  }
  return {
    prompt: `${a} ${op} ${b} = ؟`,
    answer,
    options: Array.from(set).sort(() => Math.random() - 0.5),
  };
}

export function MathRushGame({ difficulty, onFinish }: CommonProps) {
  const [running, setRunning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(45);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [problem, setProblem] = useState(() => makeMathProblem(difficulty));
  const [finished, setFinished] = useState(false);

  useEffect(() => {
    if (!running) return;
    if (timeLeft <= 0) {
      setRunning(false);
      setFinished(true);
      playSfx("win");
      onFinish(score);
      return;
    }
    const id = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
  }, [running, timeLeft, score, onFinish]);

  const start = () => {
    setScore(0);
    setStreak(0);
    setTimeLeft(45);
    setFinished(false);
    setProblem(makeMathProblem(difficulty));
    setRunning(true);
  };

  const answer = (val: number) => {
    if (!running) return;
    if (val === problem.answer) {
      playSfx("good");
      const bonus = streak >= 3 ? 15 : 10;
      setScore((s) => s + bonus);
      setStreak((st) => st + 1);
    } else {
      playSfx("bad");
      setStreak(0);
    }
    setProblem(makeMathProblem(difficulty));
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between text-xs text-[#9AA3B8]">
        <span>
          الوقت: <strong className={`tabular-nums ${timeLeft <= 10 ? "text-[#F87171]" : "text-white"}`}>{timeLeft}s</strong>
        </span>
        <span>
          السلسلة: <strong className="tabular-nums text-[#FBBF24]">{streak}×</strong>
          <span className="mx-2 opacity-40">·</span>
          النقاط: <strong className="tabular-nums text-[#60A5FA]">{score}</strong>
        </span>
      </div>

      {!running ? (
        <div className="w-full rounded-2xl border border-white/[0.09] bg-[#0B0F1A] p-6 text-center">
          <p className="text-sm text-[#CBD5E1]">
            {finished
              ? `انتهى الوقت! سجلت ${score} نقطة في 45 ثانية.`
              : "أجب عن أكبر عدد من العمليات الذهنية في 45 ثانية."}
          </p>
          <button
            type="button"
            onClick={start}
            className="mt-4 h-11 rounded-xl bg-[#2563EB] px-6 text-sm font-semibold text-white hover:bg-[#1D4ED8]"
          >
            {finished ? "العب مجدداً" : "ابدأ التحدي"}
          </button>
        </div>
      ) : (
        <div className="w-full rounded-2xl border border-white/[0.09] bg-[#0B0F1A] p-6 text-center">
          <p dir="ltr" className="font-display text-4xl font-bold text-white tabular-nums">
            {problem.prompt}
          </p>
          <div dir="ltr" className="mt-6 grid grid-cols-2 gap-3">
            {problem.options.map((opt) => (
              <button
                key={opt}
                type="button"
                onClick={() => answer(opt)}
                className="flex h-14 items-center justify-center rounded-xl border border-white/[0.1] bg-[#141C33] font-display text-2xl font-bold text-white tabular-nums hover:border-[#3B82F6]/60 hover:bg-[#1E2A4A]"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
