import { useMemo } from "react";
import { useNavigate } from "react-router-dom";

const GRADIENTS = [
  "from-[rgba(83,74,183,0.55)] via-[rgba(10,10,20,0.35)] to-[rgba(10,10,20,0.85)]",
  "from-[rgba(13,110,86,0.55)] via-[rgba(10,10,20,0.35)] to-[rgba(10,10,20,0.85)]",
  "from-[rgba(212,83,126,0.35)] via-[rgba(10,10,20,0.35)] to-[rgba(10,10,20,0.85)]",
  "from-[rgba(70,120,220,0.45)] via-[rgba(10,10,20,0.35)] to-[rgba(10,10,20,0.85)]",
];

function DownloadIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M12 4v11M8 12l4 4 4-4M5 19h14"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function RegenIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M5 12a7 7 0 0112.6-3M19 12a7 7 0 01-12.6 3"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
      />
      <path d="M5 8V5h3M19 16v3h-3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}

function IconBtn({ title, onClick, children }) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-md border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.78)] transition-all duration-200 ease-in-out hover:border-[rgba(255,255,255,0.18)] hover:bg-[rgba(255,255,255,0.1)]"
    >
      {children}
    </button>
  );
}

export function GalleryGrid({
  items,
  emptyLabel = "No creations match your filters.",
  onPreview,
}) {
  const navigate = useNavigate();

  const ordered = useMemo(() => {
    if (!items.length) return [];
    const [first, ...rest] = items;
    return [first, ...rest];
  }, [items]);

  if (!ordered.length) {
    return (
      <div className="px-5 py-10 text-center text-sm text-[rgba(255,255,255,0.35)]">
        {emptyLabel}
      </div>
    );
  }

  return (
    <div className="grid auto-rows-[150px] grid-cols-2 gap-[10px] px-4 py-4 sm:grid-cols-3 lg:grid-cols-4 lg:px-5">
      {ordered.map((it, idx) => {
        const g = GRADIENTS[idx % GRADIENTS.length];
        const featured = idx === 0;
        return (
          <div
            key={it.id}
            onClick={() => onPreview?.(it)}
            className={`group relative cursor-pointer overflow-hidden rounded-[10px] border border-[rgba(255,255,255,0.08)] bg-gradient-to-br ${g} ${
              featured ? "row-span-2 min-h-[320px] sm:min-h-[360px]" : "min-h-[150px]"
            }`}
          >
            <div className="absolute inset-0">
              {it.type === "video" ? (
                <video
                  className="h-full w-full object-cover opacity-55 [transform:translateZ(0)] [will-change:transform]"
                  src={it.url}
                  autoPlay
                  muted
                  playsInline
                  loop
                  preload="auto"
                />
              ) : it.thumbUrl || it.url ? (
                <img
                  alt=""
                  className="h-full w-full object-cover opacity-55"
                  src={it.thumbUrl || it.url}
                  loading="lazy"
                />
              ) : null}
            </div>

            <div
              className={`absolute left-2 top-2 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                it.type === "video"
                  ? "border-[rgba(93,202,165,0.35)] bg-[rgba(13,110,86,0.35)] text-[rgba(255,255,255,0.92)]"
                  : "border-[rgba(127,119,221,0.35)] bg-[rgba(83,74,183,0.35)] text-[rgba(255,255,255,0.92)]"
              }`}
            >
              {it.type === "video" ? "VID" : "IMG"}
            </div>

            <div className="absolute inset-0 opacity-0 transition-opacity duration-200 ease-in-out group-hover:opacity-100">
              <div className="absolute inset-0 bg-[rgba(10,10,20,0.75)]" />
              <div className="relative flex h-full flex-col p-3">
                <p className="line-clamp-3 text-xs leading-snug text-[rgba(255,255,255,0.86)]">
                  {it.prompt || "—"}
                </p>
                {it.type === "video" && it.videoDescription ? (
                  <p className="mt-1 line-clamp-4 text-[11px] leading-relaxed text-[rgba(255,255,255,0.6)]">
                    {it.videoDescription}
                  </p>
                ) : null}
                <div className="mt-auto flex justify-end gap-1.5">
                  <a
                    href={it.url}
                    download={it.type === "video" ? "visgen-video.mp4" : "visgen-image.png"}
                    title="Download"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex h-[26px] w-[26px] items-center justify-center rounded-md border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.78)] transition-all duration-200 ease-in-out hover:border-[rgba(255,255,255,0.18)] hover:bg-[rgba(255,255,255,0.1)]"
                  >
                    <DownloadIcon />
                  </a>
                  <IconBtn
                    title="Regenerate"
                    onClick={(e) => {
                      e.preventDefault();
                      navigate("/create", { state: { prompt: it.prompt, style: it.style } });
                    }}
                  >
                    <RegenIcon />
                  </IconBtn>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
