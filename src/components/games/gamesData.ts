export type GameCategory = "all" | "board" | "puzzle" | "quiz" | "arcade" | "favorites";
export type GameDifficulty = "easy" | "medium" | "hard";

export type GameId =
  | "chess"
  | "checkers"
  | "tictactoe"
  | "sudoku"
  | "memory"
  | "sliding"
  | "game2048"
  | "wordguess"
  | "quiz_general"
  | "quiz_football"
  | "math_rush"
  | "snake"
  | "racing"
  | "penalty"
  | "basketball"
  | "breakout"
  | "reaction"
  | "target_tap";

export interface GameMeta {
  id: GameId;
  titleAr: string;
  titleEn: string;
  category: Exclude<GameCategory, "all" | "favorites">;
  desc: string;
  accent: string;
  multiplayerLocal?: boolean;
  supportsDifficulty: boolean;
  scoreUnit?: "pts" | "ms" | "wins";
  lowerIsBetter?: boolean;
  glyph: string;
}

export const GAMES_CATALOG: GameMeta[] = [
  { id: "chess", titleAr: "الشطرنج", titleEn: "Chess", category: "board", desc: "مباراة شطرنج كاملة ضد الذكاء الاصطناعي أو لاعب آخر محلياً.", accent: "#3B82F6", multiplayerLocal: true, supportsDifficulty: true, scoreUnit: "wins", glyph: "♚" },
  { id: "checkers", titleAr: "الداما", titleEn: "Checkers", category: "board", desc: "الداما الكلاسيكية مع القفز والتتويج واللعب ضد الكمبيوتر أو صديق.", accent: "#8B5CF6", multiplayerLocal: true, supportsDifficulty: true, scoreUnit: "wins", glyph: "◉" },
  { id: "tictactoe", titleAr: "إكس أو", titleEn: "Tic Tac Toe", category: "board", desc: "تحدى خوارزمية Minimax الذكية أو العب مع صديق على نفس الجهاز.", accent: "#60A5FA", multiplayerLocal: true, supportsDifficulty: true, scoreUnit: "wins", glyph: "✕" },
  { id: "sudoku", titleAr: "سودوكو", titleEn: "Sudoku", category: "puzzle", desc: "ألغاز 9×9 حقيقية بـ 3 مستويات صعوبة مع تلميح وفحص الأخطاء.", accent: "#10B981", supportsDifficulty: true, scoreUnit: "pts", glyph: "9" },
  { id: "memory", titleAr: "لعبة الذاكرة", titleEn: "Memory Match", category: "puzzle", desc: "طابق البطاقات المتشابهة بأقل عدد من المحاولات.", accent: "#A78BFA", supportsDifficulty: true, scoreUnit: "pts", glyph: "◈" },
  { id: "sliding", titleAr: "لغز الأرقام", titleEn: "15-Puzzle", category: "puzzle", desc: "رتّب المربعات الرقمية بالترتيب الصحيح في أقل حركات.", accent: "#38BDF8", supportsDifficulty: true, scoreUnit: "pts", glyph: "⊞" },
  { id: "game2048", titleAr: "2048", titleEn: "2048", category: "puzzle", desc: "ادمج الأرقام المتشابهة باللمس أو الأسهم للوصول إلى 2048.", accent: "#F59E0B", supportsDifficulty: false, scoreUnit: "pts", glyph: "2²" },
  { id: "wordguess", titleAr: "لعبة الكلمات", titleEn: "Word Guess", category: "quiz", desc: "خمّن الكلمة السرية بالعربية أو الإنجليزية في 6 محاولات.", accent: "#7C3AED", supportsDifficulty: true, scoreUnit: "pts", glyph: "أب" },
  { id: "quiz_general", titleAr: "معلومات عامة", titleEn: "General Quiz", category: "quiz", desc: "أسئلة ثقافية وعلمية وجغرافية بالعربية مع شرح الإجابة.", accent: "#2563EB", supportsDifficulty: true, scoreUnit: "pts", glyph: "؟" },
  { id: "quiz_football", titleAr: "تحدي كرة القدم", titleEn: "Football Trivia", category: "quiz", desc: "أسئلة عن أسود الأطلس والبطولة العالمية ودوري الأبطال.", accent: "#22C55E", supportsDifficulty: true, scoreUnit: "pts", glyph: "⚽" },
  { id: "math_rush", titleAr: "الحساب السريع", titleEn: "Math Rush", category: "quiz", desc: "اختبر سرعتك في العمليات الذهنية قبل انتهاء الوقت.", accent: "#EC4899", supportsDifficulty: true, scoreUnit: "pts", glyph: "±" },
  { id: "snake", titleAr: "الثعبان", titleEn: "Snake", category: "arcade", desc: "اللعبة الكلاسيكية بسرعة متصاعدة وأزرار لمس للهاتف.", accent: "#10B981", supportsDifficulty: true, scoreUnit: "pts", glyph: "∿" },
  { id: "racing", titleAr: "سباق السيارات", titleEn: "Highway Racer", category: "arcade", desc: "تفادَ السيارات واجمع نقاط النيترو على الطريق السريع.", accent: "#3B82F6", supportsDifficulty: true, scoreUnit: "pts", glyph: "▲" },
  { id: "penalty", titleAr: "ركلات الترجيح", titleEn: "Football Penalty", category: "arcade", desc: "سدد 5 ركلات جزاء ضد حارس المرمى وسجل أكبر عدد من الأهداف.", accent: "#22C55E", supportsDifficulty: true, scoreUnit: "pts", glyph: "🥅" },
  { id: "basketball", titleAr: "رميات كرة السلة", titleEn: "Basketball Hoops", category: "arcade", desc: "اضبط الزاوية والقوة وأدخل الكرة في السلة لتحقيق السلسلة.", accent: "#F97316", supportsDifficulty: true, scoreUnit: "pts", glyph: "◉" },
  { id: "breakout", titleAr: "كسر المكعبات", titleEn: "Brick Breaker", category: "arcade", desc: "ارتداد الكرة وتحطيم الجدار الملون بمستويات متجددة.", accent: "#A78BFA", supportsDifficulty: true, scoreUnit: "pts", glyph: "▬" },
  { id: "reaction", titleAr: "سرعة رد الفعل", titleEn: "Reaction Speed", category: "arcade", desc: "اضغط لحظة تحول اللون الأخضر وقِس سرعتك بالملي ثانية.", accent: "#06B6D4", supportsDifficulty: false, scoreUnit: "ms", lowerIsBetter: true, glyph: "⚡" },
  { id: "target_tap", titleAr: "ضرب الهدف", titleEn: "Target Tap", category: "arcade", desc: "اضغط على الأهداف المتتالية بسرعة لرفع المضاعف والنتيجة.", accent: "#EF4444", supportsDifficulty: true, scoreUnit: "pts", glyph: "◎" },
];

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  check: (p: GameProgress) => boolean;
}

export interface GameProgress {
  favorites: GameId[];
  highScores: Partial<Record<GameId, number>>;
  plays: Partial<Record<GameId, number>>;
  totalPlays: number;
  dailyCompletedDate?: string;
}

const STORAGE_KEY = "dirha_blasti_games_v1";

export function loadGameProgress(): GameProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { favorites: [], highScores: {}, plays: {}, totalPlays: 0 };
    const parsed = JSON.parse(raw) as Partial<GameProgress>;
    return {
      favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
      highScores: parsed.highScores ?? {},
      plays: parsed.plays ?? {},
      totalPlays: Number(parsed.totalPlays ?? 0),
      dailyCompletedDate: parsed.dailyCompletedDate,
    };
  } catch {
    return { favorites: [], highScores: {}, plays: {}, totalPlays: 0 };
  }
}

export function saveGameProgress(next: GameProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: "first_play", title: "البداية", desc: "العب أول لعبة في المركز", check: (p) => p.totalPlays >= 1 },
  { id: "explorer_5", title: "مستكشف", desc: "جرّب 5 ألعاب مختلفة", check: (p) => Object.keys(p.plays).length >= 5 },
  { id: "veteran_15", title: "لاعب متمرس", desc: "أكمل 15 جولة لعب", check: (p) => p.totalPlays >= 15 },
  { id: "daily_hero", title: "بطل اليوم", desc: "أكمل التحدي اليومي", check: (p) => Boolean(p.dailyCompletedDate) },
  { id: "football_fan", title: "عاشق المستديرة", desc: "سجل 40+ نقطة في تحدي الكرة", check: (p) => (p.highScores.quiz_football ?? 0) >= 40 },
  { id: "strategist", title: "المخطط", desc: "فُز في الشطرنج أو الداما", check: (p) => (p.highScores.chess ?? 0) >= 1 || (p.highScores.checkers ?? 0) >= 1 },
  { id: "speed_demon", title: "برق", desc: "رد فعل أسرع من 320ms", check: (p) => (p.highScores.reaction ?? 9999) <= 320 },
  { id: "collector", title: "قائمة مفضلة", desc: "أضف 3 ألعاب للمفضلة", check: (p) => p.favorites.length >= 3 },
];

export function getTodayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getDailyChallengeGame(): GameMeta {
  const day = Math.floor(Date.now() / 86_400_000);
  return GAMES_CATALOG[day % GAMES_CATALOG.length];
}

// Gentle Web Audio API synthesized sound effects
let audioCtx: AudioContext | null = null;
export function playSfx(kind: "tap" | "good" | "bad" | "win"): void {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    if (!audioCtx) audioCtx = new Ctx();
    if (audioCtx.state === "suspended") void audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    const now = audioCtx.currentTime;

    if (kind === "tap") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(520, now);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.085);
    } else if (kind === "good") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.07);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === "bad") {
      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(220, now);
      osc.frequency.linearRampToValueAtTime(140, now + 0.16);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.start(now);
      osc.stop(now + 0.19);
    } else {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(523, now);
      osc.frequency.setValueAtTime(659, now + 0.09);
      osc.frequency.setValueAtTime(784, now + 0.18);
      osc.frequency.setValueAtTime(1046, now + 0.27);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.start(now);
      osc.stop(now + 0.52);
    }
  } catch {
    // Ignore audio errors
  }
}

export interface QuizQuestion {
  q: string;
  options: string[];
  answer: number;
  explain: string;
}

export const GENERAL_QUIZ: QuizQuestion[] = [
  { q: "ما هي عاصمة المغرب؟", options: ["الدار البيضاء", "الرباط", "فاس", "مراكش"], answer: 1, explain: "الرباط هي العاصمة الإدارية للمملكة المغربية." },
  { q: "أي كوكب يُعرف بالكوكب الأحمر؟", options: ["الزهرة", "المريخ", "المشتري", "عطارد"], answer: 1, explain: "لون المريخ الأحمر سببه أكسيد الحديد على سطحه." },
  { q: "ما هي أكبر قارة في العالم من حيث المساحة؟", options: ["إفريقيا", "أمريكا الشمالية", "آسيا", "أوروبا"], answer: 2, explain: "آسيا هي أكبر قارات الأرض مساحة وسكاناً." },
  { q: "كم عدد قلوب الأخطبوط؟", options: ["واحد", "اثنان", "ثلاثة", "أربعة"], answer: 2, explain: "يمتلك الأخطبوط ثلاثة قلوب ودمه أزرق اللون." },
  { q: "ما هي أقدم جامعة ما زالت تعمل في العالم؟", options: ["الأزهر", "أكسفورد", "القرويين", "بولونيا"], answer: 2, explain: "جامعة القرويين في فاس تأسست سنة 859م على يد فاطمة الفهرية." },
  { q: "ما هو العنصر الكيميائي الذي رمزه Au؟", options: ["الفضة", "الذهب", "النحاس", "الحديد"], answer: 1, explain: "Au مشتق من الكلمة اللاتينية Aurum وتعني الذهب." },
  { q: "كم عدد ألوان قوس قزح الأساسية؟", options: ["5", "6", "7", "8"], answer: 2, explain: "سبعة ألوان: الأحمر، البرتقالي، الأصفر، الأخضر، الأزرق، النيلي، البنفسجي." },
  { q: "ما هو أطول نهر في العالم؟", options: ["الأمازون", "النيل", "الميسيسيبي", "اليانغتسي"], answer: 1, explain: "يُعد نهر النيل في إفريقيا الأطول بحوالي 6650 كم." },
  { q: "ما هي أسرع حيوانات البر؟", options: ["الأسد", "الفهد الصياد", "الغزال", "النمر"], answer: 1, explain: "الفهد (الشيتا) تصل سرعته إلى أكثر من 110 كم/ساعة." },
  { q: "في أي دولة تقع مدينة البتراء الأثرية؟", options: ["مصر", "لبنان", "الأردن", "سوريا"], answer: 2, explain: "البتراء المدينة الوردية تقع جنوب المملكة الأردنية." },
  { q: "ما وحدة قياس شدة التيار الكهربائي؟", options: ["الفولت", "الأوم", "الأمبير", "الواط"], answer: 2, explain: "تقاس شدة التيار الكهربائي بوحدة الأمبير." },
  { q: "كم عدد الكواكب في المجموعة الشمسية؟", options: ["7", "8", "9", "10"], answer: 1, explain: "ثمانية كواكب بعد إعادة تصنيف بلوتو ككوكب قزم." },
];

export const FOOTBALL_QUIZ: QuizQuestion[] = [
  { q: "في أي عام وصل المنتخب المغربي إلى نصف نهائي كأس العالم؟", options: ["2014", "2018", "2022", "1998"], answer: 2, explain: "أصبح المغرب أول منتخب عربي وإفريقي يبلغ نصف نهائي المونديال في قطر 2022." },
  { q: "من هو النادي الأكثر تتويجاً بدوري أبطال أوروبا؟", options: ["برشلونة", "بايرن ميونخ", "ريال مدريد", "ميلان"], answer: 2, explain: "ريال مدريد هو صاحب الرقم القياسي التاريخي في البطولة." },
  { q: "ما هو لقب المنتخب المغربي لكرة القدم؟", options: ["نسور قرطاج", "أسود الأطلس", "محاربو الصحراء", "الفراعنة"], answer: 1, explain: "يُلقب المنتخب المغربي بأسود الأطلس." },
  { q: "كم عدد اللاعبين الأساسيين لكل فريق داخل الملعب؟", options: ["9", "10", "11", "12"], answer: 2, explain: "يدخل كل فريق بـ 11 لاعباً أساسياً بما فيهم حارس المرمى." },
  { q: "أي دولة استضافت كأس العالم 2022؟", options: ["روسيا", "قطر", "البرازيل", "فرنسا"], answer: 1, explain: "نُظمت نسخة 2022 لأول مرة في الشرق الأوسط بدولة قطر." },
  { q: "من سجل هدف الفوز التاريخي للمغرب ضد البرتغال في ربع نهائي 2022؟", options: ["حكيم زياش", "أشرف حكيمي", "يوسف النصيري", "سفيان بوفال"], answer: 2, explain: "ارتقى يوسف النصيري وسجل رأسية تاريخية حسمت التأهل لنصف النهائي." },
  { q: "كم مدة الشوط الواحد في مباراة كرة القدم الرسمية؟", options: ["40 دقيقة", "45 دقيقة", "50 دقيقة", "35 دقيقة"], answer: 1, explain: "المباراة تتكون من شوطين مدة كل منهما 45 دقيقة زائد الوقت بدل الضائع." },
  { q: "من هو حارس المغرب الذي تألق بتصدياته في ركلات ترجيح إسبانيا 2022؟", options: ["منير المحمدي", "ياسين بونو", "أنس الزنيتي", "المهدي بنعبيد"], answer: 1, explain: "ياسين بونو تصدى لركلتين وقاد المغرب لربع النهائي." },
  { q: "كم مرة فازت البرازيل بكأس العالم؟", options: ["3 مرات", "4 مرات", "5 مرات", "6 مرات"], answer: 2, explain: "البرازيل تتصدر المنتخبات بـ 5 ألقاب مونديالية." },
  { q: "أي نادٍ مغربي يُلقب بـ «النسور الخضر»؟", options: ["الوداد", "الرجاء الرياضي", "الجيش الملكي", "نهضة بركان"], answer: 1, explain: "نادي الرجاء الرياضي من الدار البيضاء يُلقب بالنسور الخضر." },
  { q: "من فاز بالكرة الذهبية في عام 2023؟", options: ["هالاند", "مبابي", "ليونيل ميسي", "بنزيما"], answer: 2, explain: "تُوج ليونيل ميسي بالكرة الذهبية الثامنة في مسيرته." },
  { q: "ما لون البطاقة التي تؤدي إلى طرد اللاعب مباشرة؟", options: ["صفراء", "حمراء", "زرقاء", "خضراء"], answer: 1, explain: "البطاقة الحمراء تعني الطرد الفوري من المباراة." },
];

export const ARABIC_WORDS_5 = [
  "سلامة",
  "مدرسة",
  "حديقة",
  "سيارة",
  "مدينة",
  "كتابة",
  "الرباط",
  "مغربي",
  "كرةقدم",
  "أبطال",
  "شمسنا",
  "طائرة",
  "سعادة",
  "بطولة",
  "رياضة",
  "مباراة",
].filter((w) => Array.from(w).length === 5);

export const ENGLISH_WORDS_5 = [
  "ATLAS",
  "CLOUD",
  "DREAM",
  "FLAME",
  "GOALS",
  "LIGHT",
  "MUSIC",
  "OCEAN",
  "POWER",
  "SCORE",
  "SMART",
  "SPARK",
  "SPEED",
  "STONE",
  "TRAIN",
  "WORLD",
];
