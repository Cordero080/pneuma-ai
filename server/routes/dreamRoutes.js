// dreamRoutes.js — dream delivery/trigger + momentum inspection endpoints.
import express from "express";
import {
  getUndeliveredDreams,
  markDreamDelivered,
  formatDreamForDelivery,
  triggerDreaming,
} from "../pneuma/behavior/dreamMode.js";
import { getMomentumStats } from "../pneuma/archetypes/archetypeMomentum.js";

const router = express.Router();

// GET /dreams — deliver the latest undelivered dream, mark it delivered
router.get("/dreams", async (req, res) => {
  try {
    const dreams = getUndeliveredDreams();
    if (dreams.length === 0) return res.json({ dreams: [], message: null });
    const latestDream = dreams[0];
    const formatted = formatDreamForDelivery(latestDream);
    markDreamDelivered(latestDream.id);
    res.json({ dreams: [latestDream], message: formatted });
  } catch (error) {
    console.error("[Dreams] Error:", error.message);
    res.json({ dreams: [], message: null });
  }
});

// POST /dreams/trigger — manually generate dreams (testing)
router.post("/dreams/trigger", async (req, res) => {
  try {
    const { count = 1 } = req.body;
    const dreams = await triggerDreaming(count);
    res.json({ success: true, dreams });
  } catch (error) {
    console.error("[Dreams] Trigger error:", error.message);
    res.status(500).json({ error: "Dream generation failed" });
  }
});

// GET /momentum — current archetype momentum state
router.get("/momentum", (req, res) => {
  try {
    const stats = getMomentumStats();
    res.json(stats);
  } catch (error) {
    console.error("[Momentum] Error:", error.message);
    res.status(500).json({ error: "Could not get momentum stats" });
  }
});

export default router;
