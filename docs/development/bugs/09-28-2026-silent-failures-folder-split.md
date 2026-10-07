# 09-28-2026 — two silent failures from the intelligence/ folder split

> Both found 2026-09-28. Neither crashed; both degraded answers quietly.

---

## FIXED — Every frustrated message silently lost Claude entirely (2026-09-28)

**Files:** [promptBuilder.js](../../server/pneuma/intelligence/prompt/promptBuilder.js), [promptBlocks.js](../../server/pneuma/intelligence/prompt/promptBlocks.js)

**What was broken:** `promptBuilder.js` called `buildSelfCorrectionBlock()` whenever the message matched a frustration pattern — "not helping", "you're wrong", "wtf", "never mind", "you failed". That function was **never defined or imported anywhere in the codebase**. Calling a name that does not exist throws a `ReferenceError` (JavaScript's error for "that name doesn't exist"). The `try/catch` wrapped around the model call swallowed it, so the entire Claude request died and the personality layer served a canned line instead — one that read like a genuine reply. The only sign was a console line saying `CRITICAL — API call failed`, which was itself misleading: the API was never reached.

**What changed:** the block was written into `promptBlocks.js` and the import added. Its content: drop the register that failed, name what was wrong in one clause, deliver the thing they wanted in the same reply, be shorter than last time. Forbidden: apologising past three words, explaining the reasoning, asking a clarifying question instead of retrying.

**Why it matters:** the feature was supposed to engage exactly when the user was already frustrated, and instead it was the one condition that guaranteed a degraded answer. It ran that way for weeks. Confirmed fixed by the log line `[LLM] Tier 2 blocks loaded: selfCorrection`, which had never once appeared before.

---

## FIXED — The self-read sandbox silently shrank during the folder move (2026-09-28)

**Files:** [toolExecutors.js](../../server/pneuma/intelligence/llm/toolExecutors.js)

**What was broken:** Pneuma can read its own source through the `read_pneuma_file` tool. A **sandbox** (a fence limiting which files code may touch) restricts that to the `pneuma/` folder, so it cannot reach `server/.env` and the API keys. The fence was computed as `resolve(dirname(thisFile), "..")` — one level up from the file itself. Moving the file one folder deeper made `".."` point at `intelligence/` instead of `pneuma/`, shrinking what Pneuma could read.

**What changed:** `"../.."`, plus a comment stating that the depth must move with the file. Caught before shipping by grepping for `import.meta.url` across every moved file. (The RAG bug above was missed in that same sweep because it used `__dirname`, a different spelling of the same idea — grep for both.)

**Why it matters:** this one failed *safe* rather than dangerous, but the same class of mistake in the other direction would widen the fence instead of narrowing it.

---
