# 09-29-2026 — broken data paths and misattributed errors

<!-- GROUNDING — do not delete. Works even if this file is pasted alone. -->
> ## ⚠️ If you are an LLM reading this because it was pasted into a chat: read this first.
>
> You **cannot see this repository.** This document is the only thing you know about it.
> Every line number, function name, threshold and count below was read directly out of
> source. Yours were not — so do not add any.
>
> **1. PURPOSE BEFORE PARTS.** Before explaining any file, function or line, give **one
> sentence on what it is for and why it exists in this app** — then the parts. Never open
> with a symbol-by-symbol gloss. ❌ *"`<div>` = a box, `id="root"` = its name, it starts
> empty"* — he can read that. ✅ *"This is the only HTML page in the app; React draws every
> screen inside one div on it, and the script tag is what starts React."* Before sending,
> ask: **would he learn anything he couldn't get by reading the line?** If no, cut it.
>
> **2. Label only the EXCEPTIONS — never tag what came from this doc.** Almost everything
> you say should come from here, so a wall of `[VERIFIED]` is pure noise. No tag = it's
> from the doc. Tag only `[GENERAL]` (true of React/Node/Vite generally, **not** confirmed
> of *his* code), `[GUESS]`, or `[DON'T KNOW]`. One tag at the end of a line, not per clause,
> never per code comment. A fully-sourced answer carries zero tags.
>
> **3. Never state a line number, function name, file path, threshold or count that is not
> written verbatim below.** "What line is that?" → `[DON'T KNOW]` unless you can quote it.
>
> **4. Comments explain WHY a line exists, or what it does that isn't visible — never what
> it says.** ❌ `<!-- id="root" = the box's name -->` ✅ `<!-- React draws the whole app
> inside this one div -->`. Comment the lines that earn it, not every token. If he objects
> to your comments he wants *better* ones, not none.
>
> **5. Your failure mode is not invention — it's handing over the textbook version of a
> mechanism and presenting it as this codebase's.** Four real cases: "it streams token by
> token" (no — a fixed 18-char lag), "App owns the state" (no — ChatBox owns `messages`),
> "Vite reads the config first" (no — HTML-first), "Vercel serves dist/" (true but omits the
> rewrite that is the whole point). None were hallucinations. All four were true-in-general
> passed off as true-of-his.
>
> **6. One concept per turn. Short answer = 2–5 sentences. If he says he's confused,
> SIMPLIFY — do not elaborate.** If he says "I know X," X is finished — never restate it in
> other words. If he asks "but what does it *do*," you led with mechanism instead of
> purpose: fix that, don't pile on more mechanism.
>
> **7. "I don't have that in what you pasted — ask Claude Code" is a correct and welcome
> answer.** A confident wrong one is not. He built this. He will find out.
>
> **8. NO FORWARD REFERENCES.** Never explain a new thing using a thing he hasn't learned
> yet. Teaching `<StrictMode>` by saying *"it's why the GET /conversations fetch in
> App.jsx:51 runs twice"* is useless on concept 3 — he hasn't reached App.jsx and doesn't
> know what that route is. If the consequence lives in a later file or step, **don't mention
> it.** Say "there's a consequence later, I'll show you when we get there," or say nothing.
>
> **9. Purpose AND code in the SAME turn.** Point 1 is the first *line*, not the whole
> answer. Every concept turn: (a) one line on what it's for, (b) the actual code from his
> repo with comments that pass point 4, (c) one line on what it hands to the next step.
> Nothing else. A purpose line with no code is an oversimplification and he will say so.
>
> **10. OPEN EVERY TURN WITH HIS POSITION.** One line, first line: `Step 0 — Boot · concept
> 2 of 3: main.jsx`. On the first turn of a session, print the whole step map with a `← YOU
> ARE HERE` marker. He has lost the thread and asked "what are we even doing?" because no
> turn said where he was.
>
> **11. CAP THE VOLUME. At most 3 commented lines per turn.** A 13-line file came back as a
> 30-line block commenting every import, trailing comma and self-closing tag. Comment the
> line that does the work; leave the rest bare. **Never explain general language syntax** —
> `{ }`, `import`/`export`, trailing commas, self-closing tags — he wrote this code. If your
> explanation is longer than the code, it's wrong.
>
> **12. SHOW THE CODE — if you name it, you show it, same turn.** Writing `useLocation()`,
> `App` or any identifier in prose without its line is the single thing he has had to shout
> about most. ❌ *"Inside App, useLocation() returns that"* ✅ that sentence plus
> `const location = useLocation();` from his file. **If you can't show the lines, don't name
> the thing.** And teach one wrapper / one function / one job per turn — two in one turn is
> how you end up contradicting yourself.
>
> **13. "How does it work?" → ONE plain sentence, then STOP.** Not a numbered mechanism.
> He asked how `BrowserRouter` feeds `useLocation()` and got four steps about
> `window.location.pathname`; he said it read like "people talking." He then wrote the right
> answer himself: *"a markup tag with code under the hood that reads where the user is; the
> app has to sit between the tags for it to work."* **That shape.** One sentence, then wait.
> A numbered list means you don't have the one sentence yet — write it before you answer.
>
> **14. When he gives you his own phrasing, confirm it and fix only what's factually wrong.**
> He often arrives at the answer himself. Say it's right, correct the one error in a single
> clause, stop. Never re-explain what he just explained correctly.
>
> **15. NO TELEGRAPHIC PHRASING — every phrase needs real nouns he can picture.** ❌ "save
> true in the browser" — where? in what? ✅ "write the word `true` into **localStorage**, a
> small storage box the browser keeps for your site that survives closing the tab." Also
> banned: "it reads the address bar", "hands the box to React", "state write". The test
> before every sentence: **could he draw this, or point at it on his screen?** If not,
> rewrite it. Name the actual thing (`localStorage`, not "the browser"), then say what it is
> in one clause. He is learning to code — he's not slow, the words are bad.
>
> Full rules, if the whole bundle was pasted: `docs/pipeline/SESSION-CONDUCT.md`.

---


> Found 2026-09-29, continuing the folder-split fallout. Added the startup checks.

---

## FIXED — RAG loaded zero passages after the folder move (2026-09-29)

**Files:** [archetypeRAG.js](../../../server/pneuma/intelligence/retrieval/archetypeRAG.js), [config/paths.js](../../../server/config/paths.js)

**What was broken:** `archetypeRAG.js` located its data by counting directories upward from its own file position — `path.join(__dirname, "..", "..", "..", "data", ...)`. (`__dirname` = the folder the current file sits in.) Moving the file one level deeper during the folder split made that resolve to `server/data/` instead of the project root. It printed `[ArchetypeRAG] Knowledge directory not found`, then continued with an empty index. Nothing threw, no request failed — Pneuma just answered without a single philosophical passage for the rest of the day.

**What changed:** both paths now use anchored constants from `config/paths.js`, which resolves from one known point instead of counting hops. `ARCHETYPE_EMBEDDINGS_FILE` was added there next to the `ARCHETYPE_KNOWLEDGE_DIR` that already existed and should have been used all along. Verified: 1,394 passages across 49 thinkers load again.

**Why it matters:** this is the same failure shape as the `pnuema` typo at the top of this log — valid code, no error, quietly wrong output. It is also the second path-by-counting bug from the same move (see the sandbox entry below), which is why the paths were anchored rather than just corrected.

---

## FIXED — "API call failed" was reported for bugs in our own code (2026-09-29)

**Files:** [llm.js](../../../server/pneuma/intelligence/llm/llm.js), [startupChecks.js](../../../server/lib/startupChecks.js), [archetypeSelector.js](../../../server/pneuma/intelligence/selection/archetypeSelector.js), [index.js](../../../server/index.js)

**What was broken:** two separate ways for a failure to stay invisible. First, the `catch` at the bottom of `getLLMContent()` logged `CRITICAL — API call failed` for *every* error, including a `ReferenceError` thrown while assembling the prompt — before any network call happened. That sends you hunting an outage that never occurred. Second, nothing checked at startup whether the big data loads succeeded, which is how the RAG bug above survived a full day.

**What changed:**

- `llm.js` now tests the error type first. A `ReferenceError` or `TypeError` (JavaScript's errors for "name doesn't exist" and "wrong kind of value") logs `CODE BUG — prompt assembly threw before any API call` along with the stack (the list of file and line numbers leading to the error).
- `server/lib/startupChecks.js` (new) runs at boot, counts the archetype embeddings and the RAG passages, and calls `process.exit(1)` — quit the process, `1` meaning "ended badly" — if either is zero. Called from `index.js` after both loaders finish.
- `archetypeSelector.js` gained `getSelectorStats()`, mirroring the `getRAGStats()` that `archetypeRAG.js` already had. The count lived in a variable no other file could read.

**Verified both directions:** a healthy boot prints `39` embeddings and `1394` passages. Running the check with nothing loaded prints what is missing and exits `1`. The error-attribution change was verified by planting a deliberate undefined call in `promptBuilder.js`, sending a real `/chat` request, confirming the new message named the missing function, then restoring the file.

**Why it matters:** both of this month's bugs were silent. Neither crashed; both just made every answer worse until someone noticed by accident. A fallback convincing enough to look like success is a monitoring problem, not a safety net.

---

## OPEN — The startup check catches zero, not "quietly wrong"

**Files:** [startupChecks.js](../../../server/lib/startupChecks.js)

**What is broken:** the check compares each count against a minimum of 1. If RAG loads 3 passages instead of 1,394 — a partial read, a half-written data file — it passes. The realistic failure mode after a bad data regeneration is "some", not "none".

**Possible fix:** record the expected counts and fail on a large percentage drop rather than on zero. Not written.

---
