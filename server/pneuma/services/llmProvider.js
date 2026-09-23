// llmProvider.js — Talks to an LLM vendor (the "receptionist").
// ROLE: a vendor-agnostic seam. Everything in Pneuma that needs the LLM calls
//   generate() here instead of importing an SDK. Swap vendors in THIS file.
// IMPORTED BY (soon): llm.js, dreamMode.js, intentClassifier.js, evalResponse.js … (all 13 sites)

import Anthropic from "@anthropic-ai/sdk"; // today's vendor SDK; Gemini's gets added later
import { recordUsage } from "./tokenTracker.js"; // logs the token bill, so no call site has to

// PROVIDER = which vendor the receptionist dials. Flip this ONE value to switch the
// whole app. Reads an env var so you can change it without touching code; defaults
// to "anthropic". "gemini" gets wired in this same file later.
const PROVIDER = process.env.LLM_PROVIDER || "anthropic";

// Build the client ONCE (not 9 times, like the old scattered code). Lazy + guarded:
// only construct it if the key exists, so the server still boots keyless.
// `? :` is a ternary — condition ? valueIfTrue : valueIfFalse.
const anthropic = process.env.ANTHROPIC_API_KEY
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

// generate() — THE function everything calls to get LLM reply.
export async function generate({
  model,
  system,
  messages,
  maxTokens = 1024,
  temperature = 1,
}) {
  if (PROVIDER === "anthropic") {
    if (!anthropic) return null; // no key → caller falls back (pattern matching, etc.)
    const response = await anthropic.messages.create({
      model,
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

  //GEMINI
}
