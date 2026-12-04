import { useState } from "react";
import { Link } from "react-router-dom";
import { useConfirm } from "../components/ConfirmDialog.jsx";
import { useGallery } from "../hooks/useGallery.js";

export function HistoryPage() {
  const { confirm } = useConfirm();
  const { items, loading, refresh, filter, setFilter } = useGallery();
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const isTrash = filter === "trash";

  const onMoveToTrash = async (item) => {
    const kind = item.type === "video" ? "video" : "image";
    const ok = await confirm({
      title: "Move to trash?",
      message: `This ${kind} will be hidden from your gallery until you restore it from Trash.`,
      confirmLabel: "Move to trash",
      cancelLabel: "Cancel",
      variant: "default",
    });
    if (!ok) return;
    setError("");
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/history/${item.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Delete failed");
      }
      await refresh();
    } catch (e) {
      setError(e.message || "Could not delete item");
    } finally {
      setBusyId("");
    }
  };

  const onRestore = async (item) => {
    setError("");
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/history/${item.id}/restore`, { method: "POST" });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Restore failed");
      }
      await refresh();
    } catch (e) {
      setError(e.message || "Could not restore item");
    } finally {
      setBusyId("");
    }
  };

  const onPermanentDelete = async (item) => {
    const ok = await confirm({
      title: "Delete forever?",
      message: "This permanently removes the item from your history. This cannot be undone.",
      confirmLabel: "Delete forever",
      cancelLabel: "Cancel",
      variant: "danger",
    });
    if (!ok) return;
    setError("");
    setBusyId(item.id);
    try {
      const res = await fetch(`/api/history/${item.id}?permanent=1`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Delete failed");
      }
      await refresh();
    } catch (e) {
      setError(e.message || "Could not delete item");
    } finally {
      setBusyId("");
    }
  };

  const tabClass = (active) =>
    `rounded-full border px-3 py-1.5 text-xs font-semibold transition-all duration-200 ease-in-out ${
      active
        ? "border-[rgba(127,119,221,0.4)] bg-[rgba(127,119,221,0.18)] text-[rgba(255,255,255,0.92)]"
        : "border-[rgba(255,255,255,0.08)] bg-[rgba(255,255,255,0.02)] text-[rgba(255,255,255,0.45)] hover:border-[rgba(255,255,255,0.14)] hover:text-[rgba(255,255,255,0.78)]"
    }`;

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-lg font-semibold text-[rgba(255,255,255,0.88)]">History</h1>
          <p className="mt-1 text-sm text-[rgba(255,255,255,0.35)]">
            Recent generations saved by the server (newest first). Deleted items stay in trash until
            you erase them.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={tabClass(!isTrash)} onClick={() => setFilter("all")}>
            Active
          </button>
          <button type="button" className={tabClass(isTrash)} onClick={() => setFilter("trash")}>
            Trash
          </button>
          <button
            type="button"
            onClick={() => refresh()}
            className="rounded-full border border-[rgba(255,255,255,0.1)] bg-[rgba(255,255,255,0.04)] px-3 py-1.5 text-xs font-semibold text-[rgba(255,255,255,0.78)] transition-colors duration-200 ease-in-out hover:border-[rgba(127,119,221,0.35)]"
          >
            Refresh
          </button>
        </div>
      </div>
      {error ? (
        <div className="mb-3 rounded-lg border border-red-500/35 bg-red-500/10 px-3 py-2 text-xs text-red-100">
          {error}
        </div>
      ) : null}

      <div className="vg-panel overflow-hidden">
        {loading ? (
          <div className="p-6 text-sm text-[rgba(255,255,255,0.35)]">Loading…</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-[rgba(255,255,255,0.35)]">
            {isTrash ? (
              "Trash is empty."
            ) : (
              <>
                No history yet.{" "}
                <Link className="text-[#7F77DD] hover:underline" to="/create">
                  Create something
                </Link>
                .
              </>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[rgba(255,255,255,0.06)]">
            {items.map((it) => (
              <li key={it.id} className="flex gap-3 p-4">
                <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-[rgba(255,255,255,0.08)] bg-[rgba(0,0,0,0.35)]">
                  {it.type === "video" ? (
                    <video
                      className="h-full w-full object-cover [transform:translateZ(0)] [will-change:transform]"
                      src={it.url}
                      autoPlay
                      muted
                      playsInline
                      preload="auto"
                      loop
                    />
                  ) : (
                    <img alt="" className="h-full w-full object-cover" src={it.thumbUrl || it.url} />
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                        it.type === "video"
                          ? "border-[rgba(93,202,165,0.35)] bg-[rgba(13,110,86,0.22)]"
                          : "border-[rgba(127,119,221,0.35)] bg-[rgba(83,74,183,0.22)]"
                      }`}
                    >
                      {it.type === "video" ? "VIDEO" : "IMAGE"}
                    </span>
                    <span className="text-[10px] text-[rgba(255,255,255,0.35)]">
                      {new Date(it.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm text-[rgba(255,255,255,0.78)]">
                    {it.prompt || "—"}
                  </p>
                  <p className="mt-1 text-xs text-[rgba(255,255,255,0.35)]">Style: {it.style}</p>
                  {it.type === "video" && it.videoDescription ? (
                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-[rgba(255,255,255,0.52)]">
                      {it.videoDescription}
                    </p>
                  ) : null}
                </div>
                <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row sm:items-center">
                  {isTrash ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onRestore(it)}
                        disabled={busyId === it.id}
                        className="rounded-lg border border-[rgba(127,119,221,0.35)] bg-[rgba(127,119,221,0.14)] px-2.5 py-1 text-[11px] font-semibold text-[rgba(255,255,255,0.9)] transition-colors duration-200 ease-in-out hover:bg-[rgba(127,119,221,0.24)] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busyId === it.id ? "…" : "Restore"}
                      </button>
                      <button
                        type="button"
                        onClick={() => onPermanentDelete(it)}
                        disabled={busyId === it.id}
                        className="rounded-lg border border-[rgba(255,90,90,0.35)] bg-[rgba(255,90,90,0.14)] px-2.5 py-1 text-[11px] font-semibold text-[rgba(255,215,215,0.95)] transition-colors duration-200 ease-in-out hover:bg-[rgba(255,90,90,0.24)] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Erase
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onMoveToTrash(it)}
                      disabled={busyId === it.id}
                      className="rounded-lg border border-[rgba(255,90,90,0.35)] bg-[rgba(255,90,90,0.14)] px-2.5 py-1 text-[11px] font-semibold text-[rgba(255,215,215,0.95)] transition-colors duration-200 ease-in-out hover:bg-[rgba(255,90,90,0.24)] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {busyId === it.id ? "…" : "Delete"}
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
