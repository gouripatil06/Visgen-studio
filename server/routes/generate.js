import express from "express";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import fsSync from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { InferenceClient } from "@huggingface/inference";
import {
  approxBytesFromBase64,
  readHistory,
  writeHistory,
} from "../lib/historyStore.js";
import {
  pollinationsTextToImageDataUrl,
  pollinationsGenTextToVideoDataUrl,
  pollinationsKenBurnsVideoFromImageBase64,
  pollinationsKenBurnsVideoFromText,
  isPollinationsCapacityError,
} from "../lib/pollinationsFree.js";
import { describeVideoFromVisualFrames } from "../lib/describeVideoVisual.js";
import { normalizeVideoDataUrlToMp4Buffer } from "../lib/videoTranscode.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VIDEOS_DIR = path.join(__dirname, "..", "data", "videos");

export const generateRouter = express.Router();

/** Read at request time: `dotenv.config()` in server.js runs after this module is imported, so top-level env would always be wrong. */
function getGenerationBackend() {
  return process.env.GENERATION_BACKEND?.trim().toLowerCase() === "pollinations"
    ? "pollinations"
    : "hf";
}

function getPollinationsApiKey() {
  return process.env.POLLINATIONS_API_KEY?.trim() || "";
}

/** Hub model id for Inference Providers (not hf-inference-only; uses provider "auto" by default). */
const HF_TEXT_TO_IMAGE_MODEL =
  process.env.HF_TEXT_TO_IMAGE_MODEL?.trim() ||
  "black-forest-labs/FLUX.1-schnell";

const HF_INFERENCE_PROVIDER =
  process.env.HF_INFERENCE_PROVIDER?.trim() || "auto";

/** Image→video via Hugging Face Inference Providers (same HF token as text→image; no Replicate). */
const HF_IMAGE_TO_VIDEO_MODEL =
  process.env.HF_IMAGE_TO_VIDEO_MODEL?.trim() ||
  "Wan-AI/Wan2.1-I2V-14B-720P";

/**
 * Video models (e.g. Wan) list fal-ai first on the Hub; "auto" then hits fal and fails without fal prepaid credits.
 * WaveSpeed is routed/billed via HF Inference Providers — use `auto` or `fal-ai` only if you intend that path.
 */
const HF_VIDEO_PROVIDER =
  process.env.HF_VIDEO_INFERENCE_PROVIDER?.trim() || "wavespeed";

/** Text-only video (no source image). */
const HF_TEXT_TO_VIDEO_MODEL =
  process.env.HF_TEXT_TO_VIDEO_MODEL?.trim() || "Wan-AI/Wan2.1-T2V-1.3B";

/**
 * More frames per second of clip → smoother temporal motion (HF video models).
 * `smoothness`: fast | smooth | cinema (matches client / Ken Burns modes).
 */
function numFramesForDuration(durationSec, smoothness = "smooth") {
  const sec = Math.min(10, Math.max(2, Number(durationSec) || 4));
  const fpsScale =
    smoothness === "cinema" ? 14 : smoothness === "fast" ? 10 : 12;
  const raw = Math.round(sec * fpsScale);
  const n = Math.round(raw / 4) * 4;
  return Math.min(80, Math.max(28, n));
}

function hfVideoSteps(smoothness, baseI2v, baseT2v) {
  if (smoothness === "cinema") {
    return { i2v: Math.min(44, baseI2v + 6), t2v: Math.min(44, baseT2v + 6) };
  }
  if (smoothness === "fast") {
    return { i2v: Math.max(22, baseI2v - 6), t2v: Math.max(24, baseT2v - 6) };
  }
  return { i2v: baseI2v, t2v: baseT2v };
}

function augmentImageToVideoPrompt(motionPrompt) {
  const base =
    motionPrompt?.trim() ||
    "subtle natural motion, smooth camera movement, cinematic lighting";
  if (/temporally|coherent|flicker|jitter/i.test(base) && base.length > 120) {
    return base;
  }
  return `${base}. Smooth continuous motion, temporally consistent, realistic movement, stable camera, no flicker, no jitter, no warping`;
}

function augmentTextToVideoPrompt(textPrompt) {
  const t = textPrompt?.trim() || "";
  if (!t) return t;
  if (/smooth motion|natural movement|temporal/i.test(t)) return t;
  return `${t}, smooth natural motion, coherent movement`;
}

async function saveVideoDescription(historyId, description) {
  if (!historyId || !description) return false;
  const items = await readHistory();
  const idx = items.findIndex((x) => x.id === historyId && x.type === "video");
  if (idx < 0) return false;
  items[idx] = { ...items[idx], videoDescription: description };
  await writeHistory(items);
  return true;
}

async function describeVideoWithClaude({
  originalPrompt,
  motionPrompt,
  style,
  durationSec,
  mode,
  textPrompt,
}) {
  const key = process.env.ANTHROPIC_API_KEY?.trim();
  if (!key) {
    const err = new Error("Missing ANTHROPIC_API_KEY");
    err.status = 500;
    throw err;
  }
  const context = [
    `Original prompt: ${String(originalPrompt || "—").trim() || "—"}`,
    `Motion prompt: ${String(motionPrompt || "—").trim() || "—"}`,
    `Style: ${String(style || "—").trim() || "—"}`,
    `Duration (seconds): ${Number(durationSec) || 0}`,
    `Video mode: ${String(mode || "image")}`,
    `Text-to-video prompt: ${String(textPrompt || "—").trim() || "—"}`,
  ].join("\n");

  const userText = `You are describing a generated AI video output for a UI caption card.
Given the generation context below, write exactly 3 to 4 sentences.
Cover: what is visually shown, how motion/camera evolves, mood/atmosphere, and what makes it visually interesting.
Keep it concrete and cinematic. No bullet points. No preface.

${context}`;

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
      "content-type": "application/json",
    },
    body: JSON.stringify({
      model: "claude-sonnet-4-20250514",
      max_tokens: 1000,
      messages: [{ role: "user", content: userText }],
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail =
      data?.error?.message || data?.error || data?.message || `Anthropic error (${res.status})`;
    const err = new Error(String(detail));
    err.status = res.status;
    throw err;
  }
  const text = Array.isArray(data?.content)
    ? data.content
        .filter((p) => p?.type === "text" && typeof p?.text === "string")
        .map((p) => p.text.trim())
        .join("\n")
        .trim()
    : "";
  if (!text) {
    const err = new Error("Claude returned an empty description");
    err.status = 502;
    throw err;
  }
  return text;
}

async function appendHistory(entry) {
  const items = await readHistory();
  items.unshift(entry);
  await writeHistory(items.slice(0, 500));
}

async function saveVideoAsset(id, videoDataUrl) {
  const mp4 = await normalizeVideoDataUrlToMp4Buffer(videoDataUrl);
  await fs.mkdir(VIDEOS_DIR, { recursive: true });
  const fileName = `${id}.mp4`;
  await fs.writeFile(path.join(VIDEOS_DIR, fileName), mp4);
  return {
    url: `/api/videos/${fileName}`,
    sizeBytes: mp4.length || 0,
  };
}

/**
 * Optional: set HF_IMAGE_MODEL_URL to a full POST URL (e.g. legacy hf-inference) to use raw fetch instead of InferenceClient.
 */
async function hfGenerateImageRawUrl(url, key, { prompt, steps, cfg, width, height }) {
  const t0 = Date.now();
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      inputs: prompt,
      parameters: {
        negative_prompt: "",
        num_inference_steps: steps,
        guidance_scale: cfg,
        width,
        height,
      },
    }),
  });

  const inferenceMs = Date.now() - t0;

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    let detail = txt?.slice(0, 400) || `Hugging Face error (${res.status})`;
    try {
      const j = JSON.parse(txt);
      if (typeof j?.error === "string") detail = j.error;
      else if (j?.error != null) detail = JSON.stringify(j.error).slice(0, 400);
    } catch {
      /* keep detail as text */
    }
    const err = new Error(detail);
    err.status = res.status === 503 ? 503 : 400;
    throw err;
  }

  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const json = await res.json();
    const err = new Error(
      typeof json?.error === "string" ? json.error : "Unexpected JSON response from HF",
    );
    err.status = 400;
    throw err;
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const imageDataUrl = `data:image/png;base64,${buf.toString("base64")}`;
  return { imageDataUrl, inferenceMs, model: url };
}

async function hfGenerateImageViaInferenceClient({
  prompt,
  steps,
  cfg,
  width,
  height,
  key,
  model,
  provider,
}) {
  const client = new InferenceClient(key);
  const t0 = Date.now();
  try {
    const blob = await client.textToImage({
      model,
      inputs: prompt,
      provider,
      parameters: {
        negative_prompt: "",
        num_inference_steps: steps,
        guidance_scale: cfg,
        width,
        height,
      },
    });
    const buf = Buffer.from(await blob.arrayBuffer());
    const mime = blob.type && blob.type.startsWith("image/") ? blob.type : "image/png";
    const imageDataUrl = `data:${mime};base64,${buf.toString("base64")}`;
    return { imageDataUrl, inferenceMs: Date.now() - t0, model };
  } catch (e) {
    const msg = e?.message || String(e);
    const err = new Error(msg);
    err.status = 502;
    throw err;
  }
}

async function hfGenerateImage({ prompt, steps, cfg, width, height }) {
  const key = process.env.HUGGINGFACE_API_KEY?.trim();
  if (!key) {
    const err = new Error("Missing HUGGINGFACE_API_KEY");
    err.status = 500;
    throw err;
  }

  const customUrl = process.env.HF_IMAGE_MODEL_URL?.trim();
  if (customUrl) {
    return hfGenerateImageRawUrl(customUrl, key, {
      prompt,
      steps,
      cfg,
      width,
      height,
    });
  }

  return hfGenerateImageViaInferenceClient({
    prompt,
    steps,
    cfg,
    width,
    height,
    key,
    model: HF_TEXT_TO_IMAGE_MODEL,
    provider: HF_INFERENCE_PROVIDER,
  });
}

async function hfTextToVideo({ textPrompt, durationSec, key, smoothness = "smooth" }) {
  const model = HF_TEXT_TO_VIDEO_MODEL;
  const provider = HF_VIDEO_PROVIDER;
  const client = new InferenceClient(key);
  const { t2v: steps } = hfVideoSteps(smoothness, 32, 34);
  const t0 = Date.now();
  try {
    const videoBlob = await client.textToVideo({
      model,
      inputs: augmentTextToVideoPrompt(textPrompt),
      provider,
      parameters: {
        num_frames: numFramesForDuration(durationSec, smoothness),
        num_inference_steps: steps,
        guidance_scale: smoothness === "cinema" ? 6.2 : 6.5,
      },
    });
    const buf = Buffer.from(await videoBlob.arrayBuffer());
    const mime =
      videoBlob.type && videoBlob.type.startsWith("video/")
        ? videoBlob.type
        : "video/mp4";
    const videoUrl = `data:${mime};base64,${buf.toString("base64")}`;
    return { videoUrl, inferenceMs: Date.now() - t0, model };
  } catch (e) {
    const msg = e?.message || String(e);
    const err = new Error(msg);
    err.status = 502;
    throw err;
  }
}

async function hfImageToVideo({
  imageBase64,
  motionPrompt,
  durationSec,
  key,
  smoothness = "smooth",
}) {
  const model = HF_IMAGE_TO_VIDEO_MODEL;
  const provider = HF_VIDEO_PROVIDER;
  const client = new InferenceClient(key);
  const { i2v: steps } = hfVideoSteps(smoothness, 32, 34);

  let imageBuf;
  try {
    imageBuf = Buffer.from(imageBase64, "base64");
  } catch {
    const err = new Error("Invalid image data");
    err.status = 400;
    throw err;
  }
  if (!imageBuf.length) {
    const err = new Error("Empty image data");
    err.status = 400;
    throw err;
  }

  const inputs = new Blob([imageBuf], { type: "image/png" });
  const t0 = Date.now();
  try {
    const videoBlob = await client.imageToVideo({
      model,
      inputs,
      provider,
      parameters: {
        prompt: augmentImageToVideoPrompt(motionPrompt),
        num_frames: numFramesForDuration(durationSec, smoothness),
        num_inference_steps: steps,
        guidance_scale: smoothness === "cinema" ? 5.25 : 5.5,
        negative_prompt: "",
      },
    });
    const buf = Buffer.from(await videoBlob.arrayBuffer());
    const mime =
      videoBlob.type && videoBlob.type.startsWith("video/")
        ? videoBlob.type
        : "video/mp4";
    const videoUrl = `data:${mime};base64,${buf.toString("base64")}`;
    return { videoUrl, inferenceMs: Date.now() - t0, model };
  } catch (e) {
    const msg = e?.message || String(e);
    const err = new Error(msg);
    err.status = 502;
    throw err;
  }
}

async function generateImageForBackend({
  styledPrompt,
  steps,
  cfg,
  width,
  height,
}) {
  if (getGenerationBackend() !== "pollinations") {
    return {
      ...(await hfGenerateImage({ prompt: styledPrompt, steps, cfg, width, height })),
      usedFallback: false,
    };
  }

  try {
    const out = await pollinationsTextToImageDataUrl({
      prompt: styledPrompt,
      width,
      height,
      apiKey: getPollinationsApiKey(),
    });
    return { ...out, usedFallback: false };
  } catch (pollErr) {
    const hfKey = process.env.HUGGINGFACE_API_KEY?.trim();
    if (!hfKey || !isPollinationsCapacityError(pollErr)) throw pollErr;
    console.warn(
      "[visgen] Pollinations image unavailable, using Hugging Face fallback:",
      pollErr?.message,
    );
    const out = await hfGenerateImage({
      prompt: styledPrompt,
      steps,
      cfg,
      width,
      height,
    });
    return {
      imageDataUrl: out.imageDataUrl,
      inferenceMs: out.inferenceMs,
      model: `${out.model} (HF fallback — Pollinations queue full)`,
      usedFallback: true,
    };
  }
}

generateRouter.post("/generate-image", async (req, res) => {
  try {
    const prompt = String(req.body?.prompt || "").trim();
    if (!prompt) {
      res.status(400).json({ error: "prompt is required" });
      return;
    }

    const style = String(req.body?.style || "");
    const steps = Math.min(80, Math.max(10, Number(req.body?.steps || 40)));
    const cfg = Math.min(20, Math.max(1, Number(req.body?.cfg || 7.5)));
    const width = Math.min(1024, Math.max(256, Number(req.body?.width || 1024)));
    const height = Math.min(1024, Math.max(256, Number(req.body?.height || 1024)));

    const styledPrompt = `${prompt}${style ? `, ${style} style` : ""}`;

    const { imageDataUrl, inferenceMs, model: usedModel, usedFallback } =
      await generateImageForBackend({
        styledPrompt,
        steps,
        cfg,
        width,
        height,
      });

    const id = crypto.randomUUID();
    const createdAt = Date.now();
    const b64 = imageDataUrl.split(",")[1] || "";
    await appendHistory({
      id,
      type: "image",
      prompt,
      style: style || "—",
      url: imageDataUrl,
      thumbUrl: imageDataUrl,
      createdAt,
      starred: false,
      sizeBytes: approxBytesFromBase64(b64),
    });

    res.json({
      imageDataUrl,
      model: usedModel || (getGenerationBackend() === "pollinations" ? "pollinations" : HF_TEXT_TO_IMAGE_MODEL),
      inferenceMs,
      usedFallback: Boolean(usedFallback),
    });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message || "generate-image failed" });
  }
});

generateRouter.post("/generate-video", async (req, res) => {
  try {
    const mode = String(req.body?.mode || "image").toLowerCase() === "text" ? "text" : "image";
    const durationSec = Number(req.body?.durationSec || 4);
    const rawSmooth = String(req.body?.smoothness || "smooth").toLowerCase();
    const smoothness =
      rawSmooth === "fast" ? "fast" : rawSmooth === "cinema" ? "cinema" : "smooth";

    const key = process.env.HUGGINGFACE_API_KEY?.trim();
    if (getGenerationBackend() === "hf" && !key) {
      res.status(500).json({ error: "Missing HUGGINGFACE_API_KEY" });
      return;
    }

    let videoUrl;
    let inferenceMs;
    let model;
    let historyPrompt;

    if (getGenerationBackend() === "pollinations") {
      if (mode === "text") {
        const textPrompt = String(req.body?.textPrompt || "").trim();
        if (!textPrompt) {
          res.status(400).json({ error: "textPrompt is required for text-to-video" });
          return;
        }
        const pollinationsKey = getPollinationsApiKey();
        if (pollinationsKey) {
          ({ videoUrl, inferenceMs, model } = await pollinationsGenTextToVideoDataUrl({
            textPrompt,
            durationSec,
            apiKey: pollinationsKey,
          }));
        } else {
          try {
            ({ videoUrl, inferenceMs, model } = await pollinationsKenBurnsVideoFromText({
              textPrompt,
              durationSec,
              smoothness,
              apiKey: getPollinationsApiKey(),
            }));
          } catch (pollErr) {
            if (!key || !isPollinationsCapacityError(pollErr)) throw pollErr;
            console.warn(
              "[visgen] Pollinations text-video image step failed, HF + Ken Burns fallback:",
              pollErr?.message,
            );
            const { imageDataUrl } = await hfGenerateImage({
              prompt: textPrompt,
              steps: 28,
              cfg: 7,
              width: 960,
              height: 540,
            });
            const b64 = imageDataUrl.split(",")[1] || "";
            ({ videoUrl, inferenceMs, model } = await pollinationsKenBurnsVideoFromImageBase64({
              imageBase64: b64,
              durationSec,
              smoothness,
            }));
            model = `${model} (HF image fallback)`;
          }
        }
        historyPrompt = textPrompt;
      } else {
        const imageBase64 = String(req.body?.imageBase64 || "");
        if (!imageBase64) {
          res.status(400).json({
            error:
              "imageBase64 is required for image-to-video — upload an image or use your generated result.",
          });
          return;
        }
        const motionPrompt = String(req.body?.motionPrompt || "");
        ({ videoUrl, inferenceMs, model } = await pollinationsKenBurnsVideoFromImageBase64({
          imageBase64,
          durationSec,
          smoothness,
        }));
        historyPrompt = motionPrompt?.trim() || "Image → video (Ken Burns)";
      }
    } else if (mode === "text") {
      const textPrompt = String(req.body?.textPrompt || "").trim();
      if (!textPrompt) {
        res.status(400).json({ error: "textPrompt is required for text-to-video" });
        return;
      }
      ({ videoUrl, inferenceMs, model } = await hfTextToVideo({
        textPrompt,
        durationSec,
        key,
        smoothness,
      }));
      historyPrompt = textPrompt;
    } else {
      const imageBase64 = String(req.body?.imageBase64 || "");
      if (!imageBase64) {
        res.status(400).json({
          error:
            "imageBase64 is required for image-to-video — upload an image or use your generated result.",
        });
        return;
      }
      const motionPrompt = String(req.body?.motionPrompt || "");
      ({ videoUrl, inferenceMs, model } = await hfImageToVideo({
        imageBase64,
        motionPrompt,
        durationSec,
        key,
        smoothness,
      }));
      historyPrompt = motionPrompt?.trim() || "Image → video";
    }

    const id = crypto.randomUUID();
    const createdAt = Date.now();
    const savedVideo = await saveVideoAsset(id, videoUrl);
    await appendHistory({
      id,
      type: "video",
      prompt: historyPrompt,
      style: "—",
      url: savedVideo.url,
      thumbUrl: savedVideo.url,
      createdAt,
      starred: false,
      sizeBytes: savedVideo.sizeBytes || 2_000_000,
    });

    res.json({
      videoUrl: savedVideo.url,
      model,
      inferenceMs,
      mode,
      historyId: id,
    });
  } catch (e) {
    res.status(e.status || 500).json({ error: e.message || "generate-video failed" });
  }
});

generateRouter.get("/videos/:fileName", async (req, res) => {
  const fileName = path.basename(String(req.params.fileName || ""));
  if (!/^[a-f0-9-]+\.mp4$/i.test(fileName)) {
    res.status(400).end("Invalid video path");
    return;
  }
  const videoPath = path.join(VIDEOS_DIR, fileName);
  let stat;
  try {
    stat = await fs.stat(videoPath);
  } catch {
    res.status(404).end("Not found");
    return;
  }

  const total = stat.size;
  const range = String(req.headers.range || "").trim();
  res.setHeader("Content-Type", "video/mp4");
  res.setHeader("Accept-Ranges", "bytes");
  res.setHeader("Cache-Control", "public, max-age=31536000");

  if (!range || !range.startsWith("bytes=")) {
    res.status(200);
    res.setHeader("Content-Length", total);
    fsSync.createReadStream(videoPath).pipe(res);
    return;
  }

  const [rawStart, rawEnd] = range.replace("bytes=", "").split("-");
  const start = Number(rawStart);
  const end = rawEnd ? Number(rawEnd) : total - 1;
  if (!Number.isFinite(start) || start < 0 || start >= total) {
    res.status(416).setHeader("Content-Range", `bytes */${total}`).end();
    return;
  }
  const safeEnd = Number.isFinite(end) ? Math.min(end, total - 1) : total - 1;
  const chunkSize = safeEnd - start + 1;

  res.status(206);
  res.setHeader("Content-Range", `bytes ${start}-${safeEnd}/${total}`);
  res.setHeader("Content-Length", chunkSize);
  fsSync.createReadStream(videoPath, { start, end: safeEnd }).pipe(res);
});

generateRouter.post("/describe-video", async (req, res) => {
  try {
    const originalPrompt = String(req.body?.originalPrompt || "");
    const motionPrompt = String(req.body?.motionPrompt || "");
    const textPrompt = String(req.body?.textPrompt || "");
    const style = String(req.body?.style || "—");
    const mode = String(req.body?.mode || "image").toLowerCase() === "text" ? "text" : "image";
    const durationSec = Number(req.body?.durationSec || 0);
    const historyId = String(req.body?.historyId || "").trim();

    const ctx = {
      originalPrompt,
      motionPrompt,
      style,
      durationSec,
      mode,
      textPrompt,
    };

    let description = "";
    let modelLabel = "";

    if (process.env.ANTHROPIC_API_KEY?.trim()) {
      try {
        description = await describeVideoWithClaude(ctx);
        modelLabel = "claude-sonnet-4-20250514";
      } catch (claudeErr) {
        console.warn("[describe-video] Claude failed, falling back to HF frame captions:", claudeErr?.message);
        description = await describeVideoFromVisualFrames({
          historyId,
          durationSec,
          ...ctx,
        });
        modelLabel = `${process.env.HF_VIDEO_FRAME_CAPTION_MODEL?.trim() || "Salesforce/blip-image-captioning-base"} (video frames)`;
      }
    } else {
      description = await describeVideoFromVisualFrames({
        historyId,
        durationSec,
        ...ctx,
      });
      modelLabel = `${process.env.HF_VIDEO_FRAME_CAPTION_MODEL?.trim() || "Salesforce/blip-image-captioning-base"} (video frames)`;
    }

    const saved = await saveVideoDescription(historyId, description);
    res.json({ description, saved, model: modelLabel });
  } catch (e) {
    console.error("[describe-video]", e?.message || e);
    res.status(e.status || 500).json({ error: e.message || "describe-video failed" });
  }
});
