import { useCallback, useEffect, useMemo, useState } from "react";

function normItem(x) {
  return {
    id: x.id,
    type: x.type === "video" ? "video" : "image",
    prompt: x.prompt || "",
    style: x.style || "—",
    createdAt: x.createdAt || Date.now(),
    url: x.url || x.imageDataUrl || x.videoUrl || "",
    thumbUrl: x.thumbUrl || x.url || x.imageDataUrl || "",
    videoDescription: x.videoDescription || "",
    deletedAt: x.deletedAt ?? null,
    sizeBytes: typeof x.sizeBytes === "number" ? x.sizeBytes : 0,
  };
}

export function useGallery() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  useEffect(() => {
    const id = window.setTimeout(() => setDebouncedSearch(search), 300);
    return () => window.clearTimeout(id);
  }, [search]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const url =
        filter === "trash" ? "/api/history?trash=1" : "/api/history";
      const res = await fetch(url);
      const data = await res.json();
      const list = Array.isArray(data.items) ? data.items.map(normItem) : [];
      list.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setItems(list);
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const filtered = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    return items.filter((it) => {
      if (q && !it.prompt.toLowerCase().includes(q)) return false;
      switch (filter) {
        case "trash":
          return true;
        case "images":
          return it.type === "image";
        case "videos":
          return it.type === "video";
        case "cinematic":
          return it.style?.toLowerCase() === "cinematic";
        case "sci-fi":
          return it.style?.toLowerCase() === "sci-fi";
        case "neon":
          return it.style?.toLowerCase() === "neon";
        case "abstract":
          return it.style?.toLowerCase() === "abstract";
        case "realistic":
          return it.style?.toLowerCase() === "realistic";
        case "anime":
          return it.style?.toLowerCase() === "anime";
        case "cyber-punk":
          return it.style?.toLowerCase() === "cyber punk";
        default:
          return true;
      }
    });
  }, [items, filter, debouncedSearch]);

  const stats = useMemo(() => {
    const images = items.filter((i) => i.type === "image").length;
    const videos = items.filter((i) => i.type === "video").length;
    const bytes = items.reduce((acc, i) => acc + (i.sizeBytes || 0), 0);
    const storageLabel =
      bytes <= 0
        ? "0 MB"
        : bytes > 1_000_000_000
          ? `${(bytes / 1_000_000_000).toFixed(2)} GB`
          : `${Math.max(1, Math.round(bytes / 1024))} MB`;
    return {
      total: items.length,
      images,
      videos,
      storageLabel,
    };
  }, [items]);

  return {
    items,
    filtered,
    loading,
    filter,
    setFilter,
    search,
    setSearch,
    stats,
    refresh,
  };
}
