import express from "express";
import { readAll, getById, remove } from "../stores/conversations.js";
import { evictSession } from "../pneuma/memory/conversationHistory.js";

const router = express.Router();

router.get("/conversations", async (req, res) => {
  try {
    const conversations = await readAll();
    const summaries = conversations.map((conv) => {
      const title = conv.exchanges?.[0]?.user?.slice(0, 50) || "Untitled";
      // Date span = the REAL first and last message timestamps. startedAt/endedAt
      // drift (endedAt gets bumped with no new message), so we use the exchanges
      // themselves — the true "started → ended" span, always accurate.
      const exs = conv.exchanges || [];
      const start = new Date(exs[0]?.timestamp || conv.startedAt);
      const end = new Date(
        exs[exs.length - 1]?.timestamp || conv.endedAt || conv.startedAt,
      );
      const sM = start.toLocaleDateString("en-US", { month: "short" });
      const eM = end.toLocaleDateString("en-US", { month: "short" });
      const sD = start.getDate(),
        eD = end.getDate();
      const sY = start.getFullYear(),
        eY = end.getFullYear();
      // Always include the year. Two-digit ('25) to stay compact in the sidebar.
      const yy = (y) => `'${String(y).slice(-2)}`;
      let date;
      if (start.toDateString() === end.toDateString()) {
        date = `${sM} ${sD} ${yy(sY)}`; // truly one day
      } else if (sY !== eY) {
        date = `${sM} ${sD} ${yy(sY)} - ${eM} ${eD} ${yy(eY)}`; // spans years
      } else {
        // any multi-day span within the same year: month on BOTH ends
        date = `${sM} ${sD} - ${eM} ${eD} ${yy(sY)}`;
      }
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
    // Also drop the live in-memory copy, or the next save re-writes the deleted
    // conversation back to disk (it "comes back on restart"). id === sessionId.
    evictSession(req.params.id);
    res.json({ success: true, deleted: req.params.id });
  } catch (e) {
    console.error("[Conversations] Delete error:", e.message);
    res.status(500).json({ error: "Failed to delete conversation" });
  }
});

export default router;
