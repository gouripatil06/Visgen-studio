import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Sidebar } from "../components/Sidebar.jsx";
import { Canvas } from "../components/Canvas.jsx";
import { SetupApiBanner } from "../components/SetupApiBanner.jsx";
import { useGenerate } from "../hooks/useGenerate.js";
import { useToast } from "../components/Toast.jsx";

function dataUrlToBase64(dataUrl) {
  const i = dataUrl.indexOf(",");
  return i >= 0 ? dataUrl.slice(i + 1) : dataUrl;
}

async function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      const s = String(r.result || "");
      resolve(dataUrlToBase64(s));
    };
    r.onerror = () => reject(new Error("Failed to read file"));
    r.readAsDataURL(file);
  });
}

/** Hugging Face when monthly Inference Providers credits are exhausted. */
function inferenceProvidersCreditsToast(detail) {
  const m = String(detail || "");
  if (!/Inference Providers/i.test(m)) return null;
  if (!/depleted|monthly included credits|Purchase pre-paid credits to continue/i.test(m)) return null;
  return {
    message: `${m} — Add credits or PRO at https://huggingface.co/settings/billing`,
    durationMs: 12_000,
  };
}

export function CreatePage() {
  const location = useLocation();
  const { pushToast } = useToast();

  const [prompt, setPrompt] = useState("");
  const [styleId, setStyleId] = useState("Cinematic");
  const [steps, setSteps] = useState(40);
  const [cfg, setCfg] = useState(7.5);
  const [resolution, setResolution] = useState(1024);
  const [outputMode, setOutputMode] = useState("image");

  const [uploadPreviewUrl, setUploadPreviewUrl] = useState(null);
  const [i2vBase64, setI2vBase64] = useState(null);
  const [motionPrompt, setMotionPrompt] = useState("");
  const [videoSourceMode, setVideoSourceMode] = useState("image");
  const [videoTextPrompt, setVideoTextPrompt] = useState("");
  const [durationSec, setDurationSec] = useState(4);
  const [videoSmoothness, setVideoSmoothness] = useState("smooth");
  const [videoHistoryId, setVideoHistoryId] = useState("");
  const [apiKeys, setApiKeys] = useState(null);
  const [dismissSetupBanner, setDismissSetupBanner] = useState(false);

  const abortRef = useRef(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/health");
        const data = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (data?.keys && typeof data.keys.huggingFace === "boolean") {
          setApiKeys({
            huggingFace: data.keys.huggingFace,
            pollinations: Boolean(data.keys.pollinations),
            generationBackend:
              data.generationBackend === "pollinations" ? "pollinations" : "hf",
          });
        } else {
          setApiKeys(null);
        }
      } catch {
        if (!cancelled) setApiKeys(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const st = location.state;
    if (!st) return;
    if (typeof st.prompt === "string" && st.prompt.trim()) setPrompt(st.prompt);
    if (typeof st.style === "string" && st.style.trim()) setStyleId(st.style);
  }, [location.state]);

  const {
    phase,
    imageUrl,
    videoUrl,
    videoDescription,
    videoDescriptionLoading,
    generateImage,
    generateVideo,
    describeVideo,
    setVideoUrl,
    setPhase,
    resetOutput,
  } = useGenerate();

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (uploadPreviewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(uploadPreviewUrl);
      }
    };
  }, [uploadPreviewUrl]);

  const generating = phase === "loading" && outputMode === "image";
  const animating = phase === "loading" && outputMode === "video";

  const onPickFile = useCallback(async (file) => {
    try {
      if (uploadPreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(uploadPreviewUrl);
      const url = URL.createObjectURL(file);
      setUploadPreviewUrl(url);
      const b64 = await fileToBase64(file);
      setI2vBase64(b64);
    } catch {
      pushToast({ type: "error", title: "Upload failed", message: "Could not read that image." });
    }
  }, [pushToast, uploadPreviewUrl]);

  const onUseGeneratedImage = useCallback(async () => {
    if (!imageUrl) return;
    try {
      if (imageUrl.startsWith("data:")) {
        if (uploadPreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(uploadPreviewUrl);
        setUploadPreviewUrl(imageUrl);
        setI2vBase64(dataUrlToBase64(imageUrl));
        pushToast({ type: "success", title: "Using generated image" });
        return;
      }
      const res = await fetch(imageUrl);
      const blob = await res.blob();
      if (uploadPreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(uploadPreviewUrl);
      const url = URL.createObjectURL(blob);
      setUploadPreviewUrl(url);
      const b64 = await fileToBase64(new File([blob], "gen.png", { type: blob.type || "image/png" }));
      setI2vBase64(b64);
      pushToast({ type: "success", title: "Using generated image" });
    } catch {
      pushToast({ type: "error", title: "Could not use image", message: "Try downloading and uploading." });
    }
  }, [imageUrl, pushToast, uploadPreviewUrl]);

  const onGenerate = useCallback(async () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setOutputMode("image");
    setVideoUrl(null);
    setVideoHistoryId("");
    try {
      const out = await generateImage(
        {
          prompt: prompt.trim(),
          style: styleId,
          steps,
          cfg,
          width: resolution,
          height: resolution,
        },
        { signal: ac.signal },
      );
      pushToast({
        type: "success",
        title: "Image ready",
        message: out?.usedFallback
          ? "Pollinations was busy — generated with Hugging Face instead. Saved to gallery."
          : "Saved to your gallery history.",
        ...(out?.usedFallback ? { durationMs: 9000 } : {}),
      });
    } catch (e) {
      if (e.name === "AbortError") return;
      const msg = e.message || "";
      const creditsToast = inferenceProvidersCreditsToast(msg);
      pushToast({
        type: "error",
        title: "Generation failed",
        message: msg.includes("HUGGINGFACE_API_KEY")
          ? "Add HUGGINGFACE_API_KEY to .env at the project root, then restart npm run dev."
          : (creditsToast?.message ?? msg) || "Check API keys on the server.",
        ...(creditsToast ? { durationMs: creditsToast.durationMs } : {}),
      });
    }
  }, [cfg, generateImage, prompt, pushToast, resolution, setVideoUrl, steps, styleId]);

  const onGenerateVideo = useCallback(async () => {
    if (videoSourceMode === "text") {
      if (!videoTextPrompt.trim()) {
        pushToast({
          type: "error",
          title: "Add a video prompt",
          message: "Describe the video you want in the “From text” field.",
        });
        return;
      }
    } else if (!i2vBase64) {
      pushToast({
        type: "error",
        title: "Add an image",
        message: "Upload an image or click “Use generated image”, then optionally fill the video prompt.",
      });
      return;
    }
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setOutputMode("video");
    setVideoHistoryId("");
    try {
      if (videoSourceMode === "text") {
        const out = await generateVideo(
          {
            mode: "text",
            textPrompt: videoTextPrompt.trim(),
            durationSec,
            smoothness: videoSmoothness,
          },
          { signal: ac.signal },
        );
        setVideoHistoryId(out.historyId || "");
      } else {
        const out = await generateVideo(
          {
            mode: "image",
            imageBase64: i2vBase64,
            motionPrompt: motionPrompt.trim(),
            durationSec,
            smoothness: videoSmoothness,
          },
          { signal: ac.signal },
        );
        setVideoHistoryId(out.historyId || "");
      }
      pushToast({ type: "success", title: "Video ready", message: "Saved to your gallery history." });
    } catch (e) {
      if (e.name === "AbortError") return;
      const msg = e.message || "";
      const creditsToast = inferenceProvidersCreditsToast(msg);
      pushToast({
        type: "error",
        title: "Video generation failed",
        message: msg.includes("HUGGINGFACE_API_KEY")
          ? "Add HUGGINGFACE_API_KEY to .env at the project root, then restart npm run dev."
          : (creditsToast?.message ?? msg) ||
            "Video uses Hugging Face Inference (same token as images). Check the server log for details.",
        ...(creditsToast ? { durationMs: creditsToast.durationMs } : {}),
      });
    }
  }, [
    durationSec,
    generateVideo,
    i2vBase64,
    pushToast,
    videoSmoothness,
    videoSourceMode,
    videoTextPrompt,
  ]);

  const onGenerateVideoDescription = useCallback(async () => {
    if (!videoHistoryId) {
      pushToast({
        type: "error",
        title: "Description unavailable",
        message: "Generate a video first, then try again.",
      });
      return;
    }
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    try {
      await describeVideo(
        {
          originalPrompt: prompt.trim(),
          motionPrompt: videoSourceMode === "image" ? motionPrompt.trim() : "",
          style: styleId,
          durationSec,
          mode: videoSourceMode,
          textPrompt: videoSourceMode === "text" ? videoTextPrompt.trim() : "",
          historyId: videoHistoryId,
        },
        { signal: ac.signal },
      );
      pushToast({ type: "success", title: "Description ready" });
    } catch (e) {
      if (e?.name === "AbortError") return;
      pushToast({
        type: "error",
        title: "AI description unavailable",
        message:
          e?.message ||
          "Video generated successfully, but description failed this time.",
        durationMs: 8000,
      });
    }
  }, [
    describeVideo,
    durationSec,
    motionPrompt,
    prompt,
    pushToast,
    styleId,
    videoHistoryId,
    videoSourceMode,
    videoTextPrompt,
  ]);

  const onResetCreate = useCallback(() => {
    abortRef.current?.abort();
    setPhase("idle");
    resetOutput();
    setPrompt("");
    setStyleId("Cinematic");
    setSteps(40);
    setCfg(7.5);
    setResolution(1024);
    setOutputMode("image");
    setVideoSourceMode("image");
    setVideoTextPrompt("");
    setMotionPrompt("");
    setDurationSec(4);
    setVideoSmoothness("smooth");
    setVideoHistoryId("");
    setI2vBase64(null);
    if (uploadPreviewUrl?.startsWith("blob:")) URL.revokeObjectURL(uploadPreviewUrl);
    setUploadPreviewUrl(null);
    pushToast({ type: "success", title: "Reset complete", message: "Create page is ready for a new generation." });
  }, [pushToast, resetOutput, setPhase, uploadPreviewUrl]);

  const hasGeneratedImage = Boolean(imageUrl);

  const showSetupBanner =
    apiKeys != null &&
    !dismissSetupBanner &&
    (apiKeys.generationBackend === "pollinations" ||
      (apiKeys.generationBackend === "hf" && !apiKeys.huggingFace));

  return (
    <div className="flex h-[calc(100vh-72px)] min-h-0 flex-col overflow-hidden">
      {showSetupBanner ? (
        <SetupApiBanner
          generationBackend={apiKeys.generationBackend}
          huggingFace={apiKeys.huggingFace}
          pollinations={apiKeys.pollinations}
          onDismiss={() => setDismissSetupBanner(true)}
        />
      ) : null}
      <div className="flex min-h-0 flex-1 overflow-hidden">
      <Sidebar
        prompt={prompt}
        onPromptChange={setPrompt}
        styleId={styleId}
        onStyleChange={setStyleId}
        steps={steps}
        onStepsChange={setSteps}
        cfg={cfg}
        onCfgChange={setCfg}
        resolution={resolution}
        onResolutionChange={setResolution}
        generating={generating}
        onGenerate={onGenerate}
      />
      <Canvas
        imageMaxPx={resolution}
        outputMode={outputMode}
        onOutputModeChange={setOutputMode}
        phase={phase}
        imageUrl={imageUrl}
        videoUrl={videoUrl}
        videoDescription={videoDescription}
        videoDescriptionLoading={videoDescriptionLoading}
        videoSourceMode={videoSourceMode}
        onVideoSourceModeChange={setVideoSourceMode}
        videoTextPrompt={videoTextPrompt}
        onVideoTextPromptChange={setVideoTextPrompt}
        uploadPreviewUrl={uploadPreviewUrl}
        motionPrompt={motionPrompt}
        onMotionPromptChange={setMotionPrompt}
        durationSec={durationSec}
        onDurationChange={setDurationSec}
        videoSmoothness={videoSmoothness}
        onVideoSmoothnessChange={setVideoSmoothness}
        onGenerateVideoDescription={onGenerateVideoDescription}
        canGenerateVideoDescription={Boolean(videoUrl && videoHistoryId)}
        onResetAll={onResetCreate}
        onPickFile={onPickFile}
        onUseGeneratedImage={onUseGeneratedImage}
        onGenerateVideo={onGenerateVideo}
        animating={animating}
        hasGeneratedImage={hasGeneratedImage}
      />
      </div>
    </div>
  );
}
