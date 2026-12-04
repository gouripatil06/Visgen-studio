import { execFile } from "node:child_process";
import { promisify } from "node:util";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import ffmpegPath from "ffmpeg-static";

const execFileAsync = promisify(execFile);

function clamp(n, lo, hi) {
  return Math.min(hi, Math.max(lo, n));
}

function guessRasterExt(buf) {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return ".jpg";
  if (buf.length >= 4 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return ".png";
  return ".png";
}

/**
 * Short MP4: slow zoom on a still (Ken Burns). Uses ffmpeg-static binary — no cloud credits.
 * Accepts PNG or JPEG bytes.
 */
export async function rasterImageBufferToKenBurnsMp4(imageBuffer, durationSec, smoothness = "smooth") {
  if (!ffmpegPath) {
    const err = new Error(
      "Bundled ffmpeg is unavailable on this platform. Install a system ffmpeg or use Hugging Face video instead.",
    );
    err.status = 500;
    throw err;
  }

  const sec = clamp(Number(durationSec) || 4, 2, 10);
  const raw = String(smoothness || "smooth").toLowerCase();
  const mode = raw === "fast" ? "fast" : raw === "cinema" ? "cinema" : "smooth";

  const fps = mode === "fast" ? 24 : mode === "cinema" ? 50 : 42;
  const totalFrames = Math.max(fps * 2, Math.round(sec * fps));
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), "vg-kb-"));
  const ext = guessRasterExt(imageBuffer);
  const inputPath = path.join(tmp, `frame${ext}`);
  const outputPath = path.join(tmp, "out.mp4");
  await fs.writeFile(inputPath, imageBuffer);

  const zoomAmount = mode === "fast" ? 0.09 : mode === "cinema" ? 0.086 : 0.102;
  const panMax = mode === "fast" ? 0 : mode === "cinema" ? 22 : 16;
  const x264Preset = mode === "fast" ? "veryfast" : mode === "cinema" ? "medium" : "fast";
  const crf = mode === "fast" ? "25" : mode === "cinema" ? "20" : "22";

  const xCenter = "iw/2-(iw/zoom/2)";
  const xExpr = panMax > 0 ? `${xCenter}+${panMax}*(on/${totalFrames}-0.5)` : xCenter;

  const vf = [
    "scale=960:540:force_original_aspect_ratio=decrease",
    "pad=960:540:(ow-iw)/2:(oh-ih)/2",
    `zoompan=z='1+${zoomAmount}*(0.5-0.5*cos(PI*on/${totalFrames}))':d=1:x='${xExpr}':y='ih/2-(ih/zoom/2)':s=960x540:fps=${fps}`,
  ].join(",");

  try {
    await execFileAsync(
      ffmpegPath,
      [
        "-hide_banner",
        "-loglevel",
        "error",
        "-y",
        "-loop",
        "1",
        "-i",
        inputPath,
        "-vf",
        vf,
        "-frames:v",
        String(totalFrames),
        "-pix_fmt",
        "yuv420p",
        "-c:v",
        "libx264",
        "-profile:v",
        "main",
        "-level:v",
        "4.0",
        "-preset",
        x264Preset,
        "-crf",
        crf,
        "-r",
        String(fps),
        "-g",
        String(fps * 2),
        "-movflags",
        "+faststart",
        outputPath,
      ],
      { maxBuffer: 80 * 1024 * 1024 },
    );
    const buf = await fs.readFile(outputPath);
    return buf;
  } catch (e) {
    const err = new Error(
      e?.stderr?.toString?.() || e?.message || "ffmpeg Ken Burns encode failed",
    );
    err.status = 500;
    throw err;
  } finally {
    await fs.rm(tmp, { recursive: true, force: true }).catch(() => {});
  }
}
