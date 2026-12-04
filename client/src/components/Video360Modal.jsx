import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

export function Video360Modal({ open, videoUrl, onClose }) {
  const wrapRef = useRef(null);
  const rendererRef = useRef(null);
  const rafRef = useRef(0);
  const controlsRef = useRef(null);
  const videoRef = useRef(null);
  const textureRef = useRef(null);
  const [autoRotate, setAutoRotate] = useState(true);
  const [quality, setQuality] = useState("balanced");
  const [fadeIn, setFadeIn] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [playBlocked, setPlayBlocked] = useState(false);
  const qualityCfg = useMemo(
    () =>
      quality === "ultra"
        ? { maxPixelRatio: 3, anisotropyCap: 16 }
        : { maxPixelRatio: 2, anisotropyCap: 8 },
    [quality],
  );

  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = autoRotate;
  }, [autoRotate]);

  useEffect(() => {
    if (!open) {
      setFadeIn(false);
      setVideoReady(false);
      setPlayBlocked(false);
      return;
    }
    const id = window.requestAnimationFrame(() => setFadeIn(true));
    return () => window.cancelAnimationFrame(id);
  }, [open]);

  useEffect(() => {
    if (!open || !videoUrl || !wrapRef.current) return undefined;

    setPlayBlocked(false);

    const container = wrapRef.current;
    const width = Math.max(960, container.clientWidth || 960);
    const height = Math.max(540, container.clientHeight || 540);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04040a);

    const camera = new THREE.PerspectiveCamera(50, width / height, 0.08, 120);
    camera.position.set(0, 0.15, 3.85);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qualityCfg.maxPixelRatio));
    renderer.setSize(width, height, false);
    if ("outputColorSpace" in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.02;
    if ("useLegacyLights" in renderer) renderer.useLegacyLights = false;
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.rotateSpeed = 0.7;
    controls.zoomSpeed = 0.95;
    controls.enablePan = false;
    controls.minDistance = 1.85;
    controls.maxDistance = 9;
    controls.autoRotate = autoRotate;
    controls.autoRotateSpeed = 0.42;
    controlsRef.current = controls;

    const video = document.createElement("video");
    video.src = videoUrl;
    video.crossOrigin = "anonymous";
    video.loop = true;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.setAttribute("webkit-playsinline", "");
    video.autoplay = true;
    video.preload = "auto";
    const onVideoReady = () => setVideoReady(true);
    video.addEventListener("loadeddata", onVideoReady);
    video.addEventListener("canplay", onVideoReady);
    videoRef.current = video;
    void video.play().catch(() => setPlayBlocked(true));

    const videoTexture = new THREE.VideoTexture(video);
    videoTexture.colorSpace = THREE.SRGBColorSpace;
    videoTexture.minFilter = THREE.LinearFilter;
    videoTexture.magFilter = THREE.LinearFilter;
    videoTexture.generateMipmaps = false;
    videoTexture.anisotropy = Math.min(
      qualityCfg.anisotropyCap,
      renderer.capabilities.getMaxAnisotropy() || 1,
    );
    textureRef.current = videoTexture;

    /** Flat video belongs on a plane — a full sphere is only valid for equirectangular 360° footage. */
    const planeHeight = 2.35;
    const defaultAspect = 16 / 9;
    const planeGeom = new THREE.PlaneGeometry(planeHeight * defaultAspect, planeHeight, 1, 1);
    const planeMat = new THREE.MeshBasicMaterial({
      map: videoTexture,
      side: THREE.DoubleSide,
    });
    const screen = new THREE.Mesh(planeGeom, planeMat);
    scene.add(screen);

    const resizePlaneToVideo = () => {
      const vw = video.videoWidth;
      const vh = video.videoHeight;
      if (!vw || !vh) return;
      const aspect = vw / vh;
      const w = planeHeight * aspect;
      screen.geometry.dispose();
      screen.geometry = new THREE.PlaneGeometry(w, planeHeight, 1, 1);
    };
    video.addEventListener("loadedmetadata", resizePlaneToVideo);
    if (video.readyState >= 1) resizePlaneToVideo();

    const resize = () => {
      if (!rendererRef.current || !wrapRef.current) return;
      const w = Math.max(480, wrapRef.current.clientWidth || 480);
      const h = Math.max(360, wrapRef.current.clientHeight || 360);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      rendererRef.current.setSize(w, h, false);
      rendererRef.current.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, qualityCfg.maxPixelRatio),
      );
    };
    window.addEventListener("resize", resize);

    const animate = () => {
      rafRef.current = window.requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      window.removeEventListener("resize", resize);
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;

      controls.dispose();
      controlsRef.current = null;

      video.removeEventListener("loadedmetadata", resizePlaneToVideo);
      screen.geometry.dispose();
      screen.material.dispose();
      textureRef.current?.dispose();
      textureRef.current = null;

      if (videoRef.current) {
        videoRef.current.removeEventListener("loadeddata", onVideoReady);
        videoRef.current.removeEventListener("canplay", onVideoReady);
        videoRef.current.pause();
        videoRef.current.removeAttribute("src");
        videoRef.current.load();
      }
      videoRef.current = null;

      renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      rendererRef.current = null;
    };
  }, [open, videoUrl, qualityCfg]);

  const resumePlayback = () => {
    const v = videoRef.current;
    if (!v) return;
    v.muted = true;
    void v
      .play()
      .then(() => setPlayBlocked(false))
      .catch(() => setPlayBlocked(true));
  };

  if (!open) return null;

  return (
    <div
      className={`fixed inset-0 z-[150] flex items-center justify-center bg-[rgba(0,0,0,0.82)] p-4 backdrop-blur-[2px] transition-opacity duration-300 ${fadeIn ? "opacity-100" : "opacity-0"}`}
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vg-3d-video-title"
        className="flex h-[86vh] w-full max-w-[1180px] flex-col gap-3 rounded-xl border border-[rgba(255,255,255,0.12)] bg-[rgba(12,12,22,0.98)] p-4 shadow-[0_24px_80px_rgba(0,0,0,0.55)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 id="vg-3d-video-title" className="text-base font-semibold text-[rgba(255,255,255,0.92)]">
              3D View
            </h2>
            <p className="mt-1 text-xs text-[rgba(255,255,255,0.48)]">
              Flat video is mapped to a 3D screen (not a 360° sphere). Drag to orbit, scroll to zoom. Toggle
              auto-rotate to circle the view.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] p-0.5">
              <button
                type="button"
                onClick={() => setQuality("balanced")}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all ${
                  quality === "balanced"
                    ? "border border-[rgba(127,119,221,0.45)] bg-[rgba(127,119,221,0.2)] text-[rgba(255,255,255,0.92)]"
                    : "border border-transparent text-[rgba(255,255,255,0.6)] hover:text-[rgba(255,255,255,0.86)]"
                }`}
              >
                Balanced
              </button>
              <button
                type="button"
                onClick={() => setQuality("ultra")}
                className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all ${
                  quality === "ultra"
                    ? "border border-[rgba(127,119,221,0.45)] bg-[rgba(127,119,221,0.2)] text-[rgba(255,255,255,0.92)]"
                    : "border border-transparent text-[rgba(255,255,255,0.6)] hover:text-[rgba(255,255,255,0.86)]"
                }`}
              >
                Ultra
              </button>
            </div>
            <button
              type="button"
              onClick={() => setAutoRotate((v) => !v)}
              className="rounded-lg border border-[rgba(127,119,221,0.45)] bg-[rgba(127,119,221,0.2)] px-3 py-1.5 text-xs font-semibold text-[rgba(255,255,255,0.92)] transition-colors hover:bg-[rgba(127,119,221,0.32)]"
            >
              {autoRotate ? "Auto-rotate: On" : "Auto-rotate: Off"}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-[rgba(255,255,255,0.14)] bg-[rgba(0,0,0,0.4)] px-3 py-1.5 text-xs font-semibold text-[rgba(255,255,255,0.88)] transition-colors hover:bg-[rgba(0,0,0,0.55)]"
            >
              Close
            </button>
          </div>
        </div>

        <div className="relative min-h-0 flex-1 overflow-hidden rounded-lg border border-[rgba(255,255,255,0.08)] bg-black">
          <div ref={wrapRef} className="h-full w-full [&_canvas]:h-full [&_canvas]:w-full" />
          {!videoReady ? (
            <div className="absolute inset-0 z-10 flex items-center justify-center bg-[rgba(0,0,0,0.42)] text-sm text-[rgba(255,255,255,0.58)]">
              Loading 3D preview…
            </div>
          ) : null}
          {playBlocked ? (
            <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-[rgba(0,0,0,0.55)] px-4 backdrop-blur-[1px]">
              <p className="max-w-sm text-center text-sm text-[rgba(255,255,255,0.72)]">
                Browsers often block autoplay until you interact. Tap below to start the muted preview.
              </p>
              <button
                type="button"
                onClick={resumePlayback}
                className="rounded-lg border border-[rgba(127,119,221,0.55)] bg-[rgba(127,119,221,0.28)] px-5 py-2.5 text-sm font-semibold text-[rgba(255,255,255,0.95)] shadow-[0_8px_24px_rgba(0,0,0,0.35)] transition-colors hover:bg-[rgba(127,119,221,0.4)]"
              >
                Tap to play preview
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
