# 09-29-2026 — broken data paths and misattributed errors

> Found 2026-09-29, continuing the folder-split fallout. Added the startup checks.

---

## FIXED — RAG loaded zero passages after the folder move (2026-09-29)

**Files:** [archetypeRAG.js](../../server/pneuma/intelligence/retrieval/archetypeRAG.js), [config/paths.js](../../server/config/paths.js)

**What was broken:** `archetypeRAG.js` located its data by counting directories upward from its own file position — `path.join(__dirname, "..", "..", "..", "data", ...)`. (`__dirname` = the folder the current file sits in.) Moving the file one level deeper during the folder split made that resolve to `server/data/` instead of the project root. It printed `[ArchetypeRAG] Knowledge directory not found`, then continued with an empty index. Nothing threw, no request failed — Pneuma just answered without a single philosophical passage for the rest of the day.

**What changed:** both paths now use anchored constants from `config/paths.js`, which resolves from one known point instead of counting hops. `ARCHETYPE_EMBEDDINGS_FILE` was added there next to the `ARCHETYPE_KNOWLEDGE_DIR` that already existed and should have been used all along. Verified: 1,394 passages across 49 thinkers load again.

**Why it matters:** this is the same failure shape as the `pnuema` typo at the top of this log — valid code, no error, quietly wrong output. It is also the second path-by-counting bug from the same move (see the sandbox entry below), which is why the paths were anchored rather than just corrected.

---

## FIXED — "API call failed" was reported for bugs in our own code (2026-09-29)

**Files:** [llm.js](../../server/pneuma/intelligence/llm/llm.js), [startupChecks.js](../../server/lib/startupChecks.js), [archetypeSelector.js](../../server/pneuma/intelligence/selection/archetypeSelector.js), [index.js](../../server/index.js)

**What was broken:** two separate ways for a failure to stay invisible. First, the `catch` at the bottom of `getLLMContent()` logged `CRITICAL — API call failed` for *every* error, including a `ReferenceError` thrown while assembling the prompt — before any network call happened. That sends you hunting an outage that never occurred. Second, nothing checked at startup whether the big data loads succeeded, which is how the RAG bug above survived a full day.

**What changed:**

- `llm.js` now tests the error type first. A `ReferenceError` or `TypeError` (JavaScript's errors for "name doesn't exist" and "wrong kind of value") logs `CODE BUG — prompt assembly threw before any API call` along with the stack (the list of file and line numbers leading to the error).
- `server/lib/startupChecks.js` (new) runs at boot, counts the archetype embeddings and the RAG passages, and calls `process.exit(1)` — quit the process, `1` meaning "ended badly" — if either is zero. Called from `index.js` after both loaders finish.
- `archetypeSelector.js` gained `getSelectorStats()`, mirroring the `getRAGStats()` that `archetypeRAG.js` already had. The count lived in a variable no other file could read.

**Verified both directions:** a healthy boot prints `39` embeddings and `1394` passages. Running the check with nothing loaded prints what is missing and exits `1`. The error-attribution change was verified by planting a deliberate undefined call in `promptBuilder.js`, sending a real `/chat` request, confirming the new message named the missing function, then restoring the file.

**Why it matters:** both of this month's bugs were silent. Neither crashed; both just made every answer worse until someone noticed by accident. A fallback convincing enough to look like success is a monitoring problem, not a safety net.

---

## OPEN — The startup check catches zero, not "quietly wrong"

**Files:** [startupChecks.js](../../server/lib/startupChecks.js)

**What is broken:** the check compares each count against a minimum of 1. If RAG loads 3 passages instead of 1,394 — a partial read, a half-written data file — it passes. The realistic failure mode after a bad data regeneration is "some", not "none".

**Possible fix:** record the expected counts and fail on a large percentage drop rather than on zero. Not written.

---
