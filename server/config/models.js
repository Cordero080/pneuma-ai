// ============================================================
// PNEUMA — CENTRALIZED MODEL CONFIGURATION
// Purpose: Single source of truth for all Anthropic model IDs
// Why: When a model is deprecated, change it here — not in 5 files
//
// Current Anthropic model IDs (as of Feb 2026):
//   claude-opus-4-6
//   claude-sonnet-4-6
//   claude-haiku-4-5-20251001
// ============================================================

export const MODELS = {
  // Main response generation
  main: "claude-sonnet-4-6",

  // Classification tasks: intent scoring, topic detection (fast, structured output only)
  classify: "claude-haiku-4-5-20251001",

  // Background tasks: dreams, dialectic synthesis, pre-thinking
  dream: "claude-haiku-4-5-20251001",
};

// ============================================================
// CONVERSATION WINDOW
// How much verbatim conversation history rides in the prompt.
// These turns are resent on EVERY message, so they are the most expensive form
// of memory in the system — which is why there is a budget rather than "all of it".
// Older material reaches the prompt by cheaper routes that only load when
// relevant: vectorMemory (semantic search), longTermMemory (facts), patternDigest.
// ============================================================
export const HISTORY = {
  // Token budget for the verbatim turns. ~4 chars/token, so 3000 tok ~= 12,000 chars.
  // Replaces a hardcoded 6-exchange limit: a budget adapts to how long the turns
  // actually are, where a fixed count does not.
  tokenBudget: 3000,
  // Hard ceiling regardless of budget — stops one very short conversation from
  // packing in 40 tiny exchanges.
  maxExchanges: 12,
  // Floor: always include at least this many, even if they blow the budget, so a
  // long exchange can never leave the model with no thread at all.
  minExchanges: 2,
  // Per-turn character cap, applied before budgeting.
  maxCharsPerTurn: 4000,
};
