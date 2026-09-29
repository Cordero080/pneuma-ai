// FILE ROLE: Response self-eval — a cheap Claude (Haiku) call that scores whether
// a generated response matched its intended tone and served the user's primary
// intent. getLLMContent uses the score to decide whether to regenerate once.
//
// Extracted from llm.js on 2026-08-29 as a pure move (no behavior change).
// Self-contained — calls no other function in llm.js — so it owns its own
// Anthropic client. (Client setup duplicated for now; a later step can extract a
// shared client module and remove the dup.)

import Anthropic from "@anthropic-ai/sdk";
import { MODELS } from "../../../config/models.js";
import { recordUsage } from "../../services/tokenTracker.js";

const hasApiKey =
  process.env.ANTHROPIC_API_KEY &&
  process.env.ANTHROPIC_API_KEY !== "your-api-key-here" &&
  process.env.ANTHROPIC_API_KEY.startsWith("sk-");

const anthropic = hasApiKey
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

// ROLE: Evaluates whether the generated response matched its intended tone and intent
// INPUT FROM: getLLMContent() after parseLLMOutput()
// OUTPUT TO: getLLMContent() — score + issue description for regeneration decision
export async function evalResponse(responseText, tone, intentScores, context) {
  if (!anthropic || !responseText) return null;

  const topIntentEntry = Object.entries(intentScores || {}).sort(
    (a, b) => b[1] - a[1],
  )[0];
  const topIntent = topIntentEntry?.[0] || "casual";
  const topScore = topIntentEntry?.[1] || 0;

  try {
    const response = await anthropic.messages.create({
      model: MODELS.dream, // Haiku — cheap and fast for classification
      max_tokens: 120,
      temperature: 0.3,
      system: `You evaluate whether an AI response matched its intended tone and served the user's primary need.

Tone selected: ${tone}
Primary intent: ${topIntent} (score: ${topScore.toFixed(2)})
Emergent awareness active: ${context?.emergentShift ? "yes" : "no"}

Score the response 0.0-1.0:
- 1.0 = matched tone and served primary intent precisely
- 0.7+ = good match, minor drift
- 0.5-0.7 = noticeable drift from intended register
- below 0.5 = missed (wrong tone, resolved tension that should hold, analytical when emotional needed, fixed when witnessing was called for)

Return ONLY valid JSON: {"score": 0.0-1.0, "issue": "brief description if score < 0.7, else null"}`,
      messages: [{ role: "user", content: responseText }],
    });

    const text = response.content[0].text.trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const result = JSON.parse(jsonMatch[0]);
      recordUsage(
        response.usage?.input_tokens || 0,
        response.usage?.output_tokens || 0,
      );
      console.log(
        `[Eval] Score: ${result.score}${result.issue ? ` — ${result.issue}` : ""}`,
      );
      return result;
    }
    return null;
  } catch (err) {
    console.warn("[Eval] Evaluation failed:", err.message);
    return null; // fail open — ship original response
  }
}
