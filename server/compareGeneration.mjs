// compareGeneration.mjs — run ONE message through Pneuma's real prompt, then send
// that exact prompt to Claude and to Gemini Pro and print both replies side by side.
//
// The point is to compare GENERATION only — lexicon, style, how each model handles
// the archetype instructions. Everything upstream (intent scoring, archetype
// selection, RAG, memory) runs once and is shared, so the prompt is identical for
// both. If it were rebuilt per model, the trickster roll and the tone lottery would
// differ between runs and the comparison would be meaningless.
//
// Run:
//   node compareGeneration.mjs "your message here"
//   node compareGeneration.mjs --tone oracular "your message here"

import "dotenv/config";
import { MODELS } from "./config/models.js";
import { generate, generateDetailed } from "./pneuma/services/llmProvider.js";
import { buildSystemPrompt } from "#prompt/promptBuilder.js";
import { getLLMIntent } from "#llm/intentClassifier.js";
import { initializeArchetypeEmbeddings } from "#selection/archetypeSelector.js";
import { initializeArchetypeRAG } from "#retrieval/archetypeRAG.js";

// Label only. The seam picks the actual Gemini id itself; `model` passed to
// generate() must always be the Anthropic id so a fallback can use it.
const GEMINI_LABEL = process.env.GEMINI_MODEL || "gemini-3.1-pro-preview";

// --- args -------------------------------------------------------------------
const argv = process.argv.slice(2);
let tone = "oracular";
const toneFlag = argv.indexOf("--tone");
if (toneFlag !== -1) {
  tone = argv[toneFlag + 1];
  argv.splice(toneFlag, 2);
}
const message = argv.join(" ").trim();

if (!message) {
  console.error('Usage: node compareGeneration.mjs [--tone <tone>] "your message"');
  process.exit(1);
}

// --- boot the same subsystems index.js boots at startup ----------------------
// Without these the archetype embeddings and RAG index are empty, and the prompt
// this harness builds would NOT be the prompt the real app builds.
console.log("Booting archetype embeddings + RAG index…");
await initializeArchetypeEmbeddings();
await initializeArchetypeRAG();

// --- build the real prompt, ONCE ---------------------------------------------
// Intent scoring is pinned to Haiku by the provider seam, so LLM_PROVIDER has no
// effect here — the scores are the same no matter which vendor generates.
const intentScores = (await getLLMIntent(message)) ?? {};
const { stableBlock, dynamicBlock, selectedArchetypes } = await buildSystemPrompt(
  message,
  tone,
  intentScores,
  {},
);
const system = stableBlock + dynamicBlock;
const messages = [{ role: "user", content: message }];

console.log("\n" + "═".repeat(70));
console.log(`MESSAGE:     ${message}`);
console.log(`TONE:        ${tone}`);
console.log(`ARCHETYPES:  ${selectedArchetypes.join(", ")}`);
console.log(`PROMPT SIZE: ${system.length.toLocaleString()} chars ` +
            `(stable ${stableBlock.length.toLocaleString()} / dynamic ${dynamicBlock.length.toLocaleString()})`);
console.log("═".repeat(70));

// --- run both, same prompt ----------------------------------------------------
// tier "main" is the switchable one; we set LLM_PROVIDER per call rather than
// trusting the ambient value, so one run always gives you both sides.
async function run(label, provider, model, displayModel = model) {
  const before = process.env.LLM_PROVIDER;
  process.env.LLM_PROVIDER = provider;
  const t0 = Date.now();
  let text, providerUsed, fellBack, fallbackReason;
  try {
    ({ text, providerUsed, fellBack, fallbackReason } = await generateDetailed({
      model,
      system,
      messages,
      maxTokens: 2000,
      tier: "main",
    }));
  } catch (err) {
    text = `[${label} threw: ${err.message}]`;
  }
  process.env.LLM_PROVIDER = before;
  return {
    label,
    model: displayModel,
    ms: Date.now() - t0,
    text: text ?? "[no reply]",
    providerUsed,
    fellBack,
    fallbackReason,
  };
}

// Sequential, not parallel: Gemini may fall back to Claude mid-run, and
// interleaved console warnings from two in-flight calls are unreadable.
const claude = await run("CLAUDE", "anthropic", MODELS.main);
const gemini = await run("GEMINI", "gemini", MODELS.main, GEMINI_LABEL);

for (const r of [claude, gemini]) {
  console.log("\n" + "─".repeat(70));
  console.log(`${r.label}  (${r.model})  ${r.ms}ms  ${r.text.length} chars`);
  // Never let a fallback masquerade as the vendor under test. If Gemini failed and
  // Claude answered, this row is Claude — say so loudly, right above the text.
  if (r.fellBack) {
    console.log(`⚠️  NOT ${r.label}. This is Claude — fell back: ${r.fallbackReason}`);
    console.log("   Nothing below is comparable. Fix the vendor and re-run.");
  }
  console.log("─".repeat(70));
  console.log(r.text);
}

console.log("\n" + "═".repeat(70));
const real = claude.providerUsed === "anthropic" && gemini.providerUsed === "gemini";
console.log(
  real
    ? "VALID COMPARISON — both vendors answered. Judge lexicon and style above."
    : "INVALID COMPARISON — see the warning above. One side never ran.",
);
console.log("═".repeat(70));
