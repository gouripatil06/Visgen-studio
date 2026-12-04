import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GlassVideoPlayer } from "./GlassVideoPlayer.jsx";

function FullscreenIcon({ exit }) {
  return exit ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 10h6M4 14h6M10 4v6M14 4v6M14 20v-6M10 20v-6M20 10h6M20 14h6"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function requestFullscreenEl(el) {
  const fn = el.requestFullscreen || el.webkitRequestFullscreen;
  return fn ? fn.call(el) : Promise.reject(new Error("Fullscreen not supported"));
}

/** Prefer element fullscreen; iOS Safari can use video-only full screen. */
function tryEnterVideoFullscreen(video) {
  if (!video) return Promise.reject(new Error("No video element"));
  const fn = video.requestFullscreen || video.webkitRequestFullscreen;
  if (fn) return fn.call(video);
  if (typeof video.webkitEnterFullscreen === "function") {
    video.webkitEnterFullscreen();
    return Promise.resolve();
  }
  return Promise.reject(new Error("Video fullscreen not supported"));
}

function exitFullscreenDoc() {
  if (document.fullscreenElement && document.exitFullscreen) {
    return document.exitFullscreen();
  }
  if (document.webkitFullscreenElement && document.webkitExitFullscreen) {
    return document.webkitExitFullscreen();
  }
  return Promise.resolve();
}

function fileStamp() {
  return new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
}

function extFromMime(mime) {
  const m = mime.toLowerCase();
  if (m.includes("png")) return "png";
  if (m.includes("jpeg") || m.includes("jpg")) return "jpg";
  if (m.includes("webp")) return "webp";
  if (m.includes("gif")) return "gif";
  if (m.includes("webm")) return "webm";
  if (m.includes("mp4") || m.includes("quicktime")) return "mp4";
  return "bin";
}

/** Saves a data: URL (image or video) with a sensible extension. */
function saveBlob(blob, filenameWithoutExtension, mimeHint = "") {
  const name = `${filenameWithoutExtension}.${extFromMime(blob.type || mimeHint || "")}`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.rel = "noreferrer";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function DownloadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 4v11m0 0 3.5-3.5M12 15l-3.5-3.5M5 19h14"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M12 3l1.7 4.8L18.5 9.5l-4.8 1.7L12 16l-1.7-4.8L5.5 9.5l4.8-1.7L12 3Z" fill="currentColor" />
      <path d="M18.5 14.5 19.3 17l2.5.8-2.5.8-.8 2.5-.8-2.5-2.5-.8 2.5-.8.8-2.5Z" fill="currentColor" opacity="0.8" />
    </svg>
  );
}

function DescribeVideoIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7A2.5 2.5 0 0 1 17.5 16h-6l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5v-7Z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path d="M8 9.5h8M8 12.5h5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

const previewChromeBtn =
  "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[rgba(255,255,255,0.14)] bg-[rgba(0,0,0,0.55)] text-[rgba(255,255,255,0.88)] shadow-sm backdrop-blur-sm transition-colors duration-200 hover:border-[rgba(93,202,165,0.35)] hover:bg-[rgba(0,0,0,0.72)]";

function ImageIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 16l4.5-6 4 5 3-4L20 18H4v-2z"
        stroke="currentColor"
        strokeWidth="1.2"
        opacity="0.55"
      />
      <circle cx="9" cy="9" r="1.6" fill="currentColor" opacity="0.45" />
      <rect
        x="3.5"
        y="4.5"
        width="17"
        height="15"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.2"
        opacity="0.35"
      />
    </svg>
  );
}

export function Canvas({
  /** Generation square size (px); preview frame matches so 1:1 images fill it without upscaling blur. */
  imageMaxPx = 1024,
  outputMode,
  onOutputModeChange,
  phase,
  imageUrl,
  videoUrl,
  videoDescription,
  videoDescriptionLoading,
  videoSourceMode,
  onVideoSourceModeChange,
  videoTextPrompt,
  onVideoTextPromptChange,
  uploadPreviewUrl,
  motionPrompt,
  onMotionPromptChange,
  durationSec,
  onDurationChange,
  videoSmoothness = "smooth",
  onVideoSmoothnessChange,
  onGenerateVideoDescription,
  canGenerateVideoDescription = false,
  onResetAll,
  onPickFile,
  onUseGeneratedImage,
  onGenerateVideo,
  animating,
  hasGeneratedImage,
}) {
  const fileRef = useRef(null);
  const previewAreaRef = useRef(null);
  const previewFrameRef = useRef(null);
  const previewImgRef = useRef(null);
  const previewVideoRef = useRef(null);
  const [previewIsFullscreen, setPreviewIsFullscreen] = useState(false);
  const [typedDescription, setTypedDescription] = useState("");
  const [imageBox, setImageBox] = useState(null);

  const onPreviewVideoRef = useCallback((el) => {
    previewVideoRef.current = el;
  }, []);

  const showShimmer = phase === "loading";

  const activeVisual = useMemo(() => {
    if (outputMode === "video" && videoUrl) return { kind: "video", src: videoUrl };
    if (imageUrl) return { kind: "image", src: imageUrl };
    return null;
  }, [outputMode, videoUrl, imageUrl]);

  const previewCapLimit = useMemo(() => {
    const cap = Math.max(256, Math.min(2048, Number(imageMaxPx) || 1024));
    return `min(${cap}px, 85vmin)`;
  }, [imageMaxPx]);

  const previewSizeLimit = useMemo(
    () => `min(100%, ${previewCapLimit})`,
    [previewCapLimit],
  );

  const previewFrameStyle = useMemo(() => {
    if (outputMode === "video" && videoUrl) {
      return {
        aspectRatio: "16 / 9",
        width: previewSizeLimit,
        maxWidth: "100%",
        maxHeight: "100%",
      };
    }
    if (!activeVisual) {
      return {
        aspectRatio: "1",
        width: previewSizeLimit,
        maxWidth: "100%",
        maxHeight: "100%",
      };
    }
    return undefined;
  }, [activeVisual, outputMode, previewSizeLimit, videoUrl]);

  const isImagePreview = activeVisual?.kind === "image" && !showShimmer;

  const recomputeImageBox = useCallback(() => {
    const area = previewAreaRef.current;
    const img = previewImgRef.current;
    if (!area || !img?.naturalWidth || !img.naturalHeight) return;

    const cap = Math.max(256, Math.min(2048, Number(imageMaxPx) || 1024));
    const vmin = Math.min(window.innerWidth, window.innerHeight) * 0.85;
    const capPx = Math.min(cap, vmin);
    const maxW = Math.min(area.clientWidth, capPx);
    const maxH = Math.min(area.clientHeight, capPx);
    const scale = Math.min(maxW / img.naturalWidth, maxH / img.naturalHeight);
    setImageBox({
      width: Math.max(1, Math.round(img.naturalWidth * scale)),
      height: Math.max(1, Math.round(img.naturalHeight * scale)),
    });
  }, [imageMaxPx]);

  useEffect(() => {
    setImageBox(null);
  }, [imageUrl]);

  useEffect(() => {
    if (!isImagePreview) {
      setImageBox(null);
      return;
    }
    const area = previewAreaRef.current;
    if (!area) return;
    const ro = new ResizeObserver(() => recomputeImageBox());
    ro.observe(area);
    return () => ro.disconnect();
  }, [isImagePreview, recomputeImageBox, imageUrl]);

  useEffect(() => {
    const sync = () => {
      const frame = previewFrameRef.current;
      const vid = previewVideoRef.current;
      const fsEl = document.fullscreenElement || document.webkitFullscreenElement;
      const fs =
        (Boolean(frame) && fsEl === frame) || (Boolean(vid) && fsEl === vid);
      setPreviewIsFullscreen(fs);
    };
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, []);

  useEffect(() => {
    const text = String(videoDescription || "").trim();
    if (!text) {
      setTypedDescription("");
      return;
    }
    const words = text.split(/\s+/).filter(Boolean);
    let idx = 0;
    setTypedDescription("");
    const timer = window.setInterval(() => {
      idx += 1;
      setTypedDescription(words.slice(0, idx).join(" "));
      if (idx >= words.length) window.clearInterval(timer);
    }, 55);
    return () => window.clearInterval(timer);
  }, [videoDescription]);

  const togglePreviewFullscreen = useCallback(() => {
    const frame = previewFrameRef.current;
    const vid = previewVideoRef.current;
    const fsEl = document.fullscreenElement || document.webkitFullscreenElement;

    if (fsEl && (fsEl === frame || fsEl === vid)) {
      void exitFullscreenDoc();
      return;
    }

    const isVideoView = outputMode === "video" && Boolean(videoUrl);
    if (isVideoView && vid) {
      void tryEnterVideoFullscreen(vid).catch(() => {
        if (frame) void requestFullscreenEl(frame).catch(() => {});
      });
      return;
    }

    if (frame) void requestFullscreenEl(frame).catch(() => {});
  }, [outputMode, videoUrl]);

  const downloadImage = useCallback(() => {
    if (!imageUrl || !imageUrl.startsWith("data:")) return;
    const comma = imageUrl.indexOf(",");
    if (comma < 0) return;
    const header = imageUrl.slice(5, comma);
    const parts = header.split(";").map((p) => p.trim());
    const mime = parts[0] || "image/png";
    const b64 = imageUrl.slice(comma + 1);
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    saveBlob(new Blob([arr], { type: mime }), `visgen-image-${fileStamp()}`, mime);
  }, [imageUrl]);

  const downloadVideo = useCallback(() => {
    if (!videoUrl) return;
    if (videoUrl.startsWith("data:")) {
      const comma = videoUrl.indexOf(",");
      if (comma < 0) return;
      const header = videoUrl.slice(5, comma);
      const parts = header.split(";").map((p) => p.trim());
      const mime = parts[0] || "video/mp4";
      const b64 = videoUrl.slice(comma + 1);
      const bin = atob(b64);
      const arr = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      saveBlob(new Blob([arr], { type: mime }), `visgen-video-${fileStamp()}`, mime);
      return;
    }
    void fetch(videoUrl)
      .then((res) => {
        if (!res.ok) throw new Error("download failed");
        return res.blob();
      })
      .then((blob) => saveBlob(blob, `visgen-video-${fileStamp()}`, "video/mp4"))
      .catch(() => {});
  }, [videoUrl]);

  const onDrop = useCallback(
    (e) => {
      e.preventDefault();
      const f = e.dataTransfer.files?.[0];
      if (f && f.type.startsWith("image/")) onPickFile(f);
    },
    [onPickFile],
  );

  return (
    <section className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 p-4 pr-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] p-0.5">
            <button
              type="button"
              onClick={() => onOutputModeChange("image")}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 ease-in-out ${
                outputMode === "image"
                  ? "border border-[rgba(29,158,117,0.45)] bg-[rgba(29,158,117,0.2)] text-[rgba(255,255,255,0.92)]"
                  : "border border-transparent text-[rgba(255,255,255,0.45)] hover:text-[rgba(255,255,255,0.78)]"
              }`}
            >
              Image output
            </button>
            <button
              type="button"
              onClick={() => onOutputModeChange("video")}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition-all duration-200 ease-in-out ${
                outputMode === "video"
                  ? "border border-[rgba(29,158,117,0.45)] bg-[rgba(29,158,117,0.2)] text-[rgba(255,255,255,0.92)]"
                  : "border border-transparent text-[rgba(255,255,255,0.45)] hover:text-[rgba(255,255,255,0.78)]"
              }`}
            >
              Video output
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onResetAll}
          className="rounded-full border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] px-3 py-1.5 text-xs font-semibold text-[rgba(255,255,255,0.78)] transition-colors duration-200 ease-in-out hover:border-[rgba(127,119,221,0.35)] hover:text-[rgba(255,255,255,0.94)]"
          title="Reset prompts, settings, and outputs"
        >
          Refresh
        </button>
      </div>

      <div
        ref={previewAreaRef}
        className="flex h-full min-h-0 min-w-0 flex-1 items-center justify-center py-1"
      >
        {isImagePreview ? (
          <div
            ref={previewFrameRef}
            className="vg-preview-frame relative shrink-0 overflow-hidden rounded-[14px] border border-[rgba(255,255,255,0.1)]"
            style={
              imageBox
                ? { width: imageBox.width, height: imageBox.height }
                : { maxWidth: previewCapLimit, maxHeight: previewCapLimit }
            }
          >
            <img
              ref={previewImgRef}
              key={activeVisual.src}
              alt="Generated"
              src={activeVisual.src}
              onLoad={recomputeImageBox}
              className="vg-fade-in block h-full w-full"
            />
            <div className="absolute right-2 top-2 z-20 flex flex-row-reverse items-center gap-1.5">
              <button
                type="button"
                onClick={togglePreviewFullscreen}
                className={previewChromeBtn}
                aria-label={previewIsFullscreen ? "Exit full screen" : "View image full screen"}
                title={previewIsFullscreen ? "Exit full screen (Esc)" : "Full screen image"}
              >
                <FullscreenIcon exit={previewIsFullscreen} />
              </button>
              <button
                type="button"
                onClick={downloadImage}
                className={previewChromeBtn}
                aria-label="Download image"
                title="Download image"
              >
                <DownloadIcon />
              </button>
            </div>
          </div>
        ) : (
        <div
          ref={previewFrameRef}
          className={`vg-preview-frame relative flex max-h-full max-w-full items-center justify-center overflow-hidden rounded-[14px] border border-[rgba(255,255,255,0.1)] bg-[rgba(0,0,0,0.35)] backdrop-blur-sm ${
            showShimmer ? "vg-canvas-shimmer" : ""
          }`}
          style={previewFrameStyle}
        >
          <div className="vg-shimmer" />
          {showShimmer ? <div className="vg-shimmer vg-shimmer-active" /> : null}

          {activeVisual && !showShimmer ? (
            <div className="absolute right-2 top-2 z-20 flex flex-row-reverse items-center gap-1.5">
              <button
                type="button"
                onClick={togglePreviewFullscreen}
                className={previewChromeBtn}
                aria-label={
                  previewIsFullscreen
                    ? "Exit full screen"
                    : outputMode === "video" && videoUrl
                      ? "View video full screen"
                      : "View image full screen"
                }
                title={
                  previewIsFullscreen
                    ? "Exit full screen (Esc)"
                    : outputMode === "video" && videoUrl
                      ? "Full screen video"
                      : "Full screen image"
                }
              >
                <FullscreenIcon exit={previewIsFullscreen} />
              </button>
              {outputMode === "video" && videoUrl ? (
                <button
                  type="button"
                  onClick={downloadVideo}
                  className={previewChromeBtn}
                  aria-label="Download video"
                  title="Download video"
                >
                  <DownloadIcon />
                </button>
              ) : null}
            </div>
          ) : null}

          {!activeVisual ? (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.03)] text-[rgba(255,255,255,0.35)]">
                <ImageIcon />
              </div>
              <p className="text-sm text-[rgba(255,255,255,0.35)]">Your creation appears here</p>
            </div>
          ) : activeVisual.kind === "video" ? (
            <GlassVideoPlayer
              src={activeVisual.src}
              onVideoRef={onPreviewVideoRef}
              className="vg-preview-video vg-fade-in absolute inset-0 z-[1]"
            />
          ) : null}
        </div>
        )}
      </div>
      {outputMode === "video" && videoUrl ? (
        <div className="vg-panel -mt-1 rounded-[12px] border border-[rgba(127,119,221,0.2)] bg-[rgba(11,11,20,0.82)] p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <div className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[rgba(127,119,221,0.85)]">
              AI Video Insight
            </div>
            <button
              type="button"
              onClick={onGenerateVideoDescription}
              disabled={!canGenerateVideoDescription || videoDescriptionLoading}
              className="inline-flex items-center gap-1.5 rounded-md border border-[rgba(127,119,221,0.42)] bg-[rgba(127,119,221,0.15)] px-2 py-1 text-[11px] font-semibold text-[rgba(230,226,255,0.95)] transition-all hover:bg-[rgba(127,119,221,0.26)] disabled:cursor-not-allowed disabled:opacity-40"
              title="Generate text description for this video"
            >
              <DescribeVideoIcon />
              {videoDescriptionLoading ? "Generating..." : "Describe"}
            </button>
          </div>
          {videoDescriptionLoading ? (
            <div className="flex items-start gap-3">
              <div className="mt-0.5 text-[rgba(127,119,221,0.92)]">
                <SparkleIcon />
              </div>
              <div className="w-full space-y-2">
                <div className="h-3 w-[84%] animate-pulse rounded bg-[rgba(255,255,255,0.12)]" />
                <div className="h-3 w-[92%] animate-pulse rounded bg-[rgba(255,255,255,0.1)]" />
                <div className="h-3 w-[68%] animate-pulse rounded bg-[rgba(255,255,255,0.08)]" />
              </div>
            </div>
          ) : typedDescription ? (
            <div className="flex items-start gap-3">
              <div className="mt-0.5 text-[rgba(127,119,221,0.92)]">
                <SparkleIcon />
              </div>
              <div>
                <p className="mt-1 text-sm leading-relaxed text-[rgba(255,255,255,0.82)]">
                  {typedDescription}
                </p>
              </div>
            </div>
          ) : (
            <p className="text-sm text-[rgba(255,255,255,0.52)]">
              Click the icon button to generate a text description of this video.
            </p>
          )}
        </div>
      ) : null}

      <div className="vg-panel mt-auto space-y-3 rounded-[12px] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[rgba(255,255,255,0.55)]">
            Video
          </span>
          <div className="inline-flex rounded-full border border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.03)] p-0.5">
            <button
              type="button"
              onClick={() => onVideoSourceModeChange("image")}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all duration-200 ease-in-out ${
                videoSourceMode === "image"
                  ? "border border-[rgba(29,158,117,0.45)] bg-[rgba(29,158,117,0.2)] text-[rgba(255,255,255,0.92)]"
                  : "border border-transparent text-[rgba(255,255,255,0.45)] hover:text-[rgba(255,255,255,0.78)]"
              }`}
            >
              From image
            </button>
            <button
              type="button"
              onClick={() => onVideoSourceModeChange("text")}
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition-all duration-200 ease-in-out ${
                videoSourceMode === "text"
                  ? "border border-[rgba(29,158,117,0.45)] bg-[rgba(29,158,117,0.2)] text-[rgba(255,255,255,0.92)]"
                  : "border border-transparent text-[rgba(255,255,255,0.45)] hover:text-[rgba(255,255,255,0.78)]"
              }`}
            >
              From text
            </button>
          </div>
        </div>

        {videoSourceMode === "image" ? (
          <div className="grid gap-3 lg:grid-cols-[1fr_1.2fr_auto] lg:items-end">
            <div>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onPickFile(f);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={onDrop}
                className="flex h-[84px] w-full items-center justify-center rounded-lg border border-dashed border-[rgba(255,255,255,0.14)] bg-[rgba(0,0,0,0.25)] px-3 text-center text-xs text-[rgba(255,255,255,0.45)] transition-colors duration-200 ease-in-out hover:border-[rgba(93,202,165,0.35)] hover:text-[rgba(255,255,255,0.65)]"
              >
                {uploadPreviewUrl ? (
                  <span className="flex items-center gap-2">
                    <img
                      src={uploadPreviewUrl}
                      alt="Upload preview"
                      className="h-14 w-14 rounded-md object-cover"
                    />
                    <span className="text-left">
                      Image ready
                      <br />
                      <span className="text-[10px] text-[rgba(255,255,255,0.35)]">
                        Drop another to replace
                      </span>
                    </span>
                  </span>
                ) : (
                  <span>
                    Drop an image, or click to upload
                    <br />
                    <span className="text-[10px] text-[rgba(255,255,255,0.3)]">
                      Or use your last generated image below
                    </span>
                  </span>
                )}
              </button>
              {hasGeneratedImage ? (
                <button
                  type="button"
                  onClick={onUseGeneratedImage}
                  className="mt-2 text-[11px] font-medium text-[#7F77DD] transition-opacity duration-200 ease-in-out hover:opacity-85"
                >
                  Use generated image
                </button>
              ) : null}
            </div>

            <label className="block text-[11px] text-[rgba(255,255,255,0.45)]">
              <span className="mb-1 block">
                Video prompt (motion, style, extra detail)
              </span>
              <textarea
                value={motionPrompt}
                onChange={(e) => onMotionPromptChange(e.target.value)}
                rows={3}
                placeholder="e.g. slow dolly in, golden hour rim light, subtle wind in fabric, cinematic…"
                className="min-h-[72px] w-full resize-y rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.35)] px-3 py-2 text-sm text-[rgba(255,255,255,0.88)] outline-none transition-[border-color] duration-200 ease-in-out placeholder:text-[rgba(255,255,255,0.25)] focus:border-[rgba(93,202,165,0.35)]"
              />
            </label>

            <div className="flex flex-col gap-2 lg:items-end">
              <div className="flex items-center gap-1.5">
                {[2, 4, 6].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onDurationChange(d)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all duration-200 ease-in-out ${
                      durationSec === d
                        ? "border-[rgba(29,158,117,0.45)] bg-[rgba(29,158,117,0.2)] text-[rgba(255,255,255,0.92)]"
                        : "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] text-[rgba(255,255,255,0.45)] hover:border-[rgba(255,255,255,0.14)]"
                    }`}
                  >
                    {d}s
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {["fast", "smooth", "cinema"].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onVideoSmoothnessChange?.(m)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold capitalize transition-all duration-200 ease-in-out ${
                      videoSmoothness === m
                        ? "border-[rgba(127,119,221,0.5)] bg-[rgba(83,74,183,0.24)] text-[rgba(255,255,255,0.94)]"
                        : "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] text-[rgba(255,255,255,0.45)] hover:border-[rgba(255,255,255,0.14)]"
                    }`}
                    title={
                      m === "cinema"
                        ? "Smoothest: HF uses more frames & steps; Pollinations uses highest FPS + best local encode (slowest)"
                        : m === "smooth"
                          ? "Balanced: smoother motion than Fast (HF + improved local Ken Burns)"
                          : "Fastest preview; lighter motion (HF + local)"
                    }
                  >
                    {m}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={animating}
                onClick={onGenerateVideo}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[rgba(29,158,117,0.45)] bg-[rgba(13,110,86,0.22)] px-3 py-2 text-sm font-semibold text-[rgba(255,255,255,0.92)] transition-all duration-200 ease-in-out hover:bg-[rgba(13,110,86,0.32)] disabled:cursor-not-allowed disabled:opacity-45 lg:w-auto"
              >
                {animating ? "Generating…" : "Generate video →"}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 lg:grid-cols-[1fr_auto] lg:items-end">
            <label className="block text-[11px] text-[rgba(255,255,255,0.45)]">
              <span className="mb-1 block">Describe the full video (no image required)</span>
              <textarea
                value={videoTextPrompt}
                onChange={(e) => onVideoTextPromptChange(e.target.value)}
                rows={4}
                placeholder="e.g. A red fox running through a snowy forest at dawn, handheld camera, shallow depth of field…"
                className="min-h-[100px] w-full resize-y rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.35)] px-3 py-2 text-sm text-[rgba(255,255,255,0.88)] outline-none transition-[border-color] duration-200 ease-in-out placeholder:text-[rgba(255,255,255,0.25)] focus:border-[rgba(93,202,165,0.35)]"
              />
            </label>
            <div className="flex flex-col gap-2 lg:min-w-[140px]">
              <div className="text-[10px] font-medium text-[rgba(255,255,255,0.35)]">
                Length
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[2, 4, 6].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onDurationChange(d)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all duration-200 ease-in-out ${
                      durationSec === d
                        ? "border-[rgba(29,158,117,0.45)] bg-[rgba(29,158,117,0.2)] text-[rgba(255,255,255,0.92)]"
                        : "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] text-[rgba(255,255,255,0.45)] hover:border-[rgba(255,255,255,0.14)]"
                    }`}
                  >
                    {d}s
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {["fast", "smooth", "cinema"].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onVideoSmoothnessChange?.(m)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold capitalize transition-all duration-200 ease-in-out ${
                      videoSmoothness === m
                        ? "border-[rgba(127,119,221,0.5)] bg-[rgba(83,74,183,0.24)] text-[rgba(255,255,255,0.94)]"
                        : "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] text-[rgba(255,255,255,0.45)] hover:border-[rgba(255,255,255,0.14)]"
                    }`}
                    title={
                      m === "cinema"
                        ? "Smoothest: HF uses more frames & steps; Pollinations uses highest FPS + best local encode (slowest)"
                        : m === "smooth"
                          ? "Balanced: smoother motion than Fast (HF + improved local Ken Burns)"
                          : "Fastest preview; lighter motion (HF + local)"
                    }
                  >
                    {m}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={animating}
                onClick={onGenerateVideo}
                className="mt-1 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[rgba(29,158,117,0.45)] bg-[rgba(13,110,86,0.22)] px-3 py-2 text-sm font-semibold text-[rgba(255,255,255,0.92)] transition-all duration-200 ease-in-out hover:bg-[rgba(13,110,86,0.32)] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {animating ? "Generating…" : "Generate video →"}
              </button>
            </div>
          </div>
        )}
      </div>

    </section>
  );
}
