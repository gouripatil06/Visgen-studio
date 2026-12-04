import { rasterImageBufferToKenBurnsMp4 } from "./kenBurnsVideo.js";

const LEGACY_IMAGE_BASE = "https://image.pollinations.ai/prompt";
const GEN_IMAGE_BASE = "https://gen.pollinations.ai/image";

function clampDim(n, lo, hi) {
  return Math.min(hi, Math.max(lo, Math.round(Number(n) || lo)));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parsePollinationsErrorBody(txt, status) {
  const raw = String(txt || "").trim();
  if (!raw) return `Pollinations image error (${status})`;
  try {
    const j = JSON.parse(raw);
    const inner = j?.error?.message;
    if (typeof inner === "string") {
      try {
        const nested = JSON.parse(inner);
        if (nested?.message) return String(nested.message);
      } catch {
        return inner;
      }
      return inner;
    }
    if (typeof j?.error === "string") return j.error;
    if (typeof j?.message === "string") return j.message;
  } catch {
    /* plain text */
  }
  return raw.slice(0, 400);
}

function isRetryablePollinationsStatus(status) {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function humanizePollinationsError(detail) {
  const m = String(detail || "");
  if (/queue full/i.test(m)) {
    return "Pollinations queue is full for your IP. Retrying with Hugging Face if configured…";
  }
  if (/rate limit|too many requests/i.test(m)) {
    return "Pollinations rate limit hit. Retrying with Hugging Face if configured…";
  }
  return m;
}

/** True when Pollinations is overloaded — safe to try another image backend. */
export function isPollinationsCapacityError(err) {
  if (err?.pollinationsCapacity) return true;
  const m = String(err?.message || err || "");
  return /queue full|rate limit|too many requests|failed_to_schedule/i.test(m);
}

async function fetchImageWithRetry(url, { attempts = 3 } = {}) {
  let lastDetail = "";
  let lastStatus = 502;
  for (let i = 0; i < attempts; i++) {
    const res = await fetch(url, { method: "GET" });
    if (res.ok) return res;
    lastStatus = res.status;
    lastDetail = parsePollinationsErrorBody(await res.text().catch(() => ""), res.status);
    if (!isRetryablePollinationsStatus(res.status) || i === attempts - 1) break;
    await sleep(1500 * (i + 1));
  }
  const err = new Error(humanizePollinationsError(lastDetail));
  err.status = lastStatus === 429 ? 429 : 502;
  err.pollinationsCapacity = isPollinationsCapacityError({ message: lastDetail });
  throw err;
}

/**
 * Text → image via Pollinations.
 * Uses gen.pollinations.ai when apiKey is set; otherwise legacy free endpoint (IP queue limits).
 */
export async function pollinationsTextToImageDataUrl({
  prompt,
  width,
  height,
  referrer = "VisGenStudio",
  apiKey = "",
}) {
  const w = clampDim(width, 256, 1024);
  const h = clampDim(height, 256, 1024);
  const key = String(apiKey || "").trim();
  const pathSeg = encodeURIComponent(prompt);

  let url;
  let model;
  if (key) {
    url = new URL(`${GEN_IMAGE_BASE}/${pathSeg}`);
    url.searchParams.set("key", key);
    url.searchParams.set("width", String(w));
    url.searchParams.set("height", String(h));
    url.searchParams.set("model", "flux");
    url.searchParams.set("nologo", "true");
    model = "pollinations:gen.pollinations.ai/image";
  } else {
    url = new URL(`${LEGACY_IMAGE_BASE}/${pathSeg}`);
    url.searchParams.set("width", String(w));
    url.searchParams.set("height", String(h));
    url.searchParams.set("referrer", referrer);
    url.searchParams.set("nologo", "true");
    model = "pollinations:image.pollinations.ai";
  }

  const t0 = Date.now();
  const res = await fetchImageWithRetry(url.toString());
  const buf = Buffer.from(await res.arrayBuffer());
  const ct = res.headers.get("content-type") || "image/jpeg";
  const mime = ct.startsWith("image/") ? ct.split(";")[0].trim() : "image/jpeg";
  const b64 = buf.toString("base64");
  return {
    imageDataUrl: `data:${mime};base64,${b64}`,
    inferenceMs: Date.now() - t0,
    model,
  };
}

/**
 * Text → video via gen.pollinations.ai (requires free API key from enter.pollinations.ai).
 */
export async function pollinationsGenTextToVideoDataUrl({ textPrompt, durationSec: _durationSec, apiKey }) {
  const key = apiKey?.trim();
  if (!key) {
    const err = new Error("Missing POLLINATIONS_API_KEY for cloud text-to-video on Pollinations backend.");
    err.status = 400;
    throw err;
  }

  const pathSeg = encodeURIComponent(textPrompt.trim());
  const u = new URL(`https://gen.pollinations.ai/video/${pathSeg}`);
  u.searchParams.set("key", key);
  const t0 = Date.now();
  const res = await fetch(u.toString(), {
    method: "GET",
    headers: { Accept: "video/mp4,video/*,*/*" },
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    let detail = txt?.slice(0, 500) || `Pollinations video error (${res.status})`;
    try {
      const j = JSON.parse(txt);
      if (j?.error?.message) detail = j.error.message;
    } catch {
      /* keep */
    }
    const err = new Error(detail);
    err.status = res.status === 401 ? 401 : 502;
    throw err;
  }

  const buf = Buffer.from(await res.arrayBuffer());
  const ct = res.headers.get("content-type") || "";
  const mime = ct.includes("webm") ? "video/webm" : "video/mp4";
  return {
    videoUrl: `data:${mime};base64,${buf.toString("base64")}`,
    inferenceMs: Date.now() - t0,
    model: "pollinations:gen.pollinations.ai/video",
  };
}

/** Decode data URL or raw base64 PNG/JPEG bytes. */
export function decodeImageToPngBuffer(imageBase64) {
  let b64 = String(imageBase64 || "").trim();
  if (b64.includes(",")) b64 = b64.split(",")[1] || "";
  const buf = Buffer.from(b64, "base64");
  if (!buf.length) {
    const err = new Error("Invalid image data");
    err.status = 400;
    throw err;
  }
  return buf;
}

/**
 * Free motion clip: Ken Burns MP4 from a still (uploaded or generated).
 */
export async function pollinationsKenBurnsVideoFromImageBase64({
  imageBase64,
  durationSec,
  smoothness = "smooth",
}) {
  const pngOrJpeg = decodeImageToPngBuffer(imageBase64);
  const t0 = Date.now();
  const mp4 = await rasterImageBufferToKenBurnsMp4(pngOrJpeg, durationSec, smoothness);
  return {
    videoUrl: `data:video/mp4;base64,${mp4.toString("base64")}`,
    inferenceMs: Date.now() - t0,
    model: "visgen:ken-burns-local",
  };
}

/**
 * Free text "video": still from Pollinations, then Ken Burns (no Pollinations video key).
 */
export async function pollinationsKenBurnsVideoFromText({
  textPrompt,
  durationSec,
  smoothness = "smooth",
  width = 960,
  height = 540,
  apiKey = "",
}) {
  const { imageDataUrl, inferenceMs: imgMs } = await pollinationsTextToImageDataUrl({
    prompt: textPrompt.trim(),
    width,
    height,
    apiKey,
  });
  const buf = decodeImageToPngBuffer(imageDataUrl.split(",")[1] || "");
  const t0 = Date.now();
  const mp4 = await rasterImageBufferToKenBurnsMp4(buf, durationSec, smoothness);
  return {
    videoUrl: `data:video/mp4;base64,${mp4.toString("base64")}`,
    inferenceMs: imgMs + (Date.now() - t0),
    model: "pollinations:image+ken-burns-local",
  };
}
