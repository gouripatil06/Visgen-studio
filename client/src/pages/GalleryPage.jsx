import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { GalleryGrid } from "../components/GalleryGrid.jsx";
import { GlassVideoPlayer } from "../components/GlassVideoPlayer.jsx";
import { useGallery } from "../hooks/useGallery.js";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "images", label: "Images" },
  { id: "videos", label: "Videos" },
  { id: "cinematic", label: "Cinematic" },
  { id: "sci-fi", label: "Sci-fi" },
  { id: "neon", label: "Neon" },
  { id: "abstract", label: "Abstract" },
  { id: "realistic", label: "Realistic" },
  { id: "anime", label: "Anime" },
  { id: "cyber-punk", label: "Cyber punk" },
];

function SearchIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M11 18a7 7 0 100-14 7 7 0 000 14zM16 16l4 4"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function GalleryPage() {
  const { filtered, loading, filter, setFilter, search, setSearch, stats } = useGallery();
  const [previewItem, setPreviewItem] = useState(null);

  const pill = (id) =>
    `rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-200 ease-in-out ${
      filter === id
        ? "border-[rgba(127,119,221,0.4)] bg-[rgba(127,119,221,0.18)] text-[rgba(255,255,255,0.92)]"
        : "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] text-[rgba(255,255,255,0.45)] hover:border-[rgba(255,255,255,0.14)] hover:text-[rgba(255,255,255,0.78)]"
    }`;

  useEffect(() => {
    if (!previewItem) return;
    const onKey = (e) => {
      if (e.key === "Escape") setPreviewItem(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [previewItem]);

  return (
    <div className="flex h-[calc(100vh-72px)] min-h-0 flex-col overflow-hidden">
      <div className="flex flex-col gap-3 px-4 pb-2 pt-2 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" className={pill(f.id)} onClick={() => setFilter(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        <div className="relative w-full sm:w-[280px]">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[rgba(255,255,255,0.28)]">
            <SearchIcon />
          </span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search prompts…"
            className="w-full rounded-full border border-[rgba(255,255,255,0.09)] bg-[rgba(255,255,255,0.05)] py-2 pl-9 pr-3 text-sm text-[rgba(255,255,255,0.88)] outline-none transition-[border-color] duration-200 ease-in-out placeholder:text-[rgba(255,255,255,0.25)] focus:border-[rgba(127,119,221,0.35)]"
          />
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {loading ? (
          <div className="px-5 py-10 text-sm text-[rgba(255,255,255,0.35)]">Loading gallery…</div>
        ) : (
          <GalleryGrid items={filtered} onPreview={(item) => setPreviewItem(item)} />
        )}
      </div>

      <div className="vg-panel mx-4 mb-4 flex flex-col gap-3 px-4 py-3 sm:mx-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs text-[rgba(255,255,255,0.55)]">
          <span>
            <span className="text-[rgba(255,255,255,0.78)]">{stats.total}</span> total
          </span>
          <span className="h-3 w-px bg-[rgba(255,255,255,0.12)]" />
          <span>
            <span className="text-[rgba(255,255,255,0.78)]">{stats.images}</span> images
          </span>
          <span className="h-3 w-px bg-[rgba(255,255,255,0.12)]" />
          <span>
            <span className="text-[rgba(255,255,255,0.78)]">{stats.videos}</span> videos
          </span>
          <span className="h-3 w-px bg-[rgba(255,255,255,0.12)]" />
          <span>
            <span className="text-[rgba(255,255,255,0.78)]">{stats.storageLabel}</span> storage
          </span>
        </div>
        <Link
          to="/create"
          className="inline-flex items-center justify-center rounded-full border border-[rgba(127,119,221,0.35)] bg-[rgba(127,119,221,0.14)] px-4 py-2 text-xs font-semibold text-[rgba(255,255,255,0.92)] transition-all duration-200 ease-in-out hover:bg-[rgba(127,119,221,0.22)]"
        >
          New creation
        </Link>
      </div>

      {previewItem ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-[rgba(0,0,0,0.78)] p-4"
          onClick={() => setPreviewItem(null)}
        >
          <div
            className="relative flex max-h-[92vh] w-full max-w-5xl items-center justify-center overflow-hidden rounded-xl border border-[rgba(255,255,255,0.15)] bg-[rgba(8,8,16,0.96)]"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewItem(null)}
              className="absolute right-3 top-3 z-10 rounded-lg border border-[rgba(255,255,255,0.16)] bg-[rgba(0,0,0,0.55)] px-2.5 py-1.5 text-xs font-semibold text-[rgba(255,255,255,0.9)] transition-colors duration-200 hover:bg-[rgba(0,0,0,0.72)]"
            >
              Close
            </button>
            {previewItem.type === "video" ? (
              <div className="relative w-full">
                <GlassVideoPlayer
                  src={previewItem.url}
                  className="max-h-[92vh] min-h-[360px] w-full"
                  overlay={
                    previewItem.videoDescription ? (
                      <div className="pointer-events-none absolute bottom-[74px] left-3 right-3 rounded-lg border border-[rgba(127,119,221,0.24)] bg-[rgba(8,8,16,0.72)] p-3 text-xs leading-relaxed text-[rgba(255,255,255,0.82)] backdrop-blur-md">
                        {previewItem.videoDescription}
                      </div>
                    ) : null
                  }
                />
              </div>
            ) : (
              <img
                className="max-h-[92vh] w-full object-contain"
                src={previewItem.url || previewItem.thumbUrl}
                alt={previewItem.prompt || "Gallery preview"}
              />
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
