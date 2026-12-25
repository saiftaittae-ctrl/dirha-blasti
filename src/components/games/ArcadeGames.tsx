import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Play, RotateCcw } from "lucide-react";
import { playSfx, type GameDifficulty } from "./gamesData";

interface CommonProps {
  difficulty: GameDifficulty;
  onFinish: (score: number) => void;
}

// ============================================================================
// 1. SNAKE
// ============================================================================
export function SnakeGame({ difficulty, onFinish }: CommonProps) {
  const size = 16;
  const tickMs = difficulty === "easy" ? 190 : difficulty === "medium" ? 135 : 95;
  const [snake, setSnake] = useState<Array<[number, number]>>([[8, 8], [8, 9]]);
  const [food, setFood] = useState<[number, number]>([4, 5]);
  const [running, setRunning] = useState(false);
  const [over, setOver] = useState(false);
  const [score, setScore] = useState(0);
  const dirRef = useRef<[number, number]>([0, -1]);

  const spawnFood = (body: Array<[number, number]>): [number, number] => {
    for (let i = 0; i < 60; i++) {
      const x = Math.floor(Math.random() * size);
      const y = Math.floor(Math.random() * size);
      if (!body.some(([bx, by]) => bx === x && by === y)) return [x, y];
    }
    return [0, 0];
  };

  const setDir = (d: [number, number]) => {
    const [cx, cy] = dirRef.current;
    if (cx + d[0] === 0 && cy + d[1] === 0) return;
    dirRef.current = d;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowUp") { e.preventDefault(); setDir([0, -1]); }
      if (e.key === "ArrowDown") { e.preventDefault(); setDir([0, 1]); }
      if (e.key === "ArrowLeft") { e.preventDefault(); setDir([-1, 0]); }
      if (e.key === "ArrowRight") { e.preventDefault(); setDir([1, 0]); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!running || over) return;
    const id = window.setInterval(() => {
      setSnake((prev) => {
        const [hx, hy] = prev[0];
        const [dx, dy] = dirRef.current;
        const nx = hx + dx;
        const ny = hy + dy;
        if (nx < 0 || ny < 0 || nx >= size || ny >= size || prev.some(([bx, by]) => bx === nx && by === ny)) {
          setOver(true);
          setRunning(false);
          playSfx("bad");
          onFinish(score);
          return prev;
        }
        const next: Array<[number, number]> = [[nx, ny], ...prev];
        if (nx === food[0] && ny === food[1]) {
          playSfx("good");
          setScore((s) => s + 10);
          setFood(spawnFood(next));
        } else {
          next.pop();
        }
        return next;
      });
    }, tickMs);
    return () => window.clearInterval(id);
  }, [running, over, food, score, tickMs, onFinish]);

  const start = () => {
    dirRef.current = [0, -1];
    setSnake([[8, 8], [8, 9]]);
    setFood([4, 5]);
    setScore(0);
    setOver(false);
    setRunning(true);
  };

  return (
    <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between text-xs text-[#9AA3B8]">
        <span>النقاط: <strong className="tabular-nums text-[#10B981]">{score}</strong></span>
        <button
          type="button"
          onClick={start}
          className="flex h-8 items-center gap-1 rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8]"
        >
          {running ? <RotateCcw className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          {running ? "إعادة" : "ابدأ"}
        </button>
      </div>

      {over && (
        <div className="w-full rounded-xl border border-[#EF4444]/35 bg-[#1B1014] px-4 py-2 text-center text-xs font-semibold text-[#FCA5A5]">
          انتهت اللعبة! نقاطك: {score}
        </div>
      )}

      <div
        dir="ltr"
        className="grid aspect-square w-full overflow-hidden rounded-2xl border border-white/[0.1] bg-[#080B13]"
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}
      >
        {Array.from({ length: size * size }).map((_, idx) => {
          const x = idx % size;
          const y = Math.floor(idx / size);
          const isHead = snake[0]?.[0] === x && snake[0]?.[1] === y;
          const isBody = !isHead && snake.some(([bx, by]) => bx === x && by === y);
          const isFood = food[0] === x && food[1] === y;
          return (
            <div
              key={idx}
              className={`border border-white/[0.02] ${
                isHead
                  ? "rounded-sm bg-[#34D399]"
                  : isBody
                  ? "rounded-sm bg-[#10B981]/75"
                  : isFood
                  ? "rounded-full bg-[#F59E0B]"
                  : ""
              }`}
            />
          );
        })}
      </div>

      <div dir="ltr" className="grid grid-cols-3 gap-2">
        <div />
        <button type="button" onClick={() => setDir([0, -1])} aria-label="Up" className="flex h-12 w-14 items-center justify-center rounded-xl border border-white/[0.1] bg-[#121728] text-white"><ArrowUp className="h-5 w-5" /></button>
        <div />
        <button type="button" onClick={() => setDir([-1, 0])} aria-label="Left" className="flex h-12 w-14 items-center justify-center rounded-xl border border-white/[0.1] bg-[#121728] text-white"><ArrowLeft className="h-5 w-5" /></button>
        <button type="button" onClick={() => setDir([0, 1])} aria-label="Down" className="flex h-12 w-14 items-center justify-center rounded-xl border border-white/[0.1] bg-[#121728] text-white"><ArrowDown className="h-5 w-5" /></button>
        <button type="button" onClick={() => setDir([1, 0])} aria-label="Right" className="flex h-12 w-14 items-center justify-center rounded-xl border border-white/[0.1] bg-[#121728] text-white"><ArrowRight className="h-5 w-5" /></button>
      </div>
    </div>
  );
}

// ============================================================================
// 2. HIGHWAY RACING (Canvas 3-lane dodger)
// ============================================================================
export function RacingGame({ difficulty, onFinish }: CommonProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const laneRef = useRef(1);

  const moveLane = (delta: number) => {
    laneRef.current = Math.max(0, Math.min(2, laneRef.current + delta));
    playSfx("tap");
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") { e.preventDefault(); moveLane(-1); }
      if (e.key === "ArrowRight") { e.preventDefault(); moveLane(1); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!running) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = 300;
    const h = 420;
    let raf = 0;
    let roadOffset = 0;
    let localScore = 0;
    let spawnTimer = 0;
    const baseSpeed = difficulty === "easy" ? 4 : difficulty === "medium" ? 5.5 : 7.2;
    const enemies: Array<{ lane: number; y: number; color: string }> = [];
    const laneX = (lane: number) => 50 + lane * 100;

    const loop = () => {
      roadOffset = (roadOffset + baseSpeed + localScore * 0.01) % 60;
      spawnTimer++;
      if (spawnTimer > Math.max(24, 58 - Math.floor(localScore / 15))) {
        spawnTimer = 0;
        enemies.push({
          lane: Math.floor(Math.random() * 3),
          y: -60,
          color: Math.random() < 0.5 ? "#EF4444" : "#8B5CF6",
        });
      }

      ctx.fillStyle = "#0B0E17";
      ctx.fillRect(0, 0, w, h);

      // Lane stripes
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = 3;
      ctx.setLineDash([28, 32]);
      ctx.lineDashOffset = -roadOffset;
      for (const x of [100, 200]) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      // Update & draw enemies
      let crashed = false;
      for (let i = enemies.length - 1; i >= 0; i--) {
        const e = enemies[i];
        e.y += baseSpeed + localScore * 0.012;
        ctx.fillStyle = e.color;
        ctx.beginPath();
        ctx.roundRect(laneX(e.lane) - 22, e.y, 44, 62, 10);
        ctx.fill();
        ctx.fillStyle = "#0F172A";
        ctx.fillRect(laneX(e.lane) - 16, e.y + 38, 32, 14);

        if (e.lane === laneRef.current && e.y + 58 > h - 92 && e.y < h - 30) {
          crashed = true;
        }
        if (e.y > h + 70) {
          enemies.splice(i, 1);
          localScore += 10;
          setScore(localScore);
        }
      }

      // Draw player car
      const px = laneX(laneRef.current);
      ctx.fillStyle = "#3B82F6";
      ctx.beginPath();
      ctx.roundRect(px - 22, h - 90, 44, 64, 10);
      ctx.fill();
      ctx.fillStyle = "#BFDBFE";
      ctx.fillRect(px - 15, h - 76, 30, 14);

      if (crashed) {
        setRunning(false);
        setOver(true);
        playSfx("bad");
        onFinish(localScore);
        return;
      }

      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, difficulty, onFinish]);

  const start = () => {
    laneRef.current = 1;
    setScore(0);
    setOver(false);
    setRunning(true);
  };

  return (
    <div className="mx-auto flex w-full max-w-xs flex-col items-center gap-3">
      <div className="flex w-full items-center justify-between text-xs text-[#9AA3B8]">
        <span>النقاط: <strong className="tabular-nums text-[#60A5FA]">{score}</strong></span>
        <button type="button" onClick={start} className="flex h-8 items-center gap-1 rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white">
          <Play className="h-3.5 w-3.5" />
          {over ? "إعادة" : running ? "جديد" : "انطلق"}
        </button>
      </div>
      <canvas ref={canvasRef} width={300} height={420} className="w-full rounded-2xl border border-white/[0.1] bg-[#0B0E17]" />
      {over && <p className="text-xs font-semibold text-[#FCA5A5]">تصادم! نتيجتك: {score}</p>}
      <div dir="ltr" className="grid w-full grid-cols-2 gap-3">
        <button type="button" onClick={() => moveLane(-1)} className="flex h-12 items-center justify-center rounded-xl border border-white/[0.1] bg-[#121728] text-white hover:bg-[#1D2540]"><ArrowLeft className="h-5 w-5" /></button>
        <button type="button" onClick={() => moveLane(1)} className="flex h-12 items-center justify-center rounded-xl border border-white/[0.1] bg-[#121728] text-white hover:bg-[#1D2540]"><ArrowRight className="h-5 w-5" /></button>
      </div>
    </div>
  );
}

// ============================================================================
// 3. FOOTBALL PENALTY SHOOTOUT
// ============================================================================
const ZONES = ["أعلى يسار", "أعلى وسط", "أعلى يمين", "أسفل يسار", "أسفل وسط", "أسفل يمين"];

export function PenaltyGame({ difficulty, onFinish }: CommonProps) {
  const [round, setRound] = useState(1);
  const [goals, setGoals] = useState(0);
  const [lastMsg, setLastMsg] = useState<string>("");
  const [keeperZone, setKeeperZone] = useState<number | null>(null);
  const [ballZone, setBallZone] = useState<number | null>(null);
  const [done, setDone] = useState(false);
  const saveChance = difficulty === "easy" ? 0.2 : difficulty === "medium" ? 0.35 : 0.5;

  const shoot = (zone: number) => {
    if (done) return;
    const saved = Math.random() < saveChance;
    const keeper = saved ? zone : (zone + 1 + Math.floor(Math.random() * 4)) % 6;
    setBallZone(zone);
    setKeeperZone(keeper);
    const nextGoals = saved ? goals : goals + 1;
    if (saved) {
      playSfx("bad");
      setLastMsg("تصدى لها الحارس!");
    } else {
      playSfx("good");
      setLastMsg("هدف رائع في الشباك!");
      setGoals(nextGoals);
    }

    if (round >= 5) {
      setDone(true);
      playSfx(nextGoals >= 3 ? "win" : "bad");
      onFinish(nextGoals * 20);
    } else {
      setRound((r) => r + 1);
    }
  };

  const reset = () => {
    setRound(1);
    setGoals(0);
    setLastMsg("");
    setKeeperZone(null);
    setBallZone(null);
    setDone(false);
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4">
      <div className="flex w-full items-center justify-between text-xs text-[#9AA3B8]">
        <span>الركلة: <strong className="tabular-nums text-white">{Math.min(round, 5)}/5</strong></span>
        <span>الأهداف: <strong className="tabular-nums text-[#22C55E]">{goals}</strong></span>
        <button type="button" onClick={reset} className="flex h-8 items-center gap-1 rounded-lg border border-white/[0.1] bg-[#0E1322] px-2.5 text-xs text-[#CBD5E1]">
          <RotateCcw className="h-3.5 w-3.5" /> إعادة
        </button>
      </div>

      <div className="w-full rounded-2xl border-2 border-white/25 bg-gradient-to-b from-[#0E2419] to-[#08150E] p-4">
        <div className="grid grid-cols-3 gap-2.5">
          {ZONES.map((label, idx) => {
            const isKeeper = keeperZone === idx;
            const isBall = ballZone === idx;
            return (
              <button
                key={label}
                type="button"
                disabled={done}
                onClick={() => shoot(idx)}
                className={`flex h-24 flex-col items-center justify-center rounded-xl border text-xs font-medium transition-all ${
                  isKeeper && isBall
                    ? "border-[#EF4444]/60 bg-[#EF4444]/20 text-[#FCA5A5]"
                    : isBall
                    ? "border-[#22C55E]/60 bg-[#22C55E]/25 text-[#A7F3D0]"
                    : isKeeper
                    ? "border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FDE68A]"
                    : "border-white/15 bg-black/20 text-white/80 hover:border-[#22C55E]/70 hover:bg-[#22C55E]/15"
                }`}
              >
                <span className="text-2xl">{isKeeper && isBall ? "🧤" : isBall ? "⚽" : isKeeper ? "🧤" : "＋"}</span>
                <span className="mt-1">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {lastMsg && <p className="text-sm font-semibold text-white">{lastMsg}</p>}
      {done && (
        <div className="w-full rounded-xl border border-[#22C55E]/35 bg-[#0D1E14] px-4 py-3 text-center text-sm font-semibold text-[#86EFAC]">
          انتهت سلسلة الركلات: سجلت {goals} من أصل 5 ({goals * 20} نقطة)
        </div>
      )}
    </div>
  );
}

// ============================================================================
// 4. BASKETBALL FREE THROW
// ============================================================================
export function BasketballGame({ difficulty, onFinish }: CommonProps) {
  const [shots, setShots] = useState(0);
  const [score, setScore] = useState(0);
  const [meter, setMeter] = useState(50);
  const [dir, setDir] = useState(1);
  const [msg, setMsg] = useState("اضغط «رمية» عندما يصل المؤشر للمنطقة الخضراء");
  const [done, setDone] = useState(false);
  const speed = difficulty === "easy" ? 2.2 : difficulty === "medium" ? 3.5 : 5;
  const sweetHalf = difficulty === "easy" ? 13 : difficulty === "medium" ? 9 : 6;

  useEffect(() => {
    if (done) return;
    const id = window.setInterval(() => {
      setMeter((m) => {
        const next = m + dir * speed;
        if (next >= 98) { setDir(-1); return 98; }
        if (next <= 2) { setDir(1); return 2; }
        return next;
      });
    }, 18);
    return () => window.clearInterval(id);
  }, [dir, speed, done]);

  const shoot = () => {
    if (done) return;
    const dist = Math.abs(meter - 50);
    let gained = 0;
    if (dist <= sweetHalf * 0.45) {
      gained = 30;
      setMsg("Swish! رمية ثلاثية مثالية (+30)");
      playSfx("win");
    } else if (dist <= sweetHalf) {
      gained = 20;
      setMsg("سلة جميلة (+20)");
      playSfx("good");
    } else {
      setMsg("أخطأت الحلقة، حاول مجدداً!");
      playSfx("bad");
    }
    const nextScore = score + gained;
    const nextShots = shots + 1;
    setScore(nextScore);
    setShots(nextShots);
    if (nextShots >= 6) {
      setDone(true);
      onFinish(nextScore);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-4 rounded-2xl border border-white/[0.09] bg-[#0B0F1A] p-6">
      <div className="flex w-full items-center justify-between text-xs text-[#9AA3B8]">
        <span>الرميات: <strong className="tabular-nums text-white">{shots}/6</strong></span>
        <span>النقاط: <strong className="tabular-nums text-[#F97316]">{score}</strong></span>
      </div>

      <div className="text-6xl">🏀</div>
      <p className="text-center text-sm font-medium text-[#E2E8F0]">{msg}</p>

      <div dir="ltr" className="relative h-8 w-full overflow-hidden rounded-full border border-white/[0.12] bg-[#070910]">
        <div
          className="absolute top-0 bottom-0 bg-[#22C55E]/35"
          style={{ left: `${50 - sweetHalf}%`, width: `${sweetHalf * 2}%` }}
        />
        <div
          className="absolute top-0 bottom-0 w-1.5 -translate-x-1/2 rounded-full bg-white shadow"
          style={{ left: `${meter}%` }}
        />
      </div>

      {!done ? (
        <button type="button" onClick={shoot} className="h-12 w-full rounded-xl bg-[#F97316] text-sm font-bold text-[#07080D] hover:bg-[#FB923C]">
          ارمِ الكرة الآن
        </button>
      ) : (
        <button
          type="button"
          onClick={() => {
            setShots(0);
            setScore(0);
            setDone(false);
            setMsg("جولة جديدة! ركّز على المنتصف.");
          }}
          className="h-11 rounded-xl bg-[#2563EB] px-6 text-xs font-semibold text-white"
        >
          العب مجدداً
        </button>
      )}
    </div>
  );
}

// ============================================================================
// 5. BRICK BREAKER (Canvas)
// ============================================================================
export function BreakoutGame({ difficulty, onFinish }: CommonProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [running, setRunning] = useState(false);
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);
  const paddleXRef = useRef(125);

  useEffect(() => {
    if (!running) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = 320;
    const h = 380;
    const paddleW = difficulty === "easy" ? 84 : difficulty === "medium" ? 68 : 56;
    let bx = w / 2;
    let by = h - 50;
    let vx = (difficulty === "hard" ? 3.8 : 2.9) * (Math.random() < 0.5 ? 1 : -1);
    let vy = difficulty === "hard" ? -4.1 : -3.2;
    let localScore = 0;
    const rows = 4;
    const cols = 6;
    const brickW = 46;
    const brickH = 18;
    const bricks: Array<{ x: number; y: number; alive: boolean; color: string }> = [];
    const palette = ["#7C3AED", "#3B82F6", "#06B6D4", "#10B981"];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        bricks.push({ x: 10 + c * 50, y: 36 + r * 26, alive: true, color: palette[r % palette.length] });
      }
    }

    let raf = 0;
    const loop = () => {
      bx += vx;
      by += vy;
      if (bx < 7 || bx > w - 7) vx = -vx;
      if (by < 7) vy = -vy;

      // Paddle bounce
      if (by >= h - 28 && by <= h - 16 && bx >= paddleXRef.current && bx <= paddleXRef.current + paddleW && vy > 0) {
        vy = -Math.abs(vy);
        const rel = (bx - (paddleXRef.current + paddleW / 2)) / (paddleW / 2);
        vx = rel * 4.2;
        playSfx("tap");
      }

      // Bricks
      for (const b of bricks) {
        if (!b.alive) continue;
        if (bx >= b.x && bx <= b.x + brickW && by >= b.y && by <= b.y + brickH) {
          b.alive = false;
          vy = -vy;
          localScore += 15;
          setScore(localScore);
          playSfx("good");
          break;
        }
      }

      if (bricks.every((b) => !b.alive)) {
        setRunning(false);
        setOver(true);
        playSfx("win");
        onFinish(localScore + 100);
        return;
      }

      if (by > h + 10) {
        setRunning(false);
        setOver(true);
        playSfx("bad");
        onFinish(localScore);
        return;
      }

      ctx.fillStyle = "#090C14";
      ctx.fillRect(0, 0, w, h);

      for (const b of bricks) {
        if (!b.alive) continue;
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.roundRect(b.x, b.y, brickW, brickH, 5);
        ctx.fill();
      }

      ctx.fillStyle = "#E2E8F0";
      ctx.beginPath();
      ctx.roundRect(paddleXRef.current, h - 22, paddleW, 10, 5);
      ctx.fill();

      ctx.fillStyle = "#F59E0B";
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, difficulty, onFinish]);

  const handlePointer = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = ((clientX - rect.left) / rect.width) * 320;
    paddleXRef.current = Math.max(0, Math.min(252, x - 34));
  };

  return (
    <div className="mx-auto flex w-full max-w-xs flex-col items-center gap-3">
      <div className="flex w-full items-center justify-between text-xs text-[#9AA3B8]">
        <span>النقاط: <strong className="tabular-nums text-[#A78BFA]">{score}</strong></span>
        <button
          type="button"
          onClick={() => {
            setScore(0);
            setOver(false);
            setRunning(true);
          }}
          className="flex h-8 items-center gap-1 rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white"
        >
          <Play className="h-3.5 w-3.5" /> {over ? "إعادة" : "ابدأ"}
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={320}
        height={380}
        onMouseMove={(e) => handlePointer(e.clientX)}
        onTouchMove={(e) => handlePointer(e.touches[0].clientX)}
        className="w-full touch-none rounded-2xl border border-white/[0.1] bg-[#090C14]"
      />
      <p className="text-[11px] text-[#7A859E]">حرّك الماوس أو إصبعك على الشاشة لتحريك المضرب</p>
    </div>
  );
}

// ============================================================================
// 6. REACTION SPEED (lower ms is better)
// ============================================================================
export function ReactionGame({ onFinish }: CommonProps) {
  const [phase, setPhase] = useState<"idle" | "wait" | "go" | "early" | "result">("idle");
  const [ms, setMs] = useState<number | null>(null);
  const startRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const cleanup = () => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
  };

  useEffect(() => cleanup, []);

  const begin = () => {
    cleanup();
    setPhase("wait");
    const delay = 1400 + Math.random() * 2400;
    timerRef.current = window.setTimeout(() => {
      startRef.current = performance.now();
      setPhase("go");
    }, delay);
  };

  const handleTap = () => {
    if (phase === "idle" || phase === "early" || phase === "result") {
      begin();
      return;
    }
    if (phase === "wait") {
      cleanup();
      playSfx("bad");
      setPhase("early");
      return;
    }
    if (phase === "go") {
      const elapsed = Math.round(performance.now() - startRef.current);
      setMs(elapsed);
      setPhase("result");
      playSfx(elapsed < 320 ? "win" : "good");
      onFinish(elapsed);
    }
  };

  const bg =
    phase === "wait"
      ? "bg-[#7F1D1D] border-[#EF4444]/60"
      : phase === "go"
      ? "bg-[#065F46] border-[#10B981]/80"
      : "bg-[#0E1322] border-white/[0.12]";

  return (
    <button
      type="button"
      onClick={handleTap}
      className={`mx-auto flex h-64 w-full max-w-md flex-col items-center justify-center rounded-2xl border-2 p-6 text-center transition-colors ${bg}`}
    >
      {phase === "idle" && <p className="text-lg font-bold text-white">اضغط هنا للبدء</p>}
      {phase === "wait" && <p className="text-lg font-bold text-[#FECACA]">انتظر اللون الأخضر...</p>}
      {phase === "go" && <p className="text-2xl font-bold text-[#A7F3D0]">اضغط الآن!</p>}
      {phase === "early" && <p className="text-lg font-bold text-[#FDE68A]">مبكر جداً! اضغط لإعادة المحاولة</p>}
      {phase === "result" && (
        <>
          <p className="font-display text-5xl font-bold text-white tabular-nums">{ms} ms</p>
          <p className="mt-2 text-xs text-[#A7F3D0]">اضغط للعب مرة أخرى وتحطيم رقمك</p>
        </>
      )}
    </button>
  );
}

// ============================================================================
// 7. TARGET TAP
// ============================================================================
export function TargetTapGame({ difficulty, onFinish }: CommonProps) {
  const [running, setRunning] = useState(false);
  const [timeLeft, setTimeLeft] = useState(25);
  const [score, setScore] = useState(0);
  const [pos, setPos] = useState({ x: 50, y: 50 });
  const targetSize = difficulty === "easy" ? 56 : difficulty === "medium" ? 44 : 34;

  const moveTarget = useCallback(() => {
    setPos({
      x: 12 + Math.random() * 76,
      y: 14 + Math.random() * 72,
    });
  }, []);

  useEffect(() => {
    if (!running) return;
    if (timeLeft <= 0) {
      setRunning(false);
      playSfx("win");
      onFinish(score);
      return;
    }
    const id = window.setTimeout(() => setTimeLeft((t) => t - 1), 1000);
    return () => window.clearTimeout(id);
  }, [running, timeLeft, score, onFinish]);

  const hit = () => {
    if (!running) return;
    playSfx("tap");
    setScore((s) => s + 10);
    moveTarget();
  };

  return (
    <div className="mx-auto flex w-full max-w-md flex-col items-center gap-3">
      <div className="flex w-full items-center justify-between text-xs text-[#9AA3B8]">
        <span>الوقت: <strong className="tabular-nums text-white">{timeLeft}s</strong></span>
        <span>النقاط: <strong className="tabular-nums text-[#F87171]">{score}</strong></span>
        <button
          type="button"
          onClick={() => {
            setScore(0);
            setTimeLeft(25);
            moveTarget();
            setRunning(true);
          }}
          className="flex h-8 items-center gap-1 rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white"
        >
          <Play className="h-3.5 w-3.5" /> {running ? "إعادة" : "ابدأ"}
        </button>
      </div>

      <div className="relative h-72 w-full overflow-hidden rounded-2xl border border-white/[0.1] bg-[#080B13]">
        {running ? (
          <button
            type="button"
            onClick={hit}
            aria-label="Target"
            className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-white/80 bg-[#EF4444] shadow-lg transition-transform active:scale-90"
            style={{
              left: `${pos.x}%`,
              top: `${pos.y}%`,
              width: targetSize,
              height: targetSize,
            }}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-[#9AA3B8]">
            {score > 0 ? `أنهيت الجولة بـ ${score} نقطة!` : "اضغط «ابدأ» وأصب الأهداف بأسرع ما يمكن"}
          </div>
        )}
      </div>
    </div>
  );
}
