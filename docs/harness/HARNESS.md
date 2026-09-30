# What Is a Harness?

## Short answer

**The model is a stateless function. Text in, text out. It remembers nothing.**

Every API call is its first one. Claude does not know you sent a message thirty seconds ago. It has no memory, no rules, no spending limit, and no idea what shape you want the answer in. Ask it for JSON and it may hand you a paragraph.

But Pneuma feels like it remembers you, holds a personality, stays in character, and knows when to say nothing.

**That gap — between a function with amnesia and a thing with continuity — is the harness.** Every one of those properties is code, not something the model does.

Once you say it that way, the six jobs are not a list to memorize. They fall out of what is missing:

- it has no memory → you assemble the context every single time
- it will answer anything → you decide whether to call it at all
- it can do nothing on its own → you hand it tools, and fence them
- it returns unstructured prose → you parse and score what comes back
- it has no opinion on cost → you meter it
- it hands you one blob → you choose how it reaches the user

Same six, in the order they happen on one message:

| #   | Job         | Question it answers                  |
| --- | ----------- | ------------------------------------ |
| 1   | **Guard**   | Should we even call the model?       |
| 2   | **Prompt**  | What does the model see?             |
| 3   | **Call**    | Which vendor, which model, how much? |
| 4   | **Tools**   | What is it allowed to do?            |
| 5   | **Check**   | Is the answer good enough?           |
| 6   | **Deliver** | How does it reach the user?          |

Your own answer had all six in it. This doc just puts them in order and names your files.

---

## 1. Guard — should we call the model at all?

**File:** `pneuma/core/fusion.js`

Before any token is spent, a stack of checks asks "is this a command, not a conversation?" Each one answers and stops.

- `wantsEnterDiagnostics` — dump internal state
- `wantsDirectMode` — no archetype voices
- `wantsWithdrawal` — user pulled back, answer in three words
- `shouldBeQuiet` — say nothing
- `getPushbackResponse` — disagree instead of complying

There is one more in `core/responseEngine.js:369`: a plain "hi" skips the intent call entirely.

**The point:** the cheapest and most reliable model call is the one you never make.

---

## 2. Prompt — what does the model see?

**Files:** `intelligence/prompt/`

| File               | Holds                                                              |
| ------------------ | ------------------------------------------------------------------ |
| `promptBuilder.js` | The assembler. Returns two blocks.                                 |
| `basePrompt.js`    | 303 fixed lines. Never changes.                                    |
| `promptBlocks.js`  | 12 blocks that load only when an intent score crosses a threshold. |

Two other folders feed it:

- `intelligence/selection/` decides **who is in the room** (archetypes)
- `intelligence/retrieval/` fetches **passages** from source texts

**The point:** the prompt splits in two — the half that never changes gets cached and is nearly free, the half that changes is kept small.

---

## 3. Call — which vendor, which model, how much?

**File:** `pneuma/services/llmProvider.js`

Everything that needs a model calls `generate()` here instead of importing a vendor SDK.

- Generation can switch to Gemini. Classification cannot — it stays on Haiku.
- If Gemini fails, it falls back to Claude automatically.
- `recordUsage()` logs the token bill in one place.

**The point:** the vendor is one decision in one file, not a choice repeated in nine.

---

## 4. Tools — what is it allowed to do?

**Files:** `intelligence/llm/tools.js`, `intelligence/llm/toolExecutors.js`

Pneuma has two tools: read its own source, and search Wikipedia.

Reading its own source is dangerous without a limit — it could read `.env` and your API keys. So `toolExecutors.js:17` sets a **sandbox**: a fence. Resolve the path; if it lands outside `pneuma/`, refuse.

**The point:** the fence _is_ the harness. Same feature without it is a security hole.

---

## 5. Check — is the answer good enough?

**Files:** `intelligence/llm/outputParser.js`, `intelligence/llm/evalResponse.js`

- `parseLLMOutput()` turns raw text into fields and strips leaked inner monologue.
- `evalResponse()` is a second Haiku call that scores the reply 0–1. Below 0.6, it regenerates once.

There is a separate thing also called eval: `pneuma/eval/` runs offline over a test dataset.

**Keep them straight:** `evalResponse.js` is a guardrail during one request. `pneuma/eval/` is a measurement across many.

---

## 6. Deliver — how does it reach the user?

**Files:** `server/lib/sse.js`, `intelligence/llm/llm.js`

- `/chat` holds an open connection, so the reply streams word by word.
- `/voice` sends one JSON response, so it waits for the whole thing.

Same model call, two transports. If you close the tab, `AbortController` in `index.js` stops generation so you stop paying.

---

## Where Pneuma's harness is weak

Four honest gaps:

1. **The seam isn't finished.** Only two files call `generate()`. Eight still import the Anthropic SDK directly, including `llm.js`. Switching vendors app-wide is not yet one flag.
2. **No output contract.** `parseLLMOutput()` is string parsing. A malformed reply degrades quietly instead of failing loudly.
3. **Failures can hide** — partly fixed 2026-09-29. Two silent failures this month: `buildSelfCorrectionBlock` was undefined for weeks, and `archetypeRAG` loaded zero passages after a folder move. Neither crashed; both just made answers worse. Two guards added:
   - `server/lib/startupChecks.js` runs at boot, counts the archetype embeddings and the RAG passages, and calls `process.exit(1)` if either is zero. The RAG bug would now stop the server instead of serving empty-handed all day.
   - `intelligence/llm/llm.js` now separates a `ReferenceError`/`TypeError` from a real API failure. A broken prompt used to log "API call failed" and send you hunting an outage that never happened; it now says CODE BUG and prints the stack.
   
   Still uncovered: anything that fails *quietly but non-zero* — RAG loading 3 passages instead of 1,394 passes the check.
4. **No spend ceiling.** `recordUsage()` records. Nothing refuses a call for being too expensive.

**The lesson under all four:** a fallback good enough to look like success is a harness defect, not a safety feature.

---

## If someone asks you in an interview

> "The model is stateless — text in, text out, no memory of the last call. The harness is everything that closes the gap between that and a product. Mine does six things: guards in `fusion.js` decide whether to call it at all, `promptBuilder` assembles what it sees and splits it so the fixed half gets cached, `llmProvider` picks the vendor and meters the spend, `toolExecutors` fences what it's allowed to touch, `evalResponse` scores the reply and regenerates below 0.6, and the SSE layer streams it out. The interesting failures are all in the harness, not the model — I had a block that was never defined for weeks, and the fallback was convincing enough that nothing looked broken."

That last sentence is the one that gets follow-up questions. Let it.
