import { execFile, spawn } from "child_process";
import fs from "fs";
import path from "path";
import type {
  EditorCaptionAnimation,
  EditorCaptionStyle,
  EditorColorEffect,
  EditorFitMode,
  EditorMediaAsset,
  EditorMusicTrack,
  EditorPosition,
  EditorProject,
  EditorTargetFormat,
  EditorTransitionType,
  SilenceRange,
  SubtitleCue,
  TitleOverlay,
} from "../shared/types.ts";
import {
  EDITOR_EXPORTS_DIR,
  EDITOR_JOBS_DIR,
  EDITOR_MEDIA_DIR,
  EDITOR_MUSIC_DIR,
  ensureEditorDirs,
  getEditorMusic,
  safeResolveInside,
  upsertEditorMusic,
} from "./store.ts";

function runExecFile(
  bin: string,
  args: string[],
  timeoutMs = 120_000
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    execFile(
      bin,
      args,
      { timeout: timeoutMs, maxBuffer: 24 * 1024 * 1024 },
      (err, stdout, stderr) => {
        if (err) {
          const detail = String(stderr || stdout || err.message).slice(-600);
          reject(new Error(`${bin} failed: ${detail}`));
          return;
        }
        resolve({ stdout: String(stdout ?? ""), stderr: String(stderr ?? "") });
      }
    );
  });
}

function runFfmpegWithProgress(params: {
  args: string[];
  totalDurationSec: number;
  onProgress: (ratio: number) => void;
  timeoutMs?: number;
}): Promise<void> {
  const { args, totalDurationSec, onProgress, timeoutMs = 420_000 } = params;
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", ["-y", "-hide_banner", "-progress", "pipe:1", "-nostats", ...args], {
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stderrTail = "";
    let stdoutBuf = "";
    let settled = false;

    const timer = setTimeout(() => {
      if (!settled) {
        settled = true;
        child.kill("SIGKILL");
        reject(new Error("FFmpeg processing timed out."));
      }
    }, timeoutMs);

    child.stdout.on("data", (chunk: Buffer) => {
      stdoutBuf += chunk.toString("utf8");
      const lines = stdoutBuf.split(/\r?\n/);
      stdoutBuf = lines.pop() ?? "";
      for (const line of lines) {
        if (line.startsWith("out_time_us=")) {
          const us = Number(line.slice("out_time_us=".length).trim());
          if (Number.isFinite(us) && us >= 0 && totalDurationSec > 0) {
            const sec = us / 1_000_000;
            onProgress(Math.max(0, Math.min(0.99, sec / totalDurationSec)));
          }
        }
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      stderrTail += chunk.toString("utf8");
      if (stderrTail.length > 2400) {
        stderrTail = stderrTail.slice(-2400);
      }
    });

    child.on("error", (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`FFmpeg exited with code ${code}: ${stderrTail.slice(-600)}`));
        return;
      }
      onProgress(1);
      resolve();
    });
  });
}

export interface MediaProbeInfo {
  duration: number;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  codec: string;
}

export async function probeMedia(filePath: string): Promise<MediaProbeInfo> {
  const { stdout } = await runExecFile(
    "ffprobe",
    [
      "-v",
      "quiet",
      "-print_format",
      "json",
      "-show_format",
      "-show_streams",
      filePath,
    ],
    20_000
  );

  const json = JSON.parse(stdout) as {
    format?: { duration?: string };
    streams?: Array<{
      codec_type?: string;
      codec_name?: string;
      width?: number;
      height?: number;
      r_frame_rate?: string;
      avg_frame_rate?: string;
      duration?: string;
    }>;
  };

  const streams = json.streams ?? [];
  const videoStream = streams.find((s) => s.codec_type === "video");
  const audioStream = streams.find((s) => s.codec_type === "audio");

  const rawDuration = Number(json.format?.duration ?? videoStream?.duration ?? audioStream?.duration ?? 0);
  const fpsStr = videoStream?.avg_frame_rate || videoStream?.r_frame_rate || "30/1";
  const [num, den] = fpsStr.split("/").map(Number);
  const fps = den && Number.isFinite(num / den) && num / den > 0 ? Math.round((num / den) * 100) / 100 : 30;

  return {
    duration: Number.isFinite(rawDuration) && rawDuration > 0 ? Math.round(rawDuration * 100) / 100 : 0,
    width: videoStream?.width ?? 0,
    height: videoStream?.height ?? 0,
    fps,
    hasAudio: Boolean(audioStream),
    codec: videoStream?.codec_name ?? audioStream?.codec_name ?? "unknown",
  };
}

export async function extractThumbnail(
  videoPath: string,
  outPath: string,
  atSec = 0.5
): Promise<void> {
  await runExecFile(
    "ffmpeg",
    [
      "-y",
      "-hide_banner",
      "-loglevel",
      "error",
      "-ss",
      String(Math.max(0, atSec)),
      "-i",
      videoPath,
      "-frames:v",
      "1",
      "-vf",
      "scale=640:-2",
      "-q:v",
      "4",
      outPath,
    ],
    20_000
  );
}

export async function detectSilences(
  filePath: string,
  durationSec: number,
  noiseDb = -32,
  minDurationSec = 0.55
): Promise<SilenceRange[]> {
  return new Promise((resolve) => {
    execFile(
      "ffmpeg",
      [
        "-hide_banner",
        "-i",
        filePath,
        "-vn",
        "-af",
        `silencedetect=noise=${noiseDb}dB:d=${minDurationSec}`,
        "-f",
        "null",
        "-",
      ],
      { timeout: 60_000, maxBuffer: 12 * 1024 * 1024 },
      (_err, _stdout, stderr) => {
        const text = String(stderr ?? "");
        const ranges: SilenceRange[] = [];
        let openStart: number | null = null;
        for (const line of text.split(/\r?\n/)) {
          const startMatch = line.match(/silence_start:\s*([0-9.]+)/);
          if (startMatch) {
            openStart = Number(startMatch[1]);
          }
          const endMatch = line.match(/silence_end:\s*([0-9.]+)/);
          if (endMatch && openStart !== null) {
            const end = Math.min(durationSec, Number(endMatch[1]));
            if (end - openStart >= 0.35) {
              ranges.push({
                start: Math.round(openStart * 100) / 100,
                end: Math.round(end * 100) / 100,
              });
            }
            openStart = null;
          }
        }
        if (openStart !== null && durationSec - openStart >= 0.35) {
          ranges.push({
            start: Math.round(openStart * 100) / 100,
            end: Math.round(durationSec * 100) / 100,
          });
        }
        resolve(ranges);
      }
    );
  });
}

export async function extractWaveform(filePath: string, bars = 56): Promise<number[]> {
  return new Promise((resolve) => {
    const child = spawn(
      "ffmpeg",
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        filePath,
        "-vn",
        "-ac",
        "1",
        "-ar",
        "8000",
        "-f",
        "s16le",
        "-",
      ],
      { stdio: ["ignore", "pipe", "ignore"] }
    );
    const chunks: Buffer[] = [];
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
      resolve(new Array(bars).fill(0.15));
    }, 25_000);

    child.stdout.on("data", (d: Buffer) => chunks.push(d));
    child.on("error", () => {
      clearTimeout(timer);
      resolve(new Array(bars).fill(0.15));
    });
    child.on("close", () => {
      clearTimeout(timer);
      const buf = Buffer.concat(chunks);
      const totalSamples = Math.floor(buf.length / 2);
      if (totalSamples < bars) {
        resolve(new Array(bars).fill(0.1));
        return;
      }
      const bucketSize = Math.floor(totalSamples / bars);
      const peaks: number[] = [];
      let maxRms = 0.001;
      for (let i = 0; i < bars; i++) {
        let sumSq = 0;
        const start = i * bucketSize;
        const step = Math.max(1, Math.floor(bucketSize / 200));
        let count = 0;
        for (let s = start; s < start + bucketSize; s += step) {
          const val = buf.readInt16LE(s * 2) / 32768;
          sumSq += val * val;
          count++;
        }
        const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
        peaks.push(rms);
        if (rms > maxRms) maxRms = rms;
      }
      resolve(peaks.map((p) => Math.round(Math.max(0.06, Math.min(1, p / maxRms)) * 100) / 100));
    });
  });
}

export async function extractAudioClipForAi(
  videoPath: string,
  outMp3Path: string,
  maxSeconds = 180
): Promise<boolean> {
  try {
    await runExecFile(
      "ffmpeg",
      [
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        videoPath,
        "-vn",
        "-t",
        String(maxSeconds),
        "-ac",
        "1",
        "-ar",
        "16000",
        "-b:a",
        "32k",
        outMp3Path,
      ],
      60_000
    );
    return fs.existsSync(outMp3Path) && fs.statSync(outMp3Path).size > 200;
  } catch {
    return false;
  }
}

export async function extractKeyframesForAi(
  videoPath: string,
  outDir: string,
  durationSec: number,
  maxFrames = 5
): Promise<Array<{ time: number; dataBase64: string }>> {
  const frames: Array<{ time: number; dataBase64: string }> = [];
  const count = Math.max(1, Math.min(maxFrames, durationSec < 4 ? 2 : maxFrames));
  for (let i = 0; i < count; i++) {
    const ratio = count === 1 ? 0.5 : (i + 0.5) / count;
    const t = Math.max(0, Math.min(Math.max(0, durationSec - 0.1), durationSec * ratio));
    const outFile = safeResolveInside(outDir, `kf_${i}.jpg`);
    try {
      await runExecFile(
        "ffmpeg",
        [
          "-y",
          "-hide_banner",
          "-loglevel",
          "error",
          "-ss",
          t.toFixed(2),
          "-i",
          videoPath,
          "-frames:v",
          "1",
          "-vf",
          "scale=480:-2",
          "-q:v",
          "6",
          outFile,
        ],
        20_000
      );
      if (fs.existsSync(outFile)) {
        const b64 = fs.readFileSync(outFile).toString("base64");
        frames.push({ time: Math.round(t * 10) / 10, dataBase64: b64 });
      }
    } catch {
      // Skip individual frame extraction error
    }
  }
  return frames;
}

const BUILTIN_TRACKS: Array<{
  id: string;
  name: string;
  mood: string;
  fileName: string;
  duration: number;
  expr: string;
  af: string;
}> = [
  {
    id: "mus_cinematic_horizon",
    name: "Horizon Ambient",
    mood: "سينمائي هادئ",
    fileName: "builtin-horizon-ambient.wav",
    duration: 24,
    // Warm A-minor atmospheric pad with gentle swells
    expr: "0.22*(sin(2*PI*110*t)+0.55*sin(2*PI*164.81*t)+0.4*sin(2*PI*220*t)+0.35*sin(2*PI*261.63*t))*(0.55+0.45*sin(2*PI*t/6))",
    af: "lowpass=f=900,aecho=0.8:0.85:420|680:0.35|0.25,afade=t=in:st=0:d=2,afade=t=out:st=21:d=3,volume=0.55",
  },
  {
    id: "mus_modern_corp",
    name: "Clean Focus",
    mood: "احترافي عصري",
    fileName: "builtin-clean-focus.wav",
    duration: 24,
    // Soft uplifting major-7 harmonic shimmer pulse
    expr: "0.18*(sin(2*PI*130.81*t)+0.5*sin(2*PI*196*t)+0.4*sin(2*PI*246.94*t)+0.3*sin(2*PI*329.63*t))*(0.65+0.35*sin(2*PI*t*1.0))",
    af: "lowpass=f=1200,aecho=0.75:0.7:280:0.3,afade=t=in:st=0:d=1.5,afade=t=out:st=21:d=3,volume=0.52",
  },
  {
    id: "mus_lofi_velvet",
    name: "Midnight Lo-Fi",
    mood: "لو-فاي دافئ",
    fileName: "builtin-midnight-lofi.wav",
    duration: 24,
    // Gentle Fmaj7 to Dm9 mellow chord motion
    expr: "0.2*(sin(2*PI*(174.61-44*mod(floor(t/4),2))*t)+0.5*sin(2*PI*(220-45.4*mod(floor(t/4),2))*t)+0.4*sin(2*PI*261.63*t)+0.3*sin(2*PI*329.63*t))*(0.55+0.45*pow(max(0,sin(2*PI*t*0.75)),2))",
    af: "lowpass=f=750,aecho=0.8:0.75:350:0.32,afade=t=in:st=0:d=1.5,afade=t=out:st=21:d=3,volume=0.55",
  },
  {
    id: "mus_reels_pulse",
    name: "Reels Pulse",
    mood: "إيقاع سريع للمونتاج",
    fileName: "builtin-reels-pulse.wav",
    duration: 20,
    // Subtle rhythmic 120 BPM soft bass pulse + warm chord shimmer
    expr: "0.24*sin(2*PI*65.41*t)*exp(-7*mod(t,0.5))+0.14*(sin(2*PI*196*t)+0.6*sin(2*PI*246.94*t)+0.45*sin(2*PI*293.66*t))*(0.5+0.5*sin(2*PI*t*2))",
    af: "lowpass=f=1400,aecho=0.6:0.5:250:0.22,afade=t=in:st=0:d=0.8,afade=t=out:st=18:d=2,volume=0.58",
  },
];

let builtinMusicPromise: Promise<void> | null = null;

export async function ensureBuiltinMusicTracks(): Promise<EditorMusicTrack[]> {
  ensureEditorDirs();
  if (!builtinMusicPromise) {
    builtinMusicPromise = (async () => {
      for (const spec of BUILTIN_TRACKS) {
        const outPath = safeResolveInside(EDITOR_MUSIC_DIR, spec.fileName);
        if (!fs.existsSync(outPath)) {
          try {
            await runExecFile(
              "ffmpeg",
              [
                "-y",
                "-hide_banner",
                "-loglevel",
                "error",
                "-f",
                "lavfi",
                "-i",
                `aevalsrc='${spec.expr}':s=44100:d=${spec.duration}`,
                "-af",
                spec.af,
                "-ac",
                "2",
                outPath,
              ],
              30_000
            );
          } catch (err) {
            console.error("Failed to synthesize builtin track %s:", spec.id, err);
            continue;
          }
        }
        const stat = fs.statSync(outPath);
        upsertEditorMusic({
          id: spec.id,
          name: spec.name,
          mood: spec.mood,
          fileName: spec.fileName,
          duration: spec.duration,
          sizeBytes: stat.size,
          source: "builtin",
          license: "DIRHA BLASTI Original (Royalty-Free)",
          createdAt: "2026-01-01T00:00:00.000Z",
        });
      }
    })();
  }
  await builtinMusicPromise;
  return getEditorMusic();
}

function getTargetDimensions(
  format: EditorTargetFormat,
  resolution: "720p" | "1080p",
  firstAsset?: EditorMediaAsset
): { width: number; height: number } {
  const shortSide = resolution === "720p" ? 720 : 1080;
  const longSide = resolution === "720p" ? 1280 : 1920;

  switch (format) {
    case "tiktok":
    case "reels":
    case "shorts":
      return { width: shortSide, height: longSide };
    case "youtube":
      return { width: longSide, height: shortSide };
    case "square":
      return { width: shortSide, height: shortSide };
    case "original":
    default: {
      const sw = firstAsset?.width || 1280;
      const sh = firstAsset?.height || 720;
      if (sh > sw) {
        const ratio = sw / sh;
        const h = Math.min(sh, longSide);
        const w = Math.max(320, Math.round((h * ratio) / 2) * 2);
        return { width: w, height: Math.round(h / 2) * 2 };
      }
      const ratio = sw / Math.max(1, sh);
      const w = Math.min(sw, longSide);
      const h = Math.max(320, Math.round((w / ratio) / 2) * 2);
      return { width: Math.round(w / 2) * 2, height: h };
    }
  }
}

function buildAtempoChain(speed: number): string {
  const clamped = Math.max(0.25, Math.min(4.0, speed));
  const filters: string[] = [];
  let rem = clamped;
  while (rem < 0.5) {
    filters.push("atempo=0.5");
    rem /= 0.5;
  }
  while (rem > 2.0) {
    filters.push("atempo=2.0");
    rem /= 2.0;
  }
  filters.push(`atempo=${rem.toFixed(4)}`);
  return filters.join(",");
}

function colorEffectFilters(effect: EditorColorEffect): string[] {
  switch (effect) {
    case "cinematic":
      return ["eq=contrast=1.12:saturation=0.92:brightness=-0.02", "colorbalance=rs=-0.04:gs=-0.01:bs=0.06:rh=0.05:gh=0.02:bh=-0.04"];
    case "vivid":
      return ["eq=contrast=1.14:saturation=1.32:brightness=0.02"];
    case "warm":
      return ["colorbalance=rs=0.08:gs=0.03:bs=-0.07:rh=0.07:bh=-0.05", "eq=saturation=1.08"];
    case "cool":
      return ["colorbalance=rs=-0.06:gs=0.01:bs=0.09:rh=-0.04:bh=0.07"];
    case "vintage":
      return ["curves=vintage", "eq=contrast=0.96:saturation=0.82", "vignette=PI/5"];
    case "bw":
      return ["hue=s=0", "eq=contrast=1.18:brightness=0.01"];
    case "vignette":
      return ["vignette=PI/4"];
    case "sharpen":
      return ["unsharp=5:5:1.1:5:5:0.0", "eq=contrast=1.06"];
    case "none":
    default:
      return [];
  }
}

function hexToAssColor(hex: string, alphaHex = "00"): string {
  const clean = (hex || "#FFFFFF").replace(/[^0-9a-fA-F]/g, "");
  const full = clean.length === 6 ? clean : "FFFFFF";
  const r = full.slice(0, 2);
  const g = full.slice(2, 4);
  const b = full.slice(4, 6);
  // ASS uses &HAABBGGRR
  return `&H${alphaHex}${b}${g}${r}`.toUpperCase();
}

function sanitizeAssText(text: string): string {
  return String(text ?? "")
    .replace(/[{}\\]/g, "")
    .replace(/\r?\n/g, "\\N")
    .trim();
}

function formatAssTime(sec: number): string {
  const safe = Math.max(0, sec);
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = Math.floor(safe % 60);
  const cs = Math.floor((safe - Math.floor(safe)) * 100);
  return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

function alignmentForPosition(pos: EditorPosition): number {
  if (pos === "top") return 8;
  if (pos === "center") return 5;
  return 2;
}

function styleParams(style: EditorCaptionStyle, colorHex: string): {
  primary: string;
  outline: string;
  back: string;
  borderStyle: number;
  outlineSize: number;
  shadow: number;
} {
  const primary = hexToAssColor(colorHex, "00");
  switch (style) {
    case "bold_box":
      return {
        primary,
        outline: hexToAssColor("#0B0D14", "35"),
        back: hexToAssColor("#0B0D14", "35"),
        borderStyle: 3,
        outlineSize: 10,
        shadow: 0,
      };
    case "cinematic_bar":
      return {
        primary,
        outline: hexToAssColor("#07080D", "22"),
        back: hexToAssColor("#07080D", "22"),
        borderStyle: 3,
        outlineSize: 14,
        shadow: 0,
      };
    case "accent":
      return {
        primary: hexToAssColor("#FDE047", "00"),
        outline: hexToAssColor("#1E1B4B", "10"),
        back: hexToAssColor("#000000", "80"),
        borderStyle: 1,
        outlineSize: 4,
        shadow: 2,
      };
    case "clean":
    default:
      return {
        primary,
        outline: hexToAssColor("#000000", "25"),
        back: hexToAssColor("#000000", "70"),
        borderStyle: 1,
        outlineSize: 3,
        shadow: 2,
      };
  }
}

function animationTag(
  anim: EditorCaptionAnimation,
  pos: EditorPosition,
  width: number,
  height: number
): string {
  const cx = Math.round(width / 2);
  const yTarget =
    pos === "top"
      ? Math.round(height * 0.12)
      : pos === "center"
      ? Math.round(height * 0.5)
      : Math.round(height * 0.85);

  switch (anim) {
    case "fade":
      return "{\\fad(220,200)}";
    case "pop":
      return "{\\fad(90,120)\\fscx85\\fscy85\\t(0,140,\\fscx104\\fscy104)\\t(140,240,\\fscx100\\fscy100)}";
    case "slide_up":
      return `{\\fad(160,150)\\move(${cx},${yTarget + 44},${cx},${yTarget},0,220)}`;
    case "none":
    default:
      return "";
  }
}

function buildAssFile(params: {
  outPath: string;
  width: number;
  height: number;
  subtitles: SubtitleCue[];
  titles: TitleOverlay[];
  settings: EditorProject["settings"];
}): void {
  const { outPath, width, height, subtitles, titles, settings } = params;
  const scaleFactor = Math.min(width, height) / 720;
  const subSize = Math.max(20, Math.round(settings.subtitleFontSize * scaleFactor * 0.85));
  const subStyle = styleParams(settings.subtitleStyle, settings.subtitleColor);
  const subAlign = alignmentForPosition(settings.subtitlePosition);
  const subMarginV = Math.round(height * (settings.subtitlePosition === "bottom" ? 0.11 : 0.08));

  const lines: string[] = [
    "[Script Info]",
    "ScriptType: v4.00+",
    `PlayResX: ${width}`,
    `PlayResY: ${height}`,
    "WrapStyle: 0",
    "ScaledBorderAndShadow: yes",
    "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    `Style: SubStyle,Noto Sans Arabic,${subSize},${subStyle.primary},${subStyle.primary},${subStyle.outline},${subStyle.back},1,0,0,0,100,100,0,0,${subStyle.borderStyle},${subStyle.outlineSize},${subStyle.shadow},${subAlign},48,48,${subMarginV},1`,
  ];

  titles.forEach((t, idx) => {
    const sp = styleParams(t.style, t.color);
    const sz = Math.max(24, Math.round((t.fontSize || 58) * scaleFactor * 0.85));
    const align = alignmentForPosition(t.position);
    const mv = Math.round(height * (t.position === "center" ? 0 : 0.09));
    lines.push(
      `Style: Title${idx},Noto Kufi Arabic,${sz},${sp.primary},${sp.primary},${sp.outline},${sp.back},1,0,0,0,100,100,0,0,${sp.borderStyle},${sp.outlineSize},${sp.shadow},${align},48,48,${mv},1`
    );
  });

  lines.push("");
  lines.push("[Events]");
  lines.push("Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text");

  for (const cue of subtitles) {
    const clean = sanitizeAssText(cue.text);
    if (!clean || cue.end <= cue.start) continue;
    const anim = animationTag(settings.subtitleAnimation, settings.subtitlePosition, width, height);
    lines.push(
      `Dialogue: 0,${formatAssTime(cue.start)},${formatAssTime(cue.end)},SubStyle,,0,0,0,,${anim}${clean}`
    );
  }

  titles.forEach((t, idx) => {
    const main = sanitizeAssText(t.text);
    const sub = t.subtitle ? sanitizeAssText(t.subtitle) : "";
    if (!main || t.end <= t.start) return;
    const anim = animationTag(t.animation, t.position, width, height);
    const body = sub ? `${main}\\N{\\fs${Math.round((t.fontSize || 58) * scaleFactor * 0.48)}\\b0}${sub}` : main;
    lines.push(
      `Dialogue: 1,${formatAssTime(t.start)},${formatAssTime(t.end)},Title${idx},,0,0,0,,${anim}${body}`
    );
  });

  fs.writeFileSync(outPath, lines.join("\n"), "utf8");
}

function escapeFilterPath(filePath: string): string {
  return filePath.replace(/\\/g, "/").replace(/:/g, "\\:").replace(/'/g, "\\'");
}

export function estimateProjectDuration(project: EditorProject): number {
  let total = 0;
  for (let i = 0; i < project.clips.length; i++) {
    const clip = project.clips[i];
    const raw = Math.max(0.1, clip.trimEnd - clip.trimStart);
    const dur = raw / Math.max(0.25, Math.min(4, clip.speed || 1));
    total += dur;
    if (i < project.clips.length - 1 && clip.transitionOut !== "none") {
      const td = Math.min(clip.transitionDuration || 0.5, dur * 0.4);
      total -= td;
    }
  }
  return Math.max(0.1, Math.round(total * 100) / 100);
}

export async function renderProjectExport(params: {
  jobId: string;
  project: EditorProject;
  assets: EditorMediaAsset[];
  onProgress: (progress: number, stage: string) => void;
}): Promise<{ fileName: string; fileSizeBytes: number; durationSeconds: number }> {
  ensureEditorDirs();
  const { jobId, project, assets, onProgress } = params;
  const { settings } = project;
  const assetMap = new Map(assets.map((a) => [a.id, a]));

  const validClips = project.clips.filter((c) => assetMap.has(c.mediaId));
  if (validClips.length === 0) {
    throw new Error("لا توجد مقاطع فيديو صالحة في الجدول الزمني للتصدير.");
  }

  const firstAsset = assetMap.get(validClips[0].mediaId)!;
  const { width, height } = getTargetDimensions(settings.targetFormat, settings.resolution, firstAsset);
  const workDir = path.join(EDITOR_JOBS_DIR, jobId.replace(/[^a-zA-Z0-9_-]/g, ""));
  fs.mkdirSync(workDir, { recursive: true });

  const outFileName = `dirha-edit-${jobId.replace(/[^a-zA-Z0-9_-]/g, "")}.mp4`;
  const outPath = safeResolveInside(EDITOR_EXPORTS_DIR, outFileName);

  try {
    const normalizedPaths: string[] = [];
    const normalizedDurations: number[] = [];

    // Stage 1: Process and normalize each clip (trim, stabilize, color/enhance, fit/blur, speed)
    for (let i = 0; i < validClips.length; i++) {
      const clip = validClips[i];
      const asset = assetMap.get(clip.mediaId)!;
      const inputPath = safeResolveInside(EDITOR_MEDIA_DIR, asset.fileName);
      if (!fs.existsSync(inputPath)) {
        throw new Error(`ملف الفيديو غير موجود على الخادم: ${asset.originalName}`);
      }

      const rawStart = Math.max(0, Math.min(asset.duration - 0.1, clip.trimStart));
      const rawEnd = Math.max(rawStart + 0.1, Math.min(asset.duration, clip.trimEnd));
      const rawDur = rawEnd - rawStart;
      const speed = Math.max(0.25, Math.min(4.0, clip.speed || 1));
      const outDur = rawDur / speed;
      const clipOut = path.join(workDir, `norm_${i}.mp4`);

      const basePct = 5 + Math.round((i / validClips.length) * 48);
      const spanPct = Math.max(5, Math.round(48 / validClips.length));

      let stabFilter: string | null = null;
      if (clip.stabilize && rawDur >= 0.8) {
        onProgress(basePct, `تثبيت اهتزاز المقطع ${i + 1} من ${validClips.length}...`);
        const trfPath = path.join(workDir, `stab_${i}.trf`);
        try {
          await runExecFile(
            "ffmpeg",
            [
              "-y",
              "-hide_banner",
              "-loglevel",
              "error",
              "-ss",
              rawStart.toFixed(3),
              "-t",
              rawDur.toFixed(3),
              "-i",
              inputPath,
              "-vf",
              `vidstabdetect=shakiness=5:accuracy=10:result='${escapeFilterPath(trfPath)}'`,
              "-f",
              "null",
              "-",
            ],
            180_000
          );
          if (fs.existsSync(trfPath)) {
            stabFilter = `vidstabtransform=input='${escapeFilterPath(trfPath)}':smoothing=10:optzoom=1:interpol=bicubic`;
          }
        } catch {
          stabFilter = "deshake";
        }
      }

      onProgress(basePct + 2, `معالجة المقطع ${i + 1} من ${validClips.length}...`);

      const vfExtras: string[] = [];
      if (stabFilter) vfExtras.push(stabFilter);
      if (clip.enhanceQuality) {
        vfExtras.push("hqdn3d=1.2:1.2:4:4", "unsharp=5:5:0.7:5:5:0.0");
      }
      vfExtras.push(...colorEffectFilters(clip.colorEffect));
      const b = Math.max(-0.5, Math.min(0.5, clip.brightness || 0));
      const c = Math.max(0.5, Math.min(1.8, clip.contrast || 1));
      const s = Math.max(0, Math.min(2.0, clip.saturation ?? 1));
      if (Math.abs(b) > 0.005 || Math.abs(c - 1) > 0.005 || Math.abs(s - 1) > 0.005) {
        vfExtras.push(`eq=brightness=${b.toFixed(3)}:contrast=${c.toFixed(3)}:saturation=${s.toFixed(3)}`);
      }
      if (Math.abs(speed - 1) > 0.005) {
        vfExtras.push(`setpts=PTS/${speed.toFixed(4)}`);
      }
      vfExtras.push("fps=30", "format=yuv420p");

      const fitMode: EditorFitMode = settings.fitMode;
      const filterParts: string[] = [];
      if (fitMode === "blur") {
        filterParts.push(
          `[0:v]split=2[bg_src][fg_src]`,
          `[bg_src]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},boxblur=22:5,eq=brightness=-0.08[bg]`,
          `[fg_src]scale=${width}:${height}:force_original_aspect_ratio=decrease[fg]`,
          `[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1,${vfExtras.join(",")}[vout]`
        );
      } else {
        filterParts.push(
          `[0:v]scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height},setsar=1,${vfExtras.join(",")}[vout]`
        );
      }

      const args: string[] = [
        "-ss",
        rawStart.toFixed(3),
        "-t",
        rawDur.toFixed(3),
        "-i",
        inputPath,
      ];

      if (asset.hasAudio) {
        const vol = Math.max(0, Math.min(2.0, clip.volume ?? 1));
        const afParts = [`aresample=48000`];
        if (Math.abs(speed - 1) > 0.005) afParts.push(buildAtempoChain(speed));
        if (Math.abs(vol - 1) > 0.005) afParts.push(`volume=${vol.toFixed(3)}`);
        filterParts.push(`[0:a]${afParts.join(",")}[aout]`);
      } else {
        args.push(
          "-f",
          "lavfi",
          "-t",
          outDur.toFixed(3),
          "-i",
          "anullsrc=channel_layout=stereo:sample_rate=48000"
        );
        filterParts.push(`[1:a]anull[aout]`);
      }

      args.push(
        "-filter_complex",
        filterParts.join(";"),
        "-map",
        "[vout]",
        "-map",
        "[aout]",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "19",
        "-c:a",
        "aac",
        "-b:a",
        "160k",
        "-ar",
        "48000",
        "-ac",
        "2",
        clipOut
      );

      await runFfmpegWithProgress({
        args,
        totalDurationSec: outDur,
        onProgress: (r) => onProgress(basePct + Math.round(r * spanPct), `معالجة المقطع ${i + 1} من ${validClips.length}...`),
      });

      normalizedPaths.push(clipOut);
      normalizedDurations.push(outDur);
    }

    // Stage 2: Merge clips with real xfade transitions or concat
    const mergedPath = path.join(workDir, "merged.mp4");
    let mergedDuration = normalizedDurations.reduce((a, b) => a + b, 0);

    if (normalizedPaths.length === 1) {
      fs.copyFileSync(normalizedPaths[0], mergedPath);
      onProgress(74, "دمج المقاطع...");
    } else {
      onProgress(56, "دمج المقاطع وتطبيق الانتقالات...");
      const canXfade = validClips.slice(0, -1).some((c) => c.transitionOut !== "none");

      if (canXfade) {
        const mergeArgs: string[] = [];
        normalizedPaths.forEach((p) => mergeArgs.push("-i", p));

        const vChain: string[] = [];
        const aChain: string[] = [];
        let lastV = "[0:v]";
        let lastA = "[0:a]";
        let runningDur = normalizedDurations[0];

        for (let i = 1; i < normalizedPaths.length; i++) {
          const prevClip = validClips[i - 1];
          const requestedT: EditorTransitionType = prevClip.transitionOut === "none" ? "fade" : prevClip.transitionOut;
          const requestedDur = prevClip.transitionOut === "none" ? 0.08 : prevClip.transitionDuration || 0.5;
          const td = Math.max(0.05, Math.min(requestedDur, runningDur * 0.35, normalizedDurations[i] * 0.35));
          const offset = Math.max(0.05, runningDur - td);
          const nextV = i === normalizedPaths.length - 1 ? "[vmerged]" : `[vx${i}]`;
          const nextA = i === normalizedPaths.length - 1 ? "[amerged]" : `[ax${i}]`;

          vChain.push(
            `${lastV}[${i}:v]xfade=transition=${requestedT}:duration=${td.toFixed(3)}:offset=${offset.toFixed(3)}${nextV}`
          );
          aChain.push(`${lastA}[${i}:a]acrossfade=d=${td.toFixed(3)}:c1=tri:c2=tri${nextA}`);

          lastV = nextV;
          lastA = nextA;
          runningDur = runningDur + normalizedDurations[i] - td;
        }
        mergedDuration = runningDur;

        mergeArgs.push(
          "-filter_complex",
          [...vChain, ...aChain].join(";"),
          "-map",
          "[vmerged]",
          "-map",
          "[amerged]",
          "-c:v",
          "libx264",
          "-preset",
          "veryfast",
          "-crf",
          "19",
          "-pix_fmt",
          "yuv420p",
          "-c:a",
          "aac",
          "-b:a",
          "160k",
          mergedPath
        );

        await runFfmpegWithProgress({
          args: mergeArgs,
          totalDurationSec: mergedDuration,
          onProgress: (r) => onProgress(56 + Math.round(r * 18), "تطبيق الانتقالات بين المقاطع..."),
        });
      } else {
        const listPath = path.join(workDir, "concat.txt");
        fs.writeFileSync(
          listPath,
          normalizedPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join("\n"),
          "utf8"
        );
        await runFfmpegWithProgress({
          args: ["-f", "concat", "-safe", "0", "-i", listPath, "-c", "copy", mergedPath],
          totalDurationSec: mergedDuration,
          onProgress: (r) => onProgress(56 + Math.round(r * 18), "دمج المقاطع..."),
        });
      }
    }

    // Stage 3: Burn subtitles/titles via libass + audio polish + background music ducking
    const hasOverlays = project.subtitles.length > 0 || project.titles.length > 0;
    const assPath = path.join(workDir, "overlays.ass");
    if (hasOverlays) {
      buildAssFile({
        outPath: assPath,
        width,
        height,
        subtitles: project.subtitles,
        titles: project.titles,
        settings,
      });
    }

    const musicTrack = settings.musicTrackId
      ? getEditorMusic().find((m) => m.id === settings.musicTrackId)
      : undefined;
    const musicPath =
      musicTrack && fs.existsSync(safeResolveInside(EDITOR_MUSIC_DIR, musicTrack.fileName))
        ? safeResolveInside(EDITOR_MUSIC_DIR, musicTrack.fileName)
        : null;

    onProgress(76, "إضافة الترجمات والموسيقى والتصدير بجودة HD...");

    const finalArgs: string[] = ["-i", mergedPath];
    const finalFilters: string[] = [];

    if (hasOverlays) {
      finalFilters.push(`[0:v]ass='${escapeFilterPath(assPath)}'[vfinal]`);
    } else {
      finalFilters.push(`[0:v]null[vfinal]`);
    }

    const voiceFilters: string[] = [];
    if (settings.denoiseAudio) {
      voiceFilters.push("highpass=f=80", "afftdn=nf=-25");
    }
    if (settings.normalizeAudio) {
      voiceFilters.push("loudnorm=I=-16:TP=-1.5:LRA=11");
    }
    const voiceChain = voiceFilters.length > 0 ? voiceFilters.join(",") : "anull";

    if (musicPath && settings.musicVolume > 0.01) {
      finalArgs.push("-stream_loop", "-1", "-i", musicPath);
      const mVol = Math.max(0.02, Math.min(1, settings.musicVolume));
      const fadeStart = Math.max(0, mergedDuration - 2.2);
      const fadeFilter =
        settings.musicFadeOut && mergedDuration > 3
          ? `,afade=t=in:st=0:d=1.0,afade=t=out:st=${fadeStart.toFixed(2)}:d=2.2`
          : "";

      finalFilters.push(`[0:a]${voiceChain},aformat=sample_rates=48000:channel_layouts=stereo[voice_raw]`);
      finalFilters.push(
        `[1:a]atrim=0:${mergedDuration.toFixed(3)},asetpts=PTS-STARTPTS,volume=${mVol.toFixed(3)}${fadeFilter},aformat=sample_rates=48000:channel_layouts=stereo[music_raw]`
      );

      if (settings.musicDucking) {
        finalFilters.push(
          `[voice_raw]asplit=2[voice_mix][voice_sc]`,
          `[music_raw][voice_sc]sidechaincompress=threshold=0.03:ratio=4:attack=30:release=350[music_ducked]`,
          `[voice_mix][music_ducked]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.97[afinal]`
        );
      } else {
        finalFilters.push(
          `[voice_raw][music_raw]amix=inputs=2:duration=first:dropout_transition=2,alimiter=limit=0.97[afinal]`
        );
      }
    } else {
      finalFilters.push(`[0:a]${voiceChain},aformat=sample_rates=48000:channel_layouts=stereo[afinal]`);
    }

    finalArgs.push(
      "-filter_complex",
      finalFilters.join(";"),
      "-map",
      "[vfinal]",
      "-map",
      "[afinal]",
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      settings.resolution === "1080p" ? "20" : "22",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      "-c:a",
      "aac",
      "-b:a",
      "192k",
      "-ar",
      "48000",
      outPath
    );

    await runFfmpegWithProgress({
      args: finalArgs,
      totalDurationSec: mergedDuration,
      onProgress: (r) => onProgress(76 + Math.round(r * 23), "جارٍ تصدير الفيديو النهائي بجودة HD..."),
    });

    const stat = fs.statSync(outPath);
    const finalProbe = await probeMedia(outPath).catch(() => null);
    onProgress(100, "اكتمل التصدير بنجاح");
    return {
      fileName: outFileName,
      fileSizeBytes: stat.size,
      durationSeconds: finalProbe?.duration || Math.round(mergedDuration * 100) / 100,
    };
  } finally {
    try {
      fs.rmSync(workDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup failure
    }
  }
}
