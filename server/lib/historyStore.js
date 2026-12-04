import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_PATH = path.join(__dirname, "..", "data", "history.json");

async function ensureFile() {
  await fs.mkdir(path.dirname(DATA_PATH), { recursive: true });
  try {
    await fs.access(DATA_PATH);
  } catch {
    await fs.writeFile(DATA_PATH, "[]", "utf8");
  }
}

export async function readHistory() {
  await ensureFile();
  const raw = await fs.readFile(DATA_PATH, "utf8");
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function writeHistory(items) {
  await ensureFile();
  await fs.writeFile(DATA_PATH, JSON.stringify(items, null, 2), "utf8");
}

export function approxBytesFromBase64(b64) {
  if (!b64) return 0;
  const len = b64.length * 0.75;
  return Math.max(0, Math.round(len));
}
