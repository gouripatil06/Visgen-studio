# VisGen Studio
![Screenshot 1](Screenshot%202026-06-13%20210154.png)
![Screenshot 2](Screenshot%202026-06-13%20212407.png)
![Screenshot 3](Screenshot%202026-06-13%20221009.png)

Full-stack multimodal GenAI web app: **text → image** and **image → video** with a glassmorphism UI and local history on the server.

- **Default (`GENERATION_BACKEND=hf` or unset):** [Hugging Face Inference Providers](https://huggingface.co/docs/inference-providers/index) — FLUX-class images and Wan-style video, using `HUGGINGFACE_API_KEY` (subject to HF credits).
- **Free tier (`GENERATION_BACKEND=pollinations`):** images via [Pollinations](https://pollinations.ai/) (no HF token required); videos as short **Ken Burns** MP4s encoded **on your machine** with bundled ffmpeg (no cloud video charges). Optional `POLLINATIONS_API_KEY` (free signup at [enter.pollinations.ai](https://enter.pollinations.ai/)) enables full **cloud AI text-to-video** on that backend.

## Structure

- `client/` — React + Vite + Tailwind v4 (`/create`, `/gallery`, `/history`)
- `server/` — Express API proxy (keys never sent to the browser)
- `.env` — API keys (copy from `.env.example`)

## Setup

1. Install dependencies:

```bash
npm install
npm install --prefix client
npm install --prefix server
```

2. Create `.env` in the repo root:

```env
HUGGINGFACE_API_KEY=your_hf_token
PORT=8787

# Optional — no Hugging Face credits for images; local motion clips for video:
# GENERATION_BACKEND=pollinations
# POLLINATIONS_API_KEY=   # optional; free key for cloud text-to-video on pollinations backend
```

3. Run client + server together:

```bash
npm run dev
```

- UI: `http://localhost:5173` (proxies `/api` → `http://localhost:8787`)
- API: `http://localhost:8787`

Video and image generation use **Hugging Face Inference Providers** on your HF account. Free accounts get a **small monthly included allowance** (it resets each billing cycle); when that is used up, HF will block further cloud calls until it resets or you add credits/PRO. This app does **not** use Replicate for video.

### If you do not want to pay for inference

- **Stay within the free allowance**: use image/video sparingly so the monthly pool lasts; after a reset, generation works again without buying anything.
- **No purchase, no cloud quota**: there is no unlimited free API for heavy FLUX/Wan-style generation in this repo. The alternatives are **self-hosting** models on your own machine (GPU + electricity, not a storefront) or other tools you already have; integrating a local engine here would be a separate, larger change.

### Note (Windows + `&` in folder paths)

If your project path contains `&` (for example `...\Text-img&Img-Video\...`), npm’s `.bin` stubs can break (cmd treats `&` as a command separator). This repo avoids that by:

- **Root `npm run dev`**: runs `concurrently` via `node ./node_modules/concurrently/dist/bin/concurrently.js`
- **Client dev/build**: runs Vite via `node ./node_modules/vite/bin/vite.js`

If anything still mis-resolves, move the repo to a path without `&`.

## API routes

Set **`GENERATION_BACKEND`** in `.env` to `hf` (default) or `pollinations` (see Setup).

- `POST /api/generate-image` — **hf:** Hugging Face (`HF_TEXT_TO_IMAGE_MODEL`, `HF_INFERENCE_PROVIDER`). **pollinations:** Pollinations legacy image API (style appended to prompt; steps/CFG ignored).
- `POST /api/generate-video` — body `{ "mode": "image", "imageBase64", "motionPrompt", "durationSec" }` or `{ "mode": "text", "textPrompt", "durationSec" }`. **hf:** Wan models via `HF_*` env vars and `HF_VIDEO_INFERENCE_PROVIDER` (default `wavespeed`). **pollinations:** image mode = local Ken Burns from the frame; text mode = Pollinations still + Ken Burns, or cloud video if `POLLINATIONS_API_KEY` is set.
- `GET /api/history` — saved generations (`server/data/history.json`)
- `DELETE /api/history/:id` — remove an item

## Build

```bash
npm run build
```

Serves the production UI from `client/dist` (configure static hosting separately, or add static middleware to Express if you want a single origin).
