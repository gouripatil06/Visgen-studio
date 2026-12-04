import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import ffmpegPath from "ffmpeg-static";

const execFileAsync = promisify(execFile);

function parseVideoDataUrl(dataUrl) {
  if (typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) return null;
  const idx = dataUrl.indexOf(",");
  if (idx < 0) return null;
  const header = dataUrl.slice(5, idx);
  const parts = header.split(";").map((p) => p.trim().toLowerCase());
  const mime = parts[0] || "video/mp4";
  const isBase64 = parts.includes("base64");
  if (!isBase64) return null;
  try {
    const buf = Buffer.from(dataUrl.slice(idx + 1), "base64");
    return { mime, buffer: buf };
  } catch {
    return null;
  }
}

function extFromMime(mime = "") {
  const m = mime.toLowerCase();
  if (m.includes("webm")) return ".webm";
  if (m.includes("mp4") || m.includes("quicktime")) return ".mp4";
  return ".bin";
}

async function transcodeToReferenceMp4(inputPath, outputPath) {
  if (!ffmpegPath) {
    const err = new Error("ffmpeg-static unavailable on this platform");
    err.status = 500;
    throw err;
  }
  await execFileAsync(
    ffmpegPath,
    [
      "-i",
      inputPath,
      "-c:v",
      "libx264",
      "-profile:v",
      "high",
      "-r",
      "30",
      "-b:v",
      "1.4M",
      "-pix_fmt",
      "yuv420p",
      "-preset",
      "slow",
      "-crf",
      "18",
      "-movflags",
      "+faststart",
      outputPath,
    ],
    { maxBuffer: 60 * 1024 * 1024 },
  );
}

/** Re-encode any generated clip (HF, Pollinations, etc.) to the reference H.264 MP4 profile before save/serve. */
export async function normalizeVideoDataUrlToMp4Buffer(videoDataUrl) {
  const parsed = parseVideoDataUrl(videoDataUrl);
  if (!parsed?.buffer?.length) {
    const err = new Error("Invalid generated video payload");
    err.status = 500;
    throw err;
  }

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "vg-video-"));
  const inputPath = path.join(tmpDir, `input${extFromMime(parsed.mime)}`);
  const outputPath = path.join(tmpDir, "output.mp4");
  try {
    await fs.writeFile(inputPath, parsed.buffer);
    await transcodeToReferenceMp4(inputPath, outputPath);
    return await fs.readFile(outputPath);
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true }).catch(() => {});
  }
}

