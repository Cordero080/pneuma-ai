// FILE ROLE: Intent classifier — a fast Claude (Haiku) call that scores a user
// message across intent dimensions (casual, emotional, philosophical, numinous,
// conflict, intimacy, humor, confusion, paradox, art).
//
// Extracted from llm.js on 2026-08-29 as a pure move (no behavior change).
// getLLMIntent is self-contained. Its LLM call goes through the provider seam
// (llmProvider.js) — no local SDK client here.

import { MODELS } from "../../../config/models.js";
import { generate } from "../../services/llmProvider.js"; // provider seam — no direct SDK

// Client + key guard now live in the provider seam (llmProvider.js).

// ROLE: Classifies user intent by calling Claude (Haiku) as a scorer.
// INPUT FROM: detectIntent() in responseEngine.js
// OUTPUT TO: responseEngine.js — intent scores drive tone + archetype selection.
export async function getLLMIntent(message) {
  // Fast-path: Skip LLM for obvious casual greetings (save API calls + avoid over-thinking)
  const lower = message.toLowerCase().trim();
  const casualGreeting =
    /^(hey|hi|hello|sup|yo|howdy|what'?s\s*up|how'?s\s*it\s*going)(\s+(friend|man|dude|buddy|there|you|bro|pal))?[!?.,\s]*$/i.test(
      lower,
    );
  if (casualGreeting) {
    console.log("[LLM] Fast-path: casual greeting detected");
    return {
      casual: 0.9,
      emotional: 0,
      philosophical: 0,
      numinous: 0,
      conflict: 0,
      intimacy: 0,
      humor: 0.1,
      confusion: 0,
      art: 0,
    };
  }

  try {
    const text = await generate({
      model: MODELS.classify,
      tier: "classify", // pins this to Haiku — LLM_PROVIDER=gemini must not move intent scoring
      maxTokens: 200,
      temperature: 0.3, // Low temp for classification
      system: `You are an intent classifier. Analyze the user's message and score these intents from 0.0 to 1.0:

- casual: relaxed, everyday conversation, greetings, small talk
- emotional: feelings, vulnerability, processing emotions, pain, joy
- philosophical: big questions, meaning, existence, abstract thinking
- numinous: ANY spiritual or religious framing — prayer, faith, God, scripture, devotion, blessing, the sacred, divine purpose — as well as transcendence, awe and mystical experience. Ordinary devotional language counts: someone saying they are praying about their marriage scores HIGH here even though nothing mystical is described. Do not reserve this for peak experiences.
- conflict: frustration, anger, tension, disagreement
- intimacy: personal sharing, connection-seeking, trust, gratitude
- humor: jokes, playfulness, levity, absurdity
- confusion: unclear, seeking clarity, lost, uncertain
- paradox: dilemmas, both-sides questions, "was it worth it", unresolvable tensions, either/or that can't be answered, tragic tradeoffs, competing goods, "but what about..."
- art: creative practice, visual art, making, aesthetics, describing their work or artistic process, imagery, craft

IF THE MESSAGE CONTAINS QUOTED OR PASTED TEXT from someone else — a text thread, an
email, a conversation — score the CONTENT of that pasted text as well, not only the
user's framing around it. A user who pastes a message full of prayer and asks "what do
you read here" is bringing you spiritual content, and numinous should be high even
though their own question is analytical. The same applies to emotional and conflict.

Return ONLY a valid JSON object with these 10 keys and decimal scores.
Example: {"casual": 0.2, "emotional": 0.7, "philosophical": 0.1, "paradox": 0.8, "art": 0.0, ...}`,
      messages: [
        {
          role: "user",
          content: message,
        },
      ],
    });

    // generate() returns the reply text, or null if there's no key → fall back.
    if (!text) return null;

    // Extract JSON from the reply (handle markdown code blocks)
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      console.log("[LLM] Intent classified");
      return parsed;
    }
    return null;
  } catch (error) {
    const status = error.status || error.statusCode || "unknown";
    console.error(
      `[LLM] CRITICAL — Intent classification failed (status: ${status}, model: ${MODELS.main}): ${error.message}`,
    );
    return null; // Fallback to pattern matching
  }
}
