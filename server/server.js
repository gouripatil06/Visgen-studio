import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import cors from "cors";
import dotenv from "dotenv";
import express from "express";
import { generateRouter } from "./routes/generate.js";
import { historyRouter } from "./routes/history.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, "..", ".env") });

const app = express();
app.use(cors());
app.use(express.json({ limit: "50mb" }));

app.get("/api/health", (_req, res) => {
  const huggingFace = Boolean(process.env.HUGGINGFACE_API_KEY?.trim());
  const pollinations = Boolean(process.env.POLLINATIONS_API_KEY?.trim());
  const generationBackend =
    process.env.GENERATION_BACKEND?.trim().toLowerCase() === "pollinations"
      ? "pollinations"
      : "hf";
  res.json({
    ok: true,
    generationBackend,
    keys: { huggingFace, pollinations },
  });
});

app.use("/api", generateRouter);
app.use("/api/history", historyRouter);

const clientDist = path.join(__dirname, "..", "client", "dist");
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api")) {
      next();
      return;
    }
    res.sendFile(path.join(clientDist, "index.html"), (err) => next(err));
  });
}

app.use((req, res) => {
  if (req.path.startsWith("/api")) {
    res.status(404).json({ error: "Not found" });
    return;
  }
  res.status(404).type("text").send("Not found");
});

const port = Number(process.env.PORT || 8787);
app.listen(port, () => {
  console.log(`VisGen Studio server listening on http://localhost:${port}`);
  const backend =
    process.env.GENERATION_BACKEND?.trim().toLowerCase() === "pollinations"
      ? "pollinations"
      : "hf";
  if (backend === "hf" && !process.env.HUGGINGFACE_API_KEY?.trim()) {
    console.warn(
      "[visgen] HUGGINGFACE_API_KEY is not set — HF image/video will fail until it is added to .env (or set GENERATION_BACKEND=pollinations for a no-HF-credits path)",
    );
  } else if (backend === "pollinations") {
    console.log(
      "[visgen] GENERATION_BACKEND=pollinations — Pollinations images + local Ken Burns video (optional POLLINATIONS_API_KEY for cloud text-to-video)",
    );
  }
});
