import { useMemo, useState } from "react";
import { ArrowRight, Flame, Search, Star, Trophy } from "lucide-react";
import {
  ACHIEVEMENTS,
  FOOTBALL_QUIZ,
  GAMES_CATALOG,
  GENERAL_QUIZ,
  getDailyChallengeGame,
  getTodayKey,
  loadGameProgress,
  saveGameProgress,
  type GameCategory,
  type GameDifficulty,
  type GameId,
  type GameMeta,
  type GameProgress,
} from "./games/gamesData";
import { CheckersGame, ChessGame, TicTacToeGame } from "./games/BoardGames";
import { Game2048, MemoryGame, SlidingPuzzleGame, SudokuGame } from "./games/PuzzleGames";
import { MathRushGame, QuizGame, WordGuessGame } from "./games/WordQuizGames";
import {
  BasketballGame,
  BreakoutGame,
  PenaltyGame,
  RacingGame,
  ReactionGame,
  SnakeGame,
  TargetTapGame,
} from "./games/ArcadeGames";

const CATEGORY_TABS: Array<{ id: GameCategory; label: string }> = [
  { id: "all", label: "الكل (18)" },
  { id: "board", label: "اللوح والاستراتيجية" },
  { id: "puzzle", label: "الألغاز والذكاء" },
  { id: "quiz", label: "الكلمات والثقافة" },
  { id: "arcade", label: "الرياضة والأركيد" },
  { id: "favorites", label: "المفضلة" },
];

export function GamesCenterView() {
  const [progress, setProgress] = useState<GameProgress>(() => loadGameProgress());
  const [category, setCategory] = useState<GameCategory>("all");
  const [search, setSearch] = useState("");
  const [activeId, setActiveId] = useState<GameId | null>(null);
  const [difficulty, setDifficulty] = useState<GameDifficulty>("medium");

  const dailyGame = useMemo(() => getDailyChallengeGame(), []);
  const todayKey = getTodayKey();
  const dailyDone = progress.dailyCompletedDate === todayKey;

  const activeGame = useMemo(
    () => GAMES_CATALOG.find((g) => g.id === activeId) ?? null,
    [activeId]
  );

  const unlockedCount = useMemo(
    () => ACHIEVEMENTS.filter((a) => a.check(progress)).length,
    [progress]
  );

  const filteredGames = useMemo(() => {
    const q = search.trim().toLowerCase();
    return GAMES_CATALOG.filter((g) => {
      if (category === "favorites" && !progress.favorites.includes(g.id)) return false;
      if (category !== "all" && category !== "favorites" && g.category !== category) return false;
      if (
        q &&
        !g.titleAr.toLowerCase().includes(q) &&
        !g.titleEn.toLowerCase().includes(q) &&
        !g.desc.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [category, search, progress.favorites]);

  const toggleFavorite = (id: GameId) => {
    setProgress((prev) => {
      const exists = prev.favorites.includes(id);
      const next: GameProgress = {
        ...prev,
        favorites: exists ? prev.favorites.filter((x) => x !== id) : [...prev.favorites, id],
      };
      saveGameProgress(next);
      return next;
    });
  };

  const recordScore = (game: GameMeta, score: number) => {
    setProgress((prev) => {
      const currentBest = prev.highScores[game.id];
      const isBetter =
        currentBest === undefined ||
        (game.lowerIsBetter ? score < currentBest : score > currentBest);
      const next: GameProgress = {
        ...prev,
        highScores: {
          ...prev.highScores,
          [game.id]: isBetter ? score : currentBest,
        },
        plays: {
          ...prev.plays,
          [game.id]: (prev.plays[game.id] ?? 0) + 1,
        },
        totalPlays: prev.totalPlays + 1,
        dailyCompletedDate:
          game.id === dailyGame.id ? todayKey : prev.dailyCompletedDate,
      };
      saveGameProgress(next);
      return next;
    });
  };

  const renderActiveGame = (game: GameMeta) => {
    const common = {
      difficulty,
      onFinish: (score: number) => recordScore(game, score),
    };
    switch (game.id) {
      case "chess": return <ChessGame {...common} />;
      case "checkers": return <CheckersGame {...common} />;
      case "tictactoe": return <TicTacToeGame {...common} />;
      case "sudoku": return <SudokuGame {...common} />;
      case "memory": return <MemoryGame {...common} />;
      case "sliding": return <SlidingPuzzleGame {...common} />;
      case "game2048": return <Game2048 {...common} />;
      case "wordguess": return <WordGuessGame {...common} />;
      case "quiz_general": return <QuizGame {...common} questions={GENERAL_QUIZ} title="تحدي المعلومات العامة" />;
      case "quiz_football": return <QuizGame {...common} questions={FOOTBALL_QUIZ} title="تحدي كرة القدم" />;
      case "math_rush": return <MathRushGame {...common} />;
      case "snake": return <SnakeGame {...common} />;
      case "racing": return <RacingGame {...common} />;
      case "penalty": return <PenaltyGame {...common} />;
      case "basketball": return <BasketballGame {...common} />;
      case "breakout": return <BreakoutGame {...common} />;
      case "reaction": return <ReactionGame {...common} />;
      case "target_tap": return <TargetTapGame {...common} />;
    }
  };

  if (activeGame) {
    const best = progress.highScores[activeGame.id];
    const isFav = progress.favorites.includes(activeGame.id);
    return (
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-6">
        <div className="mx-auto max-w-4xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveId(null)}
                className="flex h-9 items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#0E1322] px-3 text-xs font-medium text-[#CBD5E1] hover:bg-white/[0.06] whitespace-nowrap"
              >
                <ArrowRight className="h-4 w-4" />
                العودة للألعاب
              </button>
              <div>
                <h2 className="text-base font-bold text-white sm:text-lg">
                  {activeGame.glyph} {activeGame.titleAr}
                </h2>
                <p className="text-xs text-[#8C98B2]">
                  {activeGame.titleEn}
                  {best !== undefined && (
                    <>
                      <span className="mx-1.5 opacity-40">·</span>
                      أفضل نتيجة: <strong className="tabular-nums text-[#FBBF24]">{best} {activeGame.scoreUnit}</strong>
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {activeGame.supportsDifficulty && (
                <div className="flex gap-1 rounded-lg bg-[#090B12] p-1">
                  {([
                    { id: "easy", label: "سهل" },
                    { id: "medium", label: "متوسط" },
                    { id: "hard", label: "صعب" },
                  ] as const).map((d) => (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => setDifficulty(d.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                        difficulty === d.id
                          ? "bg-[#2563EB] text-white"
                          : "text-[#8C98B2] hover:text-white"
                      }`}
                    >
                      {d.label}
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                onClick={() => toggleFavorite(activeGame.id)}
                aria-label="Favorite"
                className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                  isFav
                    ? "border-[#F59E0B]/50 bg-[#F59E0B]/15 text-[#FBBF24]"
                    : "border-white/[0.1] bg-[#0E1322] text-[#7D88A3] hover:text-white"
                }`}
              >
                <Star className={`h-4 w-4 ${isFav ? "fill-current" : ""}`} />
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/[0.08] bg-[#0A0E18]/90 p-4 sm:p-6">
            {renderActiveGame(activeGame)}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6 sm:px-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {/* Header & stats */}
        <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h2 className="text-xl font-bold text-white sm:text-2xl">مركز الألعاب والتحديات</h2>
            <p className="mt-1 text-sm text-[#9AA3B8]">
              18 لعبة حقيقية قابلة للعب مباشرة بدون إعلانات — ذكاء، كرة قدم، لوح، ألغاز وأركيد.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#9AA3B8]">
            <span>الجولات: <strong className="tabular-nums text-white">{progress.totalPlays}</strong></span>
            <span className="opacity-30">·</span>
            <span>الإنجازات: <strong className="tabular-nums text-[#FBBF24]">{unlockedCount}/{ACHIEVEMENTS.length}</strong></span>
            <span className="opacity-30">·</span>
            <span>المفضلة: <strong className="tabular-nums text-[#60A5FA]">{progress.favorites.length}</strong></span>
          </div>
        </div>

        {/* Daily challenge */}
        <div className="flex flex-col gap-4 rounded-2xl border border-[#7C3AED]/30 bg-gradient-to-l from-[#1A1230] to-[#0E1324] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#7C3AED]/20 text-xl text-[#C4B5FD]">
              <Flame className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-[#C4B5FD]">
                التحدي اليومي {dailyDone ? "· مكتمل ✓" : "· متاح اليوم"}
              </p>
              <h3 className="mt-0.5 text-base font-bold text-white">
                {dailyGame.glyph} {dailyGame.titleAr} — {dailyGame.titleEn}
              </h3>
              <p className="mt-0.5 text-xs text-[#B6BFCF]">{dailyGame.desc}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveId(dailyGame.id)}
            className="h-10 shrink-0 rounded-xl bg-[#7C3AED] px-5 text-xs font-semibold text-white hover:bg-[#6D28D9] whitespace-nowrap"
          >
            {dailyDone ? "العب مجدداً" : "ابدأ تحدي اليوم"}
          </button>
        </div>

        {/* Search & categories */}
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {CATEGORY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`h-9 shrink-0 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                  category === tab.id
                    ? "bg-[#2563EB] text-white"
                    : "border border-white/[0.08] bg-[#0B0F1A] text-[#9AA3B8] hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
            <Search className="pointer-events-none absolute top-1/2 start-3 h-4 w-4 -translate-y-1/2 text-[#68738A]" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث عن لعبة..."
              className="h-9 w-full rounded-lg border border-white/[0.09] bg-[#0B0F1A] ps-9 pe-3 text-xs text-white placeholder-[#68738A] focus:border-[#3B82F6]/60 focus:outline-none"
            />
          </div>
        </div>

        {/* Games grid */}
        {filteredGames.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.07] bg-[#0B0E17] p-8 text-center text-sm text-[#8C98B2]">
            لا توجد ألعاب مطابقة لبحثك حالياً.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {filteredGames.map((game) => {
              const isFav = progress.favorites.includes(game.id);
              const best = progress.highScores[game.id];
              return (
                <div
                  key={game.id}
                  className="group flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-4 transition-colors hover:border-[#3B82F6]/45 hover:bg-[#0F1424]"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-xl font-bold text-white"
                        style={{ backgroundColor: `${game.accent}26`, color: game.accent }}
                      >
                        {game.glyph}
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleFavorite(game.id)}
                        aria-label="Toggle favorite"
                        className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
                          isFav ? "text-[#FBBF24]" : "text-[#5B657A] hover:text-white"
                        }`}
                      >
                        <Star className={`h-4 w-4 ${isFav ? "fill-current" : ""}`} />
                      </button>
                    </div>
                    <h3 className="mt-3 text-base font-bold text-white">
                      {game.titleAr}
                    </h3>
                    <p className="text-[11px] text-[#7A859E]">
                      {game.titleEn}
                      {game.multiplayerLocal && " · لاعب أو لاعبان"}
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-[#9AA3B8]">{game.desc}</p>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-white/[0.06] pt-3">
                    <span className="text-[11px] text-[#7A859E] tabular-nums">
                      {best !== undefined ? `الأفضل: ${best} ${game.scoreUnit}` : "لم تُلعب بعد"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveId(game.id)}
                      className="h-8 rounded-lg bg-[#2563EB] px-4 text-xs font-semibold text-white hover:bg-[#1D4ED8] whitespace-nowrap"
                    >
                      العب الآن
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Achievements */}
        <section className="rounded-2xl border border-white/[0.08] bg-[#0B0E17] p-5">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Trophy className="h-4 w-4 text-[#FBBF24]" />
            <span>الإنجازات والأوسمة ({unlockedCount}/{ACHIEVEMENTS.length})</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {ACHIEVEMENTS.map((a) => {
              const unlocked = a.check(progress);
              return (
                <div
                  key={a.id}
                  className={`rounded-xl border p-3 ${
                    unlocked
                      ? "border-[#F59E0B]/40 bg-[#1B160B] text-white"
                      : "border-white/[0.06] bg-[#080B12] text-[#68738A]"
                  }`}
                >
                  <p className="text-xs font-semibold">{a.title}</p>
                  <p className="mt-1 text-[11px] leading-snug opacity-80">{a.desc}</p>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
