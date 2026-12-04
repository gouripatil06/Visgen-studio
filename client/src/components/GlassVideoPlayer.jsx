import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

function PlayIcon({ paused }) {
  if (!paused) {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path d="M8 5v14M16 5v14" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    );
  }
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path d="M8 5.5 18 12 8 18.5V5.5Z" fill="currentColor" />
    </svg>
  );
}

function FullscreenIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return "0:00";
  const n = Math.floor(sec);
  const m = Math.floor(n / 60);
  const s = n % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function GlassVideoPlayer({
  src,
  className = "",
  showControls = true,
  onVideoRef,
  overlay,
}) {
  const videoRef = useRef(null);
  const [paused, setPaused] = useState(false);
  const [loop, setLoop] = useState(true);
  const [duration, setDuration] = useState(0);
  const [progressMs, setProgressMs] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [dragValue, setDragValue] = useState(0);

  const progress = useMemo(() => {
    if (dragging) return Math.max(0, Math.min(100, dragValue));
    const v = duration > 0 ? (progressMs / 1000 / duration) * 100 : 0;
    return Math.max(0, Math.min(100, v));
  }, [dragging, dragValue, duration, progressMs]);

  useLayoutEffect(() => {
    if (typeof onVideoRef === "function") {
      onVideoRef(videoRef.current);
      return () => onVideoRef(null);
    }
    return undefined;
  }, [src, onVideoRef]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;
    const updateMeta = () => {
      setDuration(Number(video.duration) || 0);
    };
    const updatePause = () => setPaused(video.paused);
    const onEnded = () => {
      // Backup loop trigger to avoid a black frame gap.
      if (video.loop) {
        video.currentTime = 0;
        void video.play().catch(() => {});
      }
    };
    video.addEventListener("loadedmetadata", updateMeta);
    video.addEventListener("durationchange", updateMeta);
    video.addEventListener("pause", updatePause);
    video.addEventListener("play", updatePause);
    video.addEventListener("ended", onEnded);
    updatePause();
    updateMeta();
    return () => {
      video.removeEventListener("loadedmetadata", updateMeta);
      video.removeEventListener("durationchange", updateMeta);
      video.removeEventListener("pause", updatePause);
      video.removeEventListener("play", updatePause);
      video.removeEventListener("ended", onEnded);
    };
  }, [src]);

  useEffect(() => {
    const id = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || dragging) return;
      setProgressMs((video.currentTime || 0) * 1000);
    }, 100);
    return () => window.clearInterval(id);
  }, [dragging]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, []);

  const onScrub = useCallback((value) => {
    const v = Number(value);
    setDragValue(v);
  }, []);

  const onScrubCommit = useCallback((value) => {
    const video = videoRef.current;
    const v = Number(value);
    setDragValue(v);
    if (video && Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = Math.max(0, Math.min(video.duration, (v / 100) * video.duration));
      setProgressMs(video.currentTime * 1000);
    }
  }, []);

  const enterFullscreen = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const host = video.parentElement;
    const fn = host?.requestFullscreen || host?.webkitRequestFullscreen || video.requestFullscreen || video.webkitRequestFullscreen;
    if (fn) fn.call(host || video);
  }, []);

  return (
    <div className={`relative h-full w-full ${className}`}>
      <video
        ref={videoRef}
        key={src}
        src={src}
        className="absolute inset-0 h-full w-full object-cover object-center [transform:translateZ(0)] [will-change:transform]"
        autoPlay
        muted
        playsInline
        loop={loop}
        preload="auto"
      />
      {overlay}
      {showControls ? (
        <div className="absolute inset-x-2 bottom-2 z-[5] rounded-xl border border-[rgba(255,255,255,0.14)] bg-[rgba(8,8,16,0.55)] p-2 backdrop-blur-md">
          <input
            type="range"
            min="0"
            max="100"
            step="0.05"
            value={progress}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              setDragging(true);
            }}
            onPointerUp={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDragging(false);
              onScrubCommit(e.currentTarget.value);
            }}
            onPointerCancel={(e) => {
              if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                e.currentTarget.releasePointerCapture(e.pointerId);
              }
              setDragging(false);
              onScrubCommit(e.currentTarget.value);
            }}
            onChange={(e) => onScrub(e.target.value)}
            onInput={(e) => onScrub(e.currentTarget.value)}
            className="h-1.5 w-full cursor-pointer accent-[#7f77dd]"
            aria-label="Video progress"
          />
          <div className="mt-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={togglePlay}
                className="rounded-md border border-[rgba(255,255,255,0.14)] bg-[rgba(0,0,0,0.4)] p-1.5 text-[rgba(255,255,255,0.9)]"
              >
                <PlayIcon paused={paused} />
              </button>
              <button
                type="button"
                onClick={() => setLoop((v) => !v)}
                className={`rounded-md border px-2 py-1 text-[11px] font-semibold ${
                  loop
                    ? "border-[rgba(127,119,221,0.45)] bg-[rgba(127,119,221,0.24)] text-[rgba(255,255,255,0.95)]"
                    : "border-[rgba(255,255,255,0.14)] bg-[rgba(0,0,0,0.35)] text-[rgba(255,255,255,0.72)]"
                }`}
              >
                Loop
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] text-[rgba(255,255,255,0.75)]">
                {fmtTime(progressMs / 1000)} / {fmtTime(duration)}
              </span>
              <button
                type="button"
                onClick={enterFullscreen}
                className="rounded-md border border-[rgba(255,255,255,0.14)] bg-[rgba(0,0,0,0.35)] p-1.5 text-[rgba(255,255,255,0.9)]"
              >
                <FullscreenIcon />
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

