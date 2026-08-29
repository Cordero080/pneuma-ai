// FILE ROLE: Parses Claude's raw text output into the structured shape the
// personality layer expects (answer / concept / insight / emotionalRead), and
// strips any leaked inner-monologue content that should never reach the user.
//
// Extracted from llm.js on 2026-08-29 as a pure move (no behavior change). Pure
// string processing — no API, no other llm.js dependencies. extractSection is a
// private helper used only by parseLLMOutput, so it lives here too.

// ROLE: Turns raw model text into { answer, concept, insight, observation, emotionalRead }
// INPUT FROM: getLLMContent() after the model call
// OUTPUT TO: getLLMContent() → responseEngine.js
export function parseLLMOutput(text) {
  console.log("[LLM] Raw output:", text.slice(0, 300));

  // SAFETY: Strip any leaked inner monologue content
  // Claude sometimes outputs these when confused; they should never reach the user
  let cleanedText = text
    // Bracket-formatted markers
    .replace(/\[PNEUMA\s*\/?\s*INNER MONOLOGUE[^\]]*\]/gi, "")
    .replace(/\[Dialectic:[^\]]*\]/gi, "")
    .replace(/\[HYPOTHESIS\][^\n]*/gi, "")
    .replace(/\[INTERRUPTION\][^\n]*/gi, "")
    .replace(/\[SYNTHESIS\][^\n]*/gi, "")
    .replace(/\[ACTIVE DIALECTIC:[^\]]*\]/gi, "")
    .replace(/\[INNER HYPOTHESIS:[^\]]*\]/gi, "")
    .replace(/\[CREATOR ECHO:[^\]]*\]/gi, "")
    // Content-based inner monologue detection
    // These patterns indicate leaked inner reasoning that should be private
    .replace(
      /(stoicEmperor|sufiPoet|mysticPoet|cosmicJester|quantumPhysicist|zenMaster|existentialRebel|creativeGenius|shadowAlchemist|wildSage|groundedMystic|sacredClown|woundedHealer|parentalCompass|embodiedWisdom)\s+(wants?|is|feels?|thinks?|would|needs?|says?)[^\n]*/gi,
      "",
    )
    // Time-of-day / situational inner thoughts (can appear anywhere in text)
    .replace(
      /(The quiet hours\.|Late night\.|Early morning\.|Good time to think\.|He's calling me out\.|It's late\.|I'm here though\.)/gi,
      "",
    )
    // Parenthetical inner thoughts like "(It's late. I'm here though.)"
    .replace(
      /\([^)]*(?:It's late|I'm here though|Good time to think|The quiet hours)[^)]*\)/gi,
      "",
    )
    // Dialectic arrow notation
    .replace(/[↑↓]\s*(vs|versus)\s*[↑↓]/gi, "")
    // Self-referential inner process ("I started to respond", "I'm feeling", etc. at start of response)
    .replace(
      /^(I started to respond|I'm processing|I'm feeling|I notice I'm|Part of me wants)[^\n]*\n?/gim,
      "",
    )
    .trim();

  if (cleanedText !== text) {
    console.warn("[LLM] Stripped leaked inner monologue content from response");
  }

  const result = {
    answer: extractSection(cleanedText, "ANSWER"),
    concept: extractSection(cleanedText, "CONCEPT"),
    insight: extractSection(cleanedText, "ANSWER"), // Use ANSWER as insight fallback
    observation: null,
    emotionalRead: extractSection(cleanedText, "EMOTIONAL_READ"),
  };
  console.log("[LLM] Parsed answer:", result.answer);

  // Clean up N/A answers
  if (result.answer && result.answer.toLowerCase().includes("n/a")) {
    result.answer = null;
  }

  // If parsing failed to get an ANSWER, use the raw text as the answer
  // This ensures the LLM response is actually used instead of falling back to templates
  if (!result.answer && cleanedText.length > 10) {
    // Clean up any leftover labels from the raw text
    let fallbackText = cleanedText
      .replace(/^(ANSWER|CONCEPT|EMOTIONAL_READ):\s*/gim, "")
      .trim();
    // Use the full text (not just first paragraph — poems span multiple stanzas)
    result.answer = fallbackText.slice(0, 2000).trim();
    console.log("[LLM] Using raw text as answer (parsing failed)");
  }

  // If parsing failed, try to use the raw text as insight
  if (!result.concept && !result.insight && !result.observation) {
    result.insight = text.slice(0, 200); // Fallback: use first 200 chars
  }

  return result;
}

// Match "LABEL: content" until the next known label or end of string.
function extractSection(text, label) {
  const regex = new RegExp(
    `${label}:\\s*(.+?)(?=\\n(?:ANSWER|CONCEPT|INSIGHT|OBSERVATION|EMOTIONAL_READ):|$)`,
    "is",
  );
  const match = text.match(regex);
  return match ? match[1].trim() : null;
}
