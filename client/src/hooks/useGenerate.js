import { useCallback, useState } from "react";

export function useGenerate() {
  const [phase, setPhase] = useState("idle");
  const [imageUrl, setImageUrl] = useState(null);
  const [videoUrl, setVideoUrl] = useState(null);
  const [videoDescription, setVideoDescription] = useState("");
  const [videoDescriptionLoading, setVideoDescriptionLoading] = useState(false);
  const [error, setError] = useState(null);

  const resetOutput = useCallback(() => {
    setImageUrl(null);
    setVideoUrl(null);
    setVideoDescription("");
    setVideoDescriptionLoading(false);
    setError(null);
  }, []);

  const generateImage = useCallback(
    async (
      {
        prompt,
        style,
        steps,
        cfg,
        width,
        height,
      },
      { signal } = {},
    ) => {
      setError(null);
      setPhase("loading");
      setVideoUrl(null);
      setVideoDescription("");
      setVideoDescriptionLoading(false);
      const t0 = performance.now();
      try {
        const res = await fetch("/api/generate-image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            prompt,
            style,
            steps,
            cfg,
            width,
            height,
          }),
          signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || res.statusText || "Image generation failed");
        }
        const url = data.imageDataUrl || data.imageUrl;
        if (!url) throw new Error("No image returned");
        setImageUrl(url);
        setPhase("success");
        return {
          imageDataUrl: data.imageDataUrl || url,
          inferenceMs: data.inferenceMs ?? Math.round(performance.now() - t0),
          usedFallback: Boolean(data.usedFallback),
        };
      } catch (e) {
        if (e.name === "AbortError") {
          setPhase("idle");
          throw e;
        }
        setPhase("error");
        setError(e.message || "Unknown error");
        throw e;
      }
    },
    [],
  );

  const generateVideo = useCallback(
    async (
      {
        mode = "image",
        imageBase64,
        motionPrompt,
        textPrompt,
        durationSec,
        smoothness = "smooth",
      },
      { signal } = {},
    ) => {
      setError(null);
      setPhase("loading");
      setVideoUrl(null);
      setVideoDescription("");
      setVideoDescriptionLoading(false);
      try {
        const body =
          mode === "text"
            ? { mode: "text", textPrompt, durationSec, smoothness }
            : { mode: "image", imageBase64, motionPrompt, durationSec, smoothness };
        const res = await fetch("/api/generate-video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.error || res.statusText || "Video generation failed");
        }
        const url = data.videoUrl;
        if (!url) throw new Error("No video returned");
        setVideoUrl(url);
        setPhase("success");
        return { videoUrl: url, historyId: data.historyId || "" };
      } catch (e) {
        if (e.name === "AbortError") {
          setPhase("idle");
          throw e;
        }
        setPhase("error");
        setError(e.message || "Unknown error");
        throw e;
      }
    },
    [],
  );

  const describeVideo = useCallback(
    async (
      { originalPrompt, motionPrompt, style, durationSec, mode = "image", textPrompt, historyId },
      { signal } = {},
    ) => {
      setVideoDescriptionLoading(true);
      try {
        const res = await fetch("/api/describe-video", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            originalPrompt,
            motionPrompt,
            style,
            durationSec,
            mode,
            textPrompt,
            historyId,
          }),
          signal,
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || res.statusText || "Video description failed");
        const description = String(data.description || "").trim();
        setVideoDescription(description);
        return { description };
      } finally {
        setVideoDescriptionLoading(false);
      }
    },
    [],
  );

  return {
    phase,
    imageUrl,
    videoUrl,
    videoDescription,
    videoDescriptionLoading,
    error,
    setPhase,
    setImageUrl,
    setVideoUrl,
    setVideoDescription,
    resetOutput,
    generateImage,
    generateVideo,
    describeVideo,
  };
}
