export function SetupApiBanner({
  generationBackend = "hf",
  huggingFace,
  pollinations,
  onDismiss,
}) {
  if (generationBackend === "pollinations") {
    return (
      <div className="mx-4 mb-2 mt-1 shrink-0 rounded-xl border border-sky-500/35 bg-[rgba(12,32,48,0.55)] px-4 py-3 text-sm text-[rgba(255,255,255,0.88)] backdrop-blur-sm md:mx-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-2">
            <p className="font-semibold text-sky-100/95">Free generation mode</p>
            <p className="text-[13px] leading-relaxed text-[rgba(255,255,255,0.78)]">
              Images use{" "}
              <a
                className="text-sky-200/95 underline decoration-sky-400/40 underline-offset-2 hover:decoration-sky-300/80"
                href="https://pollinations.ai/"
                target="_blank"
                rel="noreferrer"
              >
                Pollinations
              </a>{" "}
              (no Hugging Face credits; community rate limits). If the queue is full and you have{" "}
              <code className="rounded bg-black/30 px-1 py-0.5 text-xs">HUGGINGFACE_API_KEY</code> in{" "}
              <code className="rounded bg-black/30 px-1 py-0.5 text-xs">.env</code>, images auto-fallback to HF.
              Videos are a short{" "}
              <strong className="font-semibold text-white/90">zoom motion clip</strong> built locally with ffmpeg
              (no cloud video charges). Optional{" "}
              <code className="rounded bg-black/30 px-1 py-0.5 text-xs">POLLINATIONS_API_KEY</code> enables full
              AI text-to-video via{" "}
              <a
                className="text-sky-200/95 underline decoration-sky-400/40 underline-offset-2 hover:decoration-sky-300/80"
                href="https://enter.pollinations.ai/"
                target="_blank"
                rel="noreferrer"
              >
                Pollinations (free signup)
              </a>
              {pollinations ? " — key detected." : " — not set (Ken Burns + image path only)."}
            </p>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-white/80 transition-colors duration-200 hover:bg-white/10"
          >
            Dismiss
          </button>
        </div>
      </div>
    );
  }

  if (huggingFace) return null;

  return (
    <div className="mx-4 mb-2 mt-1 shrink-0 rounded-xl border border-amber-500/40 bg-[rgba(40,32,12,0.55)] px-4 py-3 text-sm text-[rgba(255,255,255,0.88)] backdrop-blur-sm md:mx-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-2">
          <p className="font-semibold text-amber-100/95">Hugging Face token needed</p>
          <p className="text-[13px] leading-relaxed text-[rgba(255,255,255,0.78)]">
            Images and Animate (video) both use{" "}
            <code className="rounded bg-black/30 px-1 py-0.5 text-xs">HUGGINGFACE_API_KEY</code>{" "}
            with Inference Providers. Add it to <code className="rounded bg-black/30 px-1 py-0.5 text-xs">.env</code>{" "}
            at the project root, then restart <code className="rounded bg-black/30 px-1 py-0.5 text-xs">npm run dev</code>
            , or set <code className="rounded bg-black/30 px-1 py-0.5 text-xs">GENERATION_BACKEND=pollinations</code> for
            a no-HF-credits path.
          </p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          className="shrink-0 rounded-lg border border-white/10 bg-white/5 px-2.5 py-1 text-xs font-medium text-white/80 transition-colors duration-200 hover:bg-white/10"
        >
          Dismiss
        </button>
      </div>
    </div>
  );
}
