import express from "express";
import { readHistory, writeHistory } from "../lib/historyStore.js";

export const historyRouter = express.Router();

function isDeleted(x) {
  return Boolean(x?.deletedAt);
}

historyRouter.get("/", async (req, res) => {
  try {
    const trash = req.query.trash === "1" || req.query.trash === "true";
    const items = await readHistory();
    const filtered = items.filter((x) => (trash ? isDeleted(x) : !isDeleted(x)));
    filtered.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    res.json({ items: filtered });
  } catch (e) {
    res.status(500).json({ error: e.message || "Failed to read history" });
  }
});

historyRouter.post("/:id/restore", async (req, res) => {
  try {
    const id = req.params.id;
    const items = await readHistory();
    const idx = items.findIndex((x) => x.id === id);
    if (idx === -1) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    const cur = items[idx];
    if (!isDeleted(cur)) {
      res.status(400).json({ error: "Item is not in trash" });
      return;
    }
    const next = { ...cur };
    delete next.deletedAt;
    items[idx] = next;
    await writeHistory(items);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message || "Failed to restore" });
  }
});

historyRouter.delete("/:id", async (req, res) => {
  try {
    const id = req.params.id;
    const permanent =
      req.query.permanent === "1" || req.query.permanent === "true";
    const items = await readHistory();
    const idx = items.findIndex((x) => x.id === id);
    if (idx === -1) {
      res.status(404).json({ error: "Not found" });
      return;
    }
    if (permanent) {
      if (!isDeleted(items[idx])) {
        res.status(400).json({ error: "Only trashed items can be permanently deleted" });
        return;
      }
      items.splice(idx, 1);
    } else {
      items[idx] = { ...items[idx], deletedAt: Date.now() };
    }
    await writeHistory(items);
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ error: e.message || "Failed to delete" });
  }
});
