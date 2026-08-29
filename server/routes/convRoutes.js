import express from "express";
import { readAll, getById, remove } from "../stores/conversations.js";

const router = express.Router();

router.get("/conversations", async (req, res) => {
  try {
    const conversations = await readAll();
    const summaries = conversations.map((conv) => {
      const title = conv.exchanges?.[0]?.user?.slice(0, 50) || "Untitled";
      const start = new Date(conv.startedAt);
      const end = conv.endedAt ? new Date(conv.endedAt) : new Date();
      const sM = start.toLocaleDateString("en-US", { month: "short" });
      const eM = end.toLocaleDateString("en-US", { month: "short" });
      const sD = start.getDate(),
        eD = end.getDate();
      let date;
      if (start.toDateString() === end.toDateString()) date = `${sM} ${sD}`;
      else if (sM === eM) date = `${sM} ${sD}-${eD}`;
      else date = `${sM} ${sD} - ${eM}  ${eD}`;
      return {
        id: conv.id,
        title: title.replace(/^["']|["']$/g, "").trim(),
        date,
        messageCount: conv.messageCount || conv.exchanges?.length || 0,
      };
    });
    res.json({ conversations: summaries });
  } catch (e) {
    console.error("[Conversations] Error:", e.message);
    res.json({ conversations: [] });
  }
});

router.get("/conversations/:id", async (req, res) => {
  try {
    const conv = await getById(req.params.id);
    if (!conv) return res.status(404).json({ error: "Conversation not found" });
    const messages = conv.exchanges.flatMap((ex) => [
      {
        sender: "user",
        text: ex.user.replace(/^"|"$/g, ""),
        timestamp: ex.timestamp,
      },
      { sender: "ai", text: ex.pneuma || ex.orpheus, timestamp: ex.timestamp },
    ]);
    res.json({ messages, id: conv.id });
  } catch (e) {
    console.error("[Conversation] Error:", e.message);
    res.status(500).json({ error: "Failed to load conversation" });
  }
});
router.delete("/conversations/:id", async (req, res) => {
  try {
    const ok = await remove(req.params.id);
    if (!ok) return res.status(404).json({ error: "Conversation not found" });
    res.json({ success: true, deleted: req.params.id });
  } catch (e) {
    console.error("[Conversations] Delete error:", e.message);
    res.status(500).json({ error: "Failed to delete conversation" });
  }
});

export default router;
