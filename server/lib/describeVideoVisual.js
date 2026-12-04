import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import ffmpegPath from "ffmpeg-static";
import { InferenceClient } from "@huggingface/inference";
import { readHistory } from "./historyStore.js";

const execFileAsync = promisify(execFile);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VIDEOS_DIR = path.join(__dirname, "..", "data", "videos");

const DEFAULT_CAPTION_MODELS = [
  "Salesforce/blip-image-captioning-base",
  "nlpconnect/vit-gpt2-image-captioning",
];

function captionModels() {
  const one = process.env.HF_VIDEO_FRAME_CAPTION_MODEL?.trim();
  if (one) return [one, ...DEFAULT_CAPTION_MODELS.filter((m) => m !== one)];
  return DEFAULT_CAPTION_MODELS;
}

function captionProviders() {
  const p = process.env.HF_INFERENCE_PROVIDER?.trim();
  const defaults = ["hf-inference", "auto"];
  if (!p || p === "auto") return defaults;
  return [p, ...defaults.filter((x) => x !== p)];
}

function dataUrlToBuffer(dataUrl) {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const comma = dataUrl.indexOf(",");
  if (comma < 0 || !dataUrl.startsWith("data:")) return null;
  const header = dataUrl.slice(5, comma);
  if (!header.split(";").map((p) => p.trim()).includes("base64")) return null;
  const b64 = dataUrl.slice(comma + 1);
  try {
    return Buffer.from(b64, "base64");
  } catch {
    return null;
  }
}

function extFromDataUrl(dataUrl) {
  if (!dataUrl.startsWith("data:")) return ".bin";
  const semi = dataUrl.indexOf(";");
  if (semi < 0) return ".bin";
  const mime = dataUrl.slice(5, semi).toLowerCase();
  if (mime.includes("webm")) return ".webm";
  if (mime.includes("mp4") || mime.includes("quicktime")) return ".mp4";
  return ".bin";
}

async function loadVideoFromHistory(historyId) {
  const items = await readHistory();
  const entry = items.find((x) => x.id === historyId && x.type === "video");
  if (!entry?.url) return null;
  if (entry.url.startsWith("data:")) {
    const buf = dataUrlToBuffer(entry.url);
    if (!buf) return null;
    return { buffer: buf, ext: extFromDataUrl(entry.url) };
  }
  if (entry.url.startsWith("/api/videos/")) {
    const fileName = path.basename(entry.url);
    if (!/^[a-f0-9-]+\.mp4$/i.test(fileName)) return null;
    try {
      const buf = await fs.readFile(path.join(VIDEOS_DIR, fileName));
      return { buffer: buf, ext: ".mp4" };
    } catch {
      return null;
    }
  }
  try {
    const res = await fetch(entry.url);
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    let ext = ".bin";
    if (ct.includes("webm")) ext = ".webm";
    else if (ct.includes("mp4")) ext = ".mp4";
    return { buffer: buf, ext };
  } catch {
    return null;
  }
}

function sentenceCase(s) {
  const t = String(s || "").trim();
  if (!t) return "";
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function composeNarrative(captions, ctx) {
  const uniq = [...new Set(captions.map((c) => c.trim()).filter(Boolean))];
  const a = uniq[0] || "";
  const b = uniq[1] || "";
  const c = uniq[2] || "";
  const motion =
    ctx.mode === "text"
      ? String(ctx.textPrompt || "").trim()
      : String(ctx.motionPrompt || "").trim();
  const motionBit = motion
    ? motion.length > 140
      ? `${motion.slice(0, 140)}…`
      : motion
    : ctx.mode === "text"
      ? "the text-to-video prompt"
      : "the image-to-video motion cues";
  const style = String(ctx.style || "—").trim();
  const dur = Math.max(0.5, Math.min(30, Number(ctx.durationSec) || 4));

  const parts = [];
  if (a) {
    parts.push(
      `The clip opens on ${sentenceCase(a).replace(/\.$/, "")}, filling the frame with that first impression.`,
    );
  }
  if (b && b !== a) {
    parts.push(
      `As time advances over about ${dur} seconds, the imagery leans into ${sentenceCase(b).replace(/\.$/, "")}, so the scene feels like it is evolving rather than frozen.`,
    );
  } else if (a) {
    parts.push(
      `The middle of the run keeps reinforcing that same visual idea while motion and lighting do the subtle storytelling.`,
    );
  }
  if (c && c !== b && c !== a) {
    const endLine = sentenceCase(c).replace(/\.$/, "");
    parts.push(
      `By the end, ${endLine.charAt(0).toLowerCase() + endLine.slice(1)} lingers, giving the short a clear closing beat.`,
    );
  }
  parts.push(
    `Motion is driven by “${motionBit}”, and the ${style} styling helps set mood and atmosphere so the piece feels intentional and watchable.`,
  );
  return parts.join(" ");
}

function composeFallbackNarrative(ctx) {
  const modeLine =
    ctx.mode === "text"
      ? String(ctx.textPrompt || "").trim()
      : String(ctx.motionPrompt || "").trim();
  const promptLine = String(ctx.originalPrompt || "").trim();
  const style = String(ctx.style || "cinematic").trim();
  const d = Math.max(0.5, Math.min(30, Number(ctx.durationSec) || 4));

  const subject = promptLine || "the generated scene";
  const motion =
    modeLine ||
    (ctx.mode === "text"
      ? "natural scene motion and camera continuity"
      : "subtle image-to-video movement and depth cues");

  return [
    `The video presents ${subject}, rendered in a ${style} visual tone with clear atmosphere and consistent framing.`,
    `Across roughly ${d} seconds, motion follows ${motion}, so the sequence feels deliberate instead of static.`,
    "Lighting and composition stay stable from start to finish, giving the clip a coherent look and a readable focal subject.",
  ].join(" ");
}

async function captionJpegBuffer(client, jpegBuf) {
  const blob = new Blob([new Uint8Array(jpegBuf)], { type: "image/jpeg" });
  const models = captionModels();
  const providers = captionProviders();
  let lastErr = null;
  for (const model of models) {
    for (const provider of providers) {
      try {
        const out = await client.imageToText({
          model,
          inputs: blob,
          provider,
        });
        const text = typeof out?.generated_text === "string" ? out.generated_text.trim() : "";
        if (text) return text;
      } catch (e) {
        lastErr = e;
      }
    }
  }
  if (lastErr) throw lastErr;
  return "";
}

async function extractFrame(videoPath, timeSec, framePath) {
  await execFileAsync(
    ffmpegPath,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      videoPath,
      "-ss",
      String(timeSec),
      "-frames:v",
      "1",
      "-q:v",
      "2",
      framePath,
    ],
    { maxBuffer: 50 * 1024 * 1024 },
  );
}

/** First frame only — most compatible fallback */
async function extractFirstFrame(videoPath, framePath) {
  await execFileAsync(
    ffmpegPath,
    [
      "-hide_banner",
      "-loglevel",
      "error",
      "-y",
      "-i",
      videoPath,
      "-frames:v",
      "1",
      "-q:v",
      "2",
      framePath,
    ],
    { maxBuffer: 50 * 1024 * 1024 },
  );
}

/**
 * Frame-based description using Hugging Face image-to-text (no Anthropic).
 * Reads the video bytes from history via `historyId`.
 */
export async function describeVideoFromVisualFrames({
  historyId,
  durationSec = 4,
  originalPrompt,
  motionPrompt,
  style,
  mode,
  textPrompt,
}) {
  const hfKey = process.env.HUGGINGFACE_API_KEY?.trim();
  if (!hfKey) {
    const err = new Error(
      "Missing HUGGINGFACE_API_KEY — add it to .env for visual descriptions without Anthropic billing",
    );
    err.status = 500;
    throw err;
  }
  if (!ffmpegPath) {
    const err = new Error("ffmpeg-static unavailable on this platform");
    err.status = 500;
    throw err;
  }
  const id = String(historyId || "").trim();
  if (!id) {
    const err = new Error("historyId is required for visual description");
    err.status = 400;
    throw err;
  }

  const loaded = await loadVideoFromHistory(id);
  if (!loaded?.buffer?.length) {
    const err = new Error("Could not load video from history for captioning");
    err.status = 400;
    throw err;
  }
  const { buffer: videoBuf, ext: videoExt } = loaded;

  const d = Math.max(0.5, Math.min(30, Number(durationSec) || 4));
  const times = [
    Math.max(0.05, Math.min(d * 0.08, d - 0.15)),
    Math.max(0.1, Math.min(d * 0.42, d - 0.12)),
    Math.max(0.12, Math.min(d * 0.78, d - 0.08)),
  ];

  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "vg-vcap-"));
  const videoPath = path.join(tmp, `input${videoExt}`);
  await fs.writeFile(videoPath, videoBuf);

  const client = new InferenceClient(hfKey);
  const captions = [];

  try {
    for (let i = 0; i < times.length; i++) {
      const framePath = path.join(tmp, `frame-${i}.jpg`);
      try {
        await extractFrame(videoPath, times[i], framePath);
        const jpg = await fs.readFile(framePath);
        const text = await captionJpegBuffer(client, jpg);
        if (text) captions.push(text);
      } catch (e) {
        console.warn(`[vg-vcap] frame ${i} @ ${times[i]}s failed:`, e?.message || e);
      }
    }
    if (!captions.length) {
      try {
        const framePath = path.join(tmp, "frame-fallback.jpg");
        await extractFirstFrame(videoPath, framePath);
        const jpg = await fs.readFile(framePath);
        const text = await captionJpegBuffer(client, jpg);
        if (text) captions.push(text);
      } catch (e) {
        console.warn("[vg-vcap] first-frame fallback failed:", e?.message || e);
      }
    }
  } finally {
    await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
  }

  if (!captions.length) {
    return composeFallbackNarrative({
      originalPrompt,
      motionPrompt,
      style,
      mode,
      textPrompt,
      durationSec: d,
    });
  }

  return composeNarrative(captions, {
    motionPrompt,
    style,
    mode,
    textPrompt,
    durationSec: d,
  });
}
