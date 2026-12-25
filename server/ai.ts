import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

export const AGENT_MODEL = "gemini-3.5-flash-lite";
export const TRANSCRIBE_MODEL = "gemini-3.5-transcribe";
export const TTS_MODEL = "gemini-3.8-flash-lite-tts";
export const IMAGE_MODEL = "gemini-3.1-flash-lite-image";
export const VEO_DEFAULT_MODEL = "veo-3.1-generate-001";

export function hasApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    timeout: 45_000,
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Audio transcription and TTS require v1beta on @google/genai.
export const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    timeout: 45_000,
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Video generation (Omni Flash) requires v1beta and a 300s timeout.
export const mediaBetaAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    timeout: 300_000,
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});
