// llmProvider.js — Talks to an LLM vendor (the "receptionist").
// ROLE: a vendor-agnostic seam. Everything in Pneuma that needs the LLM calls
//   generate() here instead of importing an SDK. Swap vendors in THIS file.
// IMPORTED BY: intentClassifier.js (tier "classify"), compareGeneration.mjs (tier "main").
//   The live streaming path in llm.js still calls the Anthropic SDK directly — it uses
//   streaming + tools + extended thinking, which this buffered seam does not cover yet.

import Anthropic from "@anthropic-ai/sdk"; // today's vendor SDK; Gemini's gets added later
import { recordUsage } from "./tokenTracker.js"; // logs the token bill, so no call site has to
import { MODELS } from "../../config/models.js"; // canonical Anthropic ids, for fallback

// PROVIDER IS PER-TIER, NOT GLOBAL.
//
// Only GENERATION is allowed to leave Anthropic. That is the whole point of the
// seam: run the same prompt through Claude and through Gemini Pro and compare the
// writing. Classification and background work are structured, cheap, high-volume
// calls where the vendor is not the variable under test — they stay on Haiku
// permanently, so a provider flip can never quietly change intent scores and
// make a style comparison unreadable.
//
//   tier "main"     → switchable. LLM_PROVIDER=gemini sends generation to Gemini.
//   tier "classify" → pinned to Anthropic (Haiku). Never switches.
//   tier "dream"    → pinned to Anthropic (Haiku). Never switches.
const SWITCHABLE_TIERS = new Set(["main"]);

function providerFor(tier) {
  if (!SWITCHABLE_TIERS.has(tier)) return "anthropic";
  return process.env.LLM_PROVIDER || "anthropic";
}

// Build the client ONCE (not 9 times, like the old scattered code). Lazy + guarded:
// only construct it if the key exists, so the server still boots keyless.
// `? :` is a ternary — condition ? valueIfTrue : valueIfFalse.
const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

// The Gemini model used for generation. Pro, not Flash — the comparison is against
// Claude's main generation model, so it has to be Gemini's generation-grade model
// or the test is rigged. Override with GEMINI_MODEL if the id changes.
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.1-pro-preview";

// generate() — THE function everything calls to get LLM reply. Returns text only.
export async function generate(opts) {
  const { text } = await generateDetailed(opts);
  return text;
}

// generateDetailed() — same call, but also reports WHICH vendor actually answered.
// This exists because a silent fallback is indistinguishable from success: if Gemini
// is out of credits and Claude answers instead, a caller comparing the two vendors
// would be comparing Claude to Claude and never know. Anything presenting results to
// a human should use this and say which vendor produced the text.
export async function generateDetailed({
  model,
  system,
  messages,
  maxTokens = 1024,
  temperature = 1,
  tier = "main", // "main" | "classify" | "dream" — decides which vendor is allowed
}) {
  const provider = providerFor(tier);

  if (provider === "anthropic") {
    const text = await callAnthropic({ model, system, messages, maxTokens, temperature });
    return { text, providerUsed: "anthropic", fellBack: false };
  }

  if (provider === "gemini") {
    // No key → don't fail the request, just use Claude.
    if (!process.env.GEMINI_API_KEY) {
      console.warn("[Gemini] no GEMINI_API_KEY — falling back to Claude");
      return fellBackToClaude({ model, system, messages, maxTokens, temperature }, "no GEMINI_API_KEY");
    }

    // Gemini's shape differs from Anthropic's:
    //  - it calls the assistant role "model" (not "assistant")
    //  - text sits inside parts: [{ text }]
    const contents = messages.map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: typeof m.content === "string" ? m.content : "" }],
    }));

    // Gemini's REST endpoint. GEMINI_MODEL is used here, not the caller's `model`
    // — that argument carries an Anthropic id, which means nothing to Gemini.
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${process.env.GEMINI_API_KEY}`;

    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents,
        // Gemini puts the system prompt in systemInstruction, not a top-level "system".
        systemInstruction: system ? { parts: [{ text: system }] } : undefined,
        generationConfig: { maxOutputTokens: maxTokens, temperature },
      }),
    });
    const data = await res.json();
    // Out of quota, bad key, model unavailable, anything — fall back to Claude so the
    // user still gets a reply. The log line says which vendor actually answered.
    if (!res.ok) {
      const why = `${res.status} — ${data.error?.message || "request failed"}`;
      console.error(`[Gemini] ${why}. Falling back to Claude.`);
      return fellBackToClaude({ model, system, messages, maxTokens, temperature }, why);
    }
    // Gemini reports usage under usageMetadata — feed the same tracker.
    recordUsage(
      data.usageMetadata?.promptTokenCount || 0,
      data.usageMetadata?.candidatesTokenCount || 0,
    );
    // Gemini buries the reply text at candidates[0].content.parts[0].text.
    // Empty (safety block, truncation) counts as a failure — fall back rather than
    // hand the caller an empty string that looks like a real but silent reply.
    const geminiText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!geminiText) {
      console.error("[Gemini] empty response — falling back to Claude");
      return fellBackToClaude({ model, system, messages, maxTokens, temperature }, "empty response");
    }
    return { text: geminiText, providerUsed: "gemini", fellBack: false };
  }
}

// callAnthropic — the Claude path, pulled out so the Gemini branch can fall back to
// it. Any Gemini failure (no key, quota, safety block, empty body) lands here, so a
// broken experiment degrades to normal Pneuma instead of a dead request.
async function callAnthropic({ model, system, messages, maxTokens, temperature }) {
  if (!anthropic) return null; // no key at all → caller falls back (pattern matching)
  // A Gemini id reaching this function means we got here by fallback and the caller
  // passed the vendor's id, not Anthropic's. Asking Anthropic for "gemini-*" is a
  // guaranteed 404, so substitute the real generation model rather than fail twice.
  const anthropicModel =
    typeof model === "string" && model.startsWith("claude-") ? model : MODELS.main;
  const response = await anthropic.messages.create({
    model: anthropicModel,
    system,
    messages,
    max_tokens: maxTokens,
    temperature,
  });
  // Log the token cost HERE (the receptionist), so no call site tracks its own bill.
  recordUsage(
    response.usage?.input_tokens || 0,
    response.usage?.output_tokens || 0,
  );
  return response.content[0]?.text ?? "";
}

// fellBackToClaude — run the Claude path and mark the result as a fallback, so the
// caller can say so out loud instead of passing Claude's words off as the other
// vendor's. `reason` is carried for display, not control flow.
async function fellBackToClaude(args, reason) {
  const text = await callAnthropic(args);
  return { text, providerUsed: "anthropic", fellBack: true, fallbackReason: reason };
}
