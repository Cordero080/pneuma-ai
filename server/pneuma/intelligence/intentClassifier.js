// FILE ROLE: Intent classifier — a fast Claude (Haiku) call that scores a user
// message across intent dimensions (casual, emotional, philosophical, numinous,
// conflict, intimacy, humor, confusion, paradox, art).
//
// Extracted from llm.js on 2026-08-29 as a pure move (no behavior change).
// getLLMIntent is self-contained — it calls no other function in llm.js — so it
// owns its own Anthropic client. (The client setup is duplicated from llm.js for
// now; a later step can extract a shared client module and remove the dup.)

import Anthropic from "@anthropic-ai/sdk";
import { MODELS } from "../../config/models.js";
import { recordUsage } from "../services/tokenTracker.js";

// Same API-key guard as llm.js: the client is null unless a real key is set, and
// getLLMIntent then returns null so the caller falls back to pattern matching.
const hasApiKey =
  process.env.ANTHROPIC_API_KEY &&
  process.env.ANTHROPIC_API_KEY !== "your-api-key-here" &&
  process.env.ANTHROPIC_API_KEY.startsWith("sk-");

const anthropic = hasApiKey
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

// ROLE: Classifies user intent by calling Claude (Haiku) as a scorer.
// INPUT FROM: detectIntent() in responseEngine.js
// OUTPUT TO: responseEngine.js — intent scores drive tone + archetype selection.
export async function getLLMIntent(message) {
  // Return null if no API key - fallback to pattern matching
  if (!anthropic) {
    return null;
  }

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
    const response = await anthropic.messages.create({
      model: MODELS.classify,
      max_tokens: 200,
      temperature: 0.3, // Low temp for classification
      system: `You are an intent classifier. Analyze the user's message and score these intents from 0.0 to 1.0:

- casual: relaxed, everyday conversation, greetings, small talk
- emotional: feelings, vulnerability, processing emotions, pain, joy
- philosophical: big questions, meaning, existence, abstract thinking
- numinous: spiritual, transcendent, awe, mystical experiences
- conflict: frustration, anger, tension, disagreement
- intimacy: personal sharing, connection-seeking, trust, gratitude
- humor: jokes, playfulness, levity, absurdity
- confusion: unclear, seeking clarity, lost, uncertain
- paradox: dilemmas, both-sides questions, "was it worth it", unresolvable tensions, either/or that can't be answered, tragic tradeoffs, competing goods, "but what about..."
- art: creative practice, visual art, making, aesthetics, describing their work or artistic process, imagery, craft

Return ONLY a valid JSON object with these 10 keys and decimal scores.
Example: {"casual": 0.2, "emotional": 0.7, "philosophical": 0.1, "paradox": 0.8, "art": 0.0, ...}`,
      messages: [
        {
          role: "user",
          content: message,
        },
      ],
    });

    // Track token usage for intent detection too
    const inputTokens = response.usage?.input_tokens || 0;
    const outputTokens = response.usage?.output_tokens || 0;
    recordUsage(inputTokens, outputTokens);

    const text = response.content[0].text.trim();
    // Extract JSON from response (handle markdown code blocks)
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
