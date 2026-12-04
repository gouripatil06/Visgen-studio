import { useEffect, useRef } from "react";

function CinematicIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M4 7h16v10H4V7z"
        stroke="currentColor"
        strokeWidth="1.3"
        opacity="0.9"
      />
      <path d="M8 4v16M16 4v16" stroke="currentColor" strokeWidth="1.1" opacity="0.35" />
    </svg>
  );
}

function SciFiIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 3l7 4v10l-7 4-7-4V7l7-4z"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" opacity="0.85" />
    </svg>
  );
}

function NeonIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M6 18L18 6M8 6h4v4M12 14h4v4"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function AbstractIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 19c4-8 10-14 14-14M5 5c3 3 6 14 14 19"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function RealisticIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <circle cx="12" cy="12" r="6.5" stroke="currentColor" strokeWidth="1.2" opacity="0.85" />
      <path
        d="M12 5.5v2M12 16.5v2M5.5 12h2M16.5 12h2"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.45"
      />
      <circle cx="12" cy="12" r="1.8" fill="currentColor" opacity="0.5" />
    </svg>
  );
}

function AnimeIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M8 10c1.2-2 6.8-2 8 0M9.5 14.5c1 1.2 4 1.2 5 0"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <path
        d="M12 4c-5 2-7 7-6 12 .6 3 3 5 6 5s5.4-2 6-5c1-5-1-10-6-12z"
        stroke="currentColor"
        strokeWidth="1.15"
        opacity="0.85"
      />
    </svg>
  );
}

function CyberPunkIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 9h14v7H5V9z"
        stroke="currentColor"
        strokeWidth="1.2"
        opacity="0.85"
      />
      <path
        d="M8 12h3M13 12h3M8 14.5h8"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.45"
      />
      <path d="M7 7l2-2M17 7l-2-2" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

const STYLES = [
  { id: "Cinematic", label: "Cinematic", icon: CinematicIcon },
  { id: "Sci-fi", label: "Sci-fi", icon: SciFiIcon },
  { id: "Neon", label: "Neon", icon: NeonIcon },
  { id: "Abstract", label: "Abstract", icon: AbstractIcon },
  { id: "Realistic", label: "Realistic", icon: RealisticIcon },
  { id: "Anime", label: "Anime", icon: AnimeIcon },
  { id: "Cyber punk", label: "Cyber punk", icon: CyberPunkIcon },
];

function PlayIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M8 5v14l11-7L8 5z" />
    </svg>
  );
}

function Spinner() {
  return (
    <svg
      className="animate-spin"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden
    >
      <circle
        className="opacity-25"
        cx="12"
        cy="12"
        r="10"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path
        className="opacity-90"
        fill="currentColor"
        d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
      />
    </svg>
  );
}

export function Sidebar({
  prompt,
  onPromptChange,
  styleId,
  onStyleChange,
  steps,
  onStepsChange,
  cfg,
  onCfgChange,
  resolution,
  onResolutionChange,
  generating,
  onGenerate,
  maxPromptLength = 2000,
}) {
  const taRef = useRef(null);

  useEffect(() => {
    const el = taRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [prompt]);

  return (
    <aside className="flex h-full min-h-0 w-[280px] shrink-0 flex-col gap-3.5 overflow-y-auto p-4">
      <div className="vg-panel p-4">
        <div className="mb-2 text-xs font-medium text-[rgba(255,255,255,0.88)]">
          Prompt
        </div>
        <div className="relative">
          <textarea
            ref={taRef}
            value={prompt}
            onChange={(e) => onPromptChange(e.target.value)}
            maxLength={maxPromptLength}
            rows={3}
            placeholder="Describe your scene, lighting, mood, and subject…"
            className="min-h-[88px] w-full resize-none rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.35)] px-3 py-2.5 text-sm text-[rgba(255,255,255,0.88)] outline-none ring-0 transition-[border-color] duration-200 ease-in-out placeholder:text-[rgba(255,255,255,0.28)] focus:border-[rgba(127,119,221,0.45)]"
          />
          <span className="pointer-events-none absolute bottom-2 right-2 text-[10px] text-[rgba(255,255,255,0.35)]">
            {prompt.length}/{maxPromptLength}
          </span>
        </div>
      </div>

      <div className="vg-panel p-4">
        <div className="mb-2 text-xs font-medium text-[rgba(255,255,255,0.88)]">Style</div>
        <div className="grid grid-cols-2 gap-2">
          {STYLES.map((s) => {
            const active = styleId === s.id;
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => onStyleChange(s.id)}
                className={`flex flex-col items-center gap-1.5 rounded-lg border px-2 py-2.5 text-xs font-medium transition-all duration-200 ease-in-out ${
                  active
                    ? "border-[rgba(127,119,221,0.55)] bg-[rgba(127,119,221,0.2)] text-[#cfc8ff]"
                    : "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] text-[rgba(255,255,255,0.55)] hover:border-[rgba(255,255,255,0.14)] hover:text-[rgba(255,255,255,0.78)]"
                } ${active ? "shadow-[0_0_0_1px_rgba(127,119,221,0.25)]" : ""}`}
              >
                <Icon />
                {s.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="vg-panel space-y-4 p-4">
        <div className="text-xs font-medium text-[rgba(255,255,255,0.88)]">Parameters</div>

        <label className="block text-[11px] text-[rgba(255,255,255,0.55)]">
          <span className="mb-1 flex items-center justify-between gap-2">
            <span>Steps</span>
            <span className="text-[rgba(255,255,255,0.88)]">{steps}</span>
          </span>
          <input
            type="range"
            min={10}
            max={80}
            value={steps}
            onChange={(e) => onStepsChange(Number(e.target.value))}
            className="vg-range"
          />
        </label>

        <label className="block text-[11px] text-[rgba(255,255,255,0.55)]">
          <span className="mb-1 flex items-center justify-between gap-2">
            <span>CFG scale</span>
            <span className="text-[rgba(255,255,255,0.88)]">{cfg.toFixed(1)}</span>
          </span>
          <input
            type="range"
            min={1}
            max={20}
            step={0.1}
            value={cfg}
            onChange={(e) => onCfgChange(Number(e.target.value))}
            className="vg-range"
          />
        </label>

        <label className="block text-[11px] text-[rgba(255,255,255,0.55)]">
          <span className="mb-1 flex items-center justify-between gap-2">
            <span>Resolution</span>
            <span className="text-[rgba(255,255,255,0.88)]">{resolution}px</span>
          </span>
          <input
            type="range"
            min={256}
            max={1024}
            step={64}
            value={resolution}
            onChange={(e) => onResolutionChange(Number(e.target.value))}
            className="vg-range"
          />
        </label>
      </div>

      <button
        type="button"
        disabled={generating || !prompt.trim()}
        onClick={onGenerate}
        className="mt-auto flex w-full items-center justify-center gap-2 rounded-xl border border-[rgba(127,119,221,0.45)] bg-[rgba(83,74,183,0.35)] px-3 py-3 text-sm font-semibold text-[rgba(255,255,255,0.92)] transition-all duration-200 ease-in-out hover:bg-[rgba(83,74,183,0.45)] disabled:cursor-not-allowed disabled:opacity-45"
      >
        {generating ? <Spinner /> : <PlayIcon />}
        {generating ? "Generating…" : "Generate"}
      </button>
    </aside>
  );
}
