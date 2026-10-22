# 08-29-2026 — llm.js split fallout, history persistence, and the contrast tic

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


> Bugs found on and around 2026-08-29, during and after the `llm.js` god-file split.
> Format and status tags: see `../BUGS-AND-UPDATES.md`.

---

## METHOD — `console.log` vs a "smoke test" (and why the llm.js split needs the second one)

Written here because the very first bug in this log (the `pnuema` typo below) is the exact kind of failure a smoke test is built to catch: **silent** — no error thrown, the app just quietly does the wrong thing.

- **`console.log`** is a print statement you drop into the code to *peek* at one value while it runs. It prints a number or a string; **a human reads it** and decides if it looks right. It's great for *finding why* something is broken, but it doesn't pass or fail on its own — you have to be watching, and you have to know where to look.
- **A smoke test** is a tiny automated run that performs the *real* end-to-end action (here: send a real `/chat` request to the running server) and then **checks the result itself** (an "assertion" = a check that fails loudly if the value isn't what it should be). The name comes from hardware: "power it on and see if smoke comes out" — a fast "does it basically work at all?" check, not an exhaustive test.

**The key difference for silent bugs:** a `console.log` only helps if you already suspect something and know where to add it. A silent bug (like the `pnuema` typo) gives you no error and no reason to look — so a `console.log` you never added tells you nothing. A smoke test runs the real flow and asserts "a reply came back AND conversation history loaded" — so a silent break makes the *assertion* fail, even though the code threw no error.

**How both were used on the abort-on-disconnect fix (2026-08-29):**

1. `console.log("[Abort-debug] close fired, responseComplete=false")` **found** the bug — it printed the actual event order and showed the "close" event firing *before* the answer finished, which is what revealed I was listening on the wrong object (`req` instead of `res`, explained in the abort entry below).
2. A **smoke test** (a shell loop with `curl`) then **verified** the fix automatically: *3 normal requests must produce 0 aborts; connections cut mid-stream must produce 1 abort each.* Pass/fail, no eyeballing.

**Why this matters for the upcoming llm.js modularization:** every extraction step will be followed by this smoke test, because `node --check` only catches *syntax* typos. A *logic* typo (a misspelled variable that's still valid JavaScript, a wrong import path) throws no error — exactly like the `pnuema` bug. The smoke test asserting "a real reply streamed back AND history loaded" is the only thing that catches that class of failure automatically.

---
## FIXED — Tokens kept generating after the user closed the tab mid-answer

**Files:** [server/index.js](../../../server/index.js), [server/pneuma/intelligence/llm.js](../../../server/pneuma/intelligence/llm/llm.js)

**What was broken:** If someone closed the browser tab (or lost connection) while Pneuma was still writing, the server had no way to notice — generation ran all the way to completion, spending API (the paid AI provider) tokens on an answer nobody would ever read. There was no `AbortController` (a built-in JavaScript cancel switch) anywhere in the request path.

**What changed:** Each `/chat` request now builds an `AbortController`, hangs its `signal` (the wire that carries "cancel now") on the request-context object that already travels down to the model call, and listens for the connection dropping. When it drops before the answer is finished, `ac.abort()` cancels the in-flight `anthropic.messages.stream(...)` call. A `responseComplete` flag (flipped true right before we finish sending) makes sure a *normal* finish never counts as an abort. The Anthropic SDK (the code library that talks to the AI) throws an `APIUserAbortError` when cancelled, which `getLLMContent`'s catch block now recognizes and bails on quietly — no scary "CRITICAL" log, and no wasted regeneration.

**The silent bug hit along the way (the instructive part):** the first version listened on `req.on("close")`. `req` is the *incoming question*, and its `"close"` event fires the instant the server finishes *reading your message* — long before the answer is written. So on a normal request it looked like every user "left" immediately, and the abort fired on every single request. The fix was one word: `res.on("close")`. `res` is the *outgoing answer*, and its `"close"` only fires when the browser connection actually drops. `req` vs `res` — same event name, completely different timing.

**How it was verified:** a smoke test (see METHOD entry above) — 3 normal requests produced 0 aborts (no false positives), and connections cut mid-stream produced exactly 1 abort each, with 0 "CRITICAL" logs and the server still healthy afterward.

**Why it matters:** this was documented as an open weak point ("no abort on disconnect — tokens burn after tab close"). It's now shipped, and the `req`-vs-`res` gotcha is a genuinely good interview story about a bug that throws no error.

---

## FIXED — Pneuma said "no prior conversation" even when history was saved

**Files:** [server/pneuma/intelligence/llm.js](../../../server/pneuma/intelligence/llm/llm.js), [server/pneuma/memory/conversationHistory.js](../../../server/pneuma/memory/conversationHistory.js)

**What was broken:** Open a conversation with real saved history, ask "what were we talking about?" — Pneuma replies "No prior conversation in this session. This is the start," then produces word-salad when pushed. The exchanges were on disk (verified: `getCurrentExchanges` returned them in isolation), but they never reached the model's prompt.

**Root cause:** the conversation turns sent to Claude (`llm.js`, the `historyMessages` array) were built from `context.conversationHistory` — a value that chains through `threadMemory` → `getThreadMemory()` (`state.js`) → a restore-from-disk step gated on `hasRestoredHistory()` **and** on the in-memory `threadMemory.conversationHistory` being empty. In a long-running server, stale in-memory `threadMemory` (entries without a `sessionId`, kept by the session-scoping filter) made that "empty" check false, so the disk restore was skipped and `context.conversationHistory` stayed empty. Claude got zero turns → "no prior conversation." (In a freshly-imported module the state was clean, so it worked in isolation — which masked the bug.)

**What changed:**
1. The turns are now sourced **directly from the hydrated session on disk** via `getCurrentExchanges(6, ctx.sessionId)` — the on-disk source of truth — instead of the fragile `threadMemory.conversationHistory` chain (kept only as a fallback). The same `getCurrentExchanges` call was already used a few lines above for vector-memory dedup, so it was known to work in the request flow.
2. `getCurrentExchanges` gained a `maxLen` param. It truncated every turn to **200 chars**, which gutted substantive replies mid-sentence (Pneuma literally complained the messages were "truncated"). The prompt's turns now pass **4000**; the lightweight dedup/summary callers keep the cheap 200 default.

**Verified:** after the fix, asked to recall the thread, Pneuma correctly named the thinkers (Kastrup, Faggin, Hoffman) and the exact question (syntax→semantics gap) from earlier turns.

**Why it matters:** Pneuma's entire "it continues the thread across sessions" premise depends on this. It was the deepest of the conversation bugs — the data was fine; the wiring from disk to prompt was cut.

---

## FIXED — Conversations fragmented into separate records + history wiped on restart

**Files:** [server/pneuma/memory/conversationHistory.js](../../../server/pneuma/memory/conversationHistory.js), [server/routes/convRoutes.js](../../../server/routes/convRoutes.js), [client/src/components/ChatBox/ChatBox.jsx](../../../client/src/components/ChatBox/ChatBox.jsx)

This was three separate bugs stacked on top of each other, all hitting conversation history. Symptoms the user saw: a long conversation that ran August→September showed up as many tiny separate sidebar entries; opening the "last" conversation showed only the final message with no prior history; and dates showed nonsense ("Sep 3-4" for a one-message chat, or a single date for a conversation that actually spanned weeks).

**Bug 1 — Fragmentation (each continuation forked a NEW record).** The frontend's `conversationId` (used as the session id) took precedence over the server's real id (`ChatBox.jsx`, `outgoingSessionId = conversationId ?? sessionIdRef.current`). New chats made ids with no suffix (`conv-<ts>`), but the server persisted with a suffix (`conv-<ts>-<rand>`, `conversationHistory.js`). They diverged, so the *next* message went to an id the server didn't have and it created a brand-new record. Result: one real conversation split into many 1-message fragments.
**Fix:** on the `done` SSE event, the frontend now ADOPTS the server's real id (`onNewConversation(event.sessionId)` + `setLoadedConversationId`), so every subsequent message continues the same record. Verified: same-session messages land in one conversation, not many.

**Bug 2 — History wiped on server restart (the dangerous one).** `conversationHistory.js` keeps a live in-memory copy of conversations and `saveConversation()` did a blind upsert — `history.conversations[existingIdx] = s.conversation` — REPLACING the on-disk record wholesale. A restart (`restoreRecentSession()`) or any stale/short in-memory session could therefore overwrite a fuller saved conversation with fewer exchanges. A 7-message conversation got clobbered down to 1.
**Fix (fail-safe):** the upsert now UNIONS on-disk + in-memory exchanges (deduped by timestamp+text, sorted chronologically) and keeps the earliest start / latest end. **A save can now only ADD exchanges, never remove them** — a short in-memory copy can never shrink a saved conversation. Verified: restarted the server 3× in a row, a 7-message conversation stayed at 7 every time.

**Bug 3 — Date span drifted.** The sidebar computed dates from `startedAt`/`endedAt`, but `endedAt` gets bumped hours/days past the last real message, producing fake ranges. `convRoutes.js` now derives the span from the REAL first and last exchange timestamps — always the true "started → ended".

**Data recovery:** the user's fragmented conversation was reassembled by merging the split records (in timestamp order) back into one, from backups. No messages were lost — every cleanup/merge step wrote a timestamped backup to `~/.pneuma-backups/` first.

**Why it matters / the lesson:** the root cause across all three is **one piece of data (conversations) living in two places** — an in-memory session copy and the on-disk JSON — with writes that could disagree. The blind upsert let the weaker copy win. The permanent fix is the union-on-save guard (never shrink) plus the frontend id adoption (never fork). The real long-term fix is a single writer (one store both the chat path and the sidebar path go through); the guard makes the current design safe until that consolidation happens.

---

## FIXED — Deleted conversations came back on restart

**Files:** [server/routes/convRoutes.js](../../../server/routes/convRoutes.js), [server/pneuma/memory/conversationHistory.js](../../../server/pneuma/memory/conversationHistory.js)

**What was broken:** You delete a conversation from the sidebar. It disappears. Then on the next message (or a server restart) it comes back.

**The cause — two code files write the same data file.** `conversations.json` is the data (all your saved conversations). Two separate `.js` files write to it:
- `stores/conversations.js` — the data-access module the DELETE endpoint uses. Its `remove()` erases the conversation from `conversations.json`.
- `conversationHistory.js` — the live chat memory. While you talk, it holds conversations in memory, and it rewrites the *whole* `conversations.json` from that memory every time it saves.

DELETE only called `remove()` — it erased the conversation from disk but never told `conversationHistory` to drop its in-memory copy. So the next time `conversationHistory` saved, it rewrote the file from memory (which still had the "deleted" one), and the conversation reappeared. Delete told one writer; the other writer undid it.

**What changed:** the DELETE route now calls `evictSession(id)` right after `remove()`. `evictSession()` (which already existed in `conversationHistory.js`, unused) drops the in-memory copy, so both writers agree the conversation is gone. Also patched `conversationHistory.js` so test sessions (IDs starting `smoke-` or `eval_`) stay in memory only and never get written to disk — test runs can no longer pollute real history.

**Why it matters:** this is the classic "two sources of truth" bug — the same data lived in two places (disk and memory), and a change to one silently got overwritten by the other. The real fix long-term is one writer (every path goes through `stores/conversations.js`; `conversationHistory` stops keeping its own separate copy). The `evictSession` wire is the correct patch until that consolidation happens.

---

## FIXED — Service worker threw "Failed to convert value to 'Response'"

**File:** [client/public/sw.js](../../../client/public/sw.js)

**What was broken:** the browser console showed `Uncaught (in promise) TypeError: Failed to convert value to 'Response'`. (A service worker is a background script the browser runs to handle network requests, e.g. for offline support.) Its `fetch` handler could fall through to `undefined`, and calling `respondWith(undefined)` throws that error.

**What changed:** the fall-through path now returns a real `Response` (`new Response("", { status: 504 })`) so `respondWith()` always gets a valid value.

**Note:** the separate `Invalid argument not valid semver ('' received)` console error comes from the React DevTools browser extension, not this app — it is noise and can be ignored.

---

## FIXED — Conversation history showed as blank/broken

**File:** [server/routes/convRoutes.js](../../../server/routes/convRoutes.js)

**What was broken:** When loading an old conversation, the code looked for a field called `ex.pnuema` (typo — letters swapped) instead of the real field name `ex.pneuma`. Since that field never existed, every past AI reply came back as `undefined`, so the chat history rendered empty or broken.

**What changed:** Fixed the typo (`pnuema` → `pneuma`). Also fixed a broken regex right next to it — `/^"|"$'/g` had a stray `'` character in it that stopped it from correctly stripping leading/trailing quote marks off messages.

**Why it matters:** This is why old conversations looked empty. Verified by pulling a real conversation from the server directly (`curl`, a command-line tool for making HTTP requests) and confirming all 12 messages came back with real text.

---

## OPEN — New messages can silently start a brand-new conversation instead of continuing the one you're looking at

**File:** [client/src/components/ChatBox/ChatBox.jsx](../../../client/src/components/ChatBox/ChatBox.jsx)

**What's broken:** The chat screen keeps track of which conversation you're in using a variable called `sessionIdRef` (a "ref" in React is a value that persists across re-renders without causing the screen to redraw). The bug: `sessionIdRef` only ever gets set when the server sends a live SSE (Server-Sent Events — a way the server streams text back to the browser bit by bit) event during an active chat. It's never set when you _open_ an existing conversation from the sidebar.

So: you open an old conversation, its messages show up fine, but `sessionIdRef` is still empty. You send a new message. The empty `sessionIdRef` gets sent to the server as `sessionId`. The server (see `server/index.js`, the line `const sessionId = clientSessionId ?? randomUUID()`) sees "no session ID" and starts a **brand new conversation** instead of continuing the old one.

**Confirmed by:** a real server log showing two separate "new session started" lines about 2 minutes apart, each conversation ending up with only 1 exchange saved — this is the actual cause behind "conversations only have one line."

**Not yet fixed.** The fix is straightforward: when a past conversation is loaded, `sessionIdRef.current` needs to be set to that conversation's ID at load time, not left to wait for the next SSE event.

---

## FIXED — Pneuma's answers leaned on the same "on one hand / on the other hand" contrast pattern constantly

**File:** [server/pneuma/intelligence/llm.js](../../../server/pneuma/intelligence/llm/llm.js)

**What was broken:** The system prompt (the instructions sent to the AI model before every response) had a section that fires whenever the user's message scores above a "paradox" threshold — basically, whenever the question involves a real tension or dilemma. That section didn't just ask the AI to sit with the tension — it **taught it a fixed template** to do so: "1. Name the tension: 'On one hand... on the other hand...' 2. Sit in the tension: 'Both of those feel true.'" and then gave a worked example ending in the literal sentence "Both of those are true." The AI was, correctly, doing exactly what it was told — that instruction block was the actual root cause of the repetitive contrast phrasing.

**What changed:** Kept the underlying rule (don't collapse a real paradox into a clean answer), but removed the literal scripted phrases and replaced them with an explicit ban: "on one hand / on the other hand," "It's not X — it's Y," and "Both of those are true" are now listed as banned filler, with instructions to show the tension through specific, concrete detail instead of a contrast connective.

**Why it matters:** This was the single biggest, most literal cause of the repetitive phrasing — the model wasn't improvising a tic, it was following an instruction.

---

## FIXED — A whole system of archetype-specific word choice existed but was never actually used

**Files:** [server/pneuma/intelligence/llm.js](../../../server/pneuma/intelligence/llm/llm.js), [server/pneuma/archetypes/archetypePromptData.js](../../../server/pneuma/archetypes/archetypePromptData.js)

**What was broken:** `archetypePromptData.js` defines `ARCHETYPE_INTEGRATION` — real per-archetype data like a `cognitiveOp` (a specific thinking move for that archetype) and a `vocabularyBank` (a list of words that fit that archetype's voice, e.g. the warrior-sage archetype has `["cut","strike","edge","one","clear","direct",...]`). This was imported into `llm.js` but a search across the whole file for where it gets _read_ turned up nothing — it was imported and never used. That's a big reason different archetypes could end up sounding the same: their actual distinct vocabulary was sitting in a file, unused.

**What changed:** Added a new function, `getArchetypeVoiceBank()`, that reads this data for whichever archetypes are active in a given conversation and injects it into the system prompt as a "LEXICON" block — framed the same way as an existing, working pattern in this file (the `VOCABULARY REGISTER` block) as "a pool to draw from, not a checklist," so it nudges word choice without forcing every word into the response.

**Why it matters:** Gives the model real, specific vocabulary to draw from per archetype instead of relying on generic "philosophical" phrasing every time.

---

## FIXED — Added an explicit rule against the "It's not X — it's Y" phrasing

**File:** [server/pneuma/intelligence/systemIdentity.js](../../../server/pneuma/intelligence/prompt/systemIdentity.js)

**What changed:** This file already had a list of banned filler phrases (like "Great question," "As an AI, I..."). Added one more line explicitly banning "It's not X — it's Y" and "On one hand... on the other hand..." as a default move, with a note to show tension through what's actually specific to each side instead of a contrast connective gluing two clauses together.

**Why it matters:** Backs up the paradox-block fix above with a rule that applies everywhere, not just in paradox situations.

---

## FIXED — Personality layer was gluing the same fixed sentence onto fresh AI output every time

**File:** [server/pneuma/personality/personality.js](../../../server/pneuma/personality/personality.js)

**What was broken:** This file has small helper functions (`reflectMythic`, `reflectEmotional`, `reflectShadow`, `reflectSymbolic`) that take a fresh, unique insight generated by the AI for that specific message and wrap it in a **fixed sentence template**, every single time, regardless of what the insight actually was. Examples of what got glued on, no matter the topic:

- `"...has been named before, by others standing where you stand now."`
- `"${emotionalRead}. That's not nothing."`
- `"The part of you that knows: ${insight}"`
- `"...isn't just an idea — it's an image trying to take shape."`

So even when the AI said something genuinely new, it always came out wearing the same wrapper sentence — that's a second, separate cause of things sounding repetitive, independent of the paradox-block issue above.

**What changed:** When the AI provides real content for these fields, that content now gets used directly, as-is — no fixed sentence glued around it. The old fixed phrasing is kept **only** as a fallback for when there's no AI content at all (e.g. no API key configured, or the call failed) — a legitimate use of a fallback, since something reasonable is still better than nothing in that case.

**Why it matters:** This function group runs on almost every response depending on tone, so this fix likely has a bigger day-to-day impact than the paradox-block fix.

---

## FIXED (not yet verified) — Bumped temperature on two generation calls

**File:** [server/pneuma/intelligence/llm.js](../../../server/pneuma/intelligence/llm/llm.js)

**What changed:** "Temperature" is a setting that controls how random/creative vs. predictable a model's output is. Anthropic's API (the AI provider used here) only accepts a value between 0 and 1 — there's no way to go "higher" than 1. Two calls in this file (a buffered/non-streaming path used by the `/voice` route, and its retry-after-a-bad-eval path) were set to `0.8`. Bumped both to `0.98` — close to the real ceiling without sitting exactly on it.

**What did NOT change:** The main `/chat` path (the one actually used in normal conversation) was already set to `1.0` — the maximum the API allows. There was no way to push this one any higher; changing it to `0.98` would have actually made it _less_ random, the opposite of the goal.

**Why it matters:** Small, safe increase in variety for the paths where there was real room to move. Not yet tested against real output.

---

## OPEN — No fallback if a conversation fails to load

**Status:** `PROPOSED` — discussed, not implemented, no code written yet.

**Idea:** If a conversation fails to load or renders broken (like the `pnuema` typo bug above did), the app currently has no error boundary (a React feature that catches a crash in a component and shows a fallback UI instead of a blank white screen) anywhere. A safety net was proposed: catch the failure, show a fallback message with a short private marker only the account owner would recognize — so it's obvious at a glance that something broke vs. mistaking it for a real empty conversation.

---

## PROPOSED — Pneuma has no way to notice it's repeating itself

**Status:** idea only, not started.

**Context:** `server/pneuma/memory/conversationHistory.js` already has `isRepeatingConcern()`, which detects when the **user** keeps bringing up the same concern across a conversation. There's no equivalent for Pneuma's own output — nothing currently checks "have I said something like this before, recently, across conversations?" Building that would be a bigger feature than the fixes above, not just a bug fix, but it's the natural next step if repetitive phrasing keeps showing up after the fixes in this doc.

---

## FIXED — Synthesis instructions repeated the same reflex phrasing

**File:** [server/pneuma/intelligence/synthesisEngine.js](../../../server/pneuma/intelligence/selection/synthesisEngine.js)

**What changed:** Two small instruction lines told the AI what a good "synthesis" (the merged insight it produces when two archetypes collide) should feel like, using the phrase "not just 'both are true' but a new lens..." — the same reflex negate-then-affirm shape as everything else in this doc. Reworded both to state the goal directly (a new lens; a real synthesis) without the leftover "not just X" scaffolding.

**Why it matters:** Small, but this text feeds directly into every collision/synthesis response, so it's one more place modeling the tic to clean out.

---

## DECISION — Went looking for every instance of this pattern across the codebase, found far more than expected, and chose NOT to rewrite most of it

**Files checked:** [server/pneuma/archetypes/archetypes.js](../../../server/pneuma/archetypes/archetypes.js), [server/pneuma/intelligence/thinkerDeep.js](../../../server/pneuma/intelligence/retrieval/thinkerDeep.js), [server/pneuma/personality/personality.js](../../../server/pneuma/personality/personality.js), [server/pneuma/personality/vocabularyExpansion.js](../../../server/pneuma/personality/vocabularyExpansion.js)

**What was found:** A search across the codebase for the "Not X. Y." / "That's not X — it's Y" pattern turned up **hundreds** of matches, not a handful. But they split into two very different categories, and only one of them is actually a bug:

1. **Archetype quote/essence banks** (`archetypes.js`, `thinkerDeep.js`) — these are one-line "sayings" attributed to specific real thinkers (Aurelius, Watts, Rumi, etc.), meant to capture how *that specific philosopher* actually talks. Several of these philosophers genuinely write in paradox and contrast as their real style — that's not a generic AI tic there, that's accurate to the source. Rewriting these would mean guessing which lines are "authentic to this thinker" vs. "just filler," which is a subjective, one-by-one editorial call, not a quick pass — and arguably not a bug at all.

2. **Personality flavor-line pools** (`personality.js`, `vocabularyExpansion.js`) — these are large, hand-written banks of one-liner phrases (`pool = [...]` arrays), where the code picks one at random and inserts it directly into Pneuma's reply, word for word. This is a **much bigger content library than expected** — likely 150+ short aphorisms across both files, and a large share use this same negate-then-affirm shape by design (e.g. `"Memory edits itself every time you look. That's not a flaw."`, `"That's not small talk. That's big talk wearing a casual outfit."`).

**Decision:** did not rewrite category 2. Doing so properly means hand-editing well over a hundred individually-written lines across two files — that's a full rewrite of Pneuma's personality content, not a bug fix, and it risks flattening content that may have been deliberately written this way. That's a call for you to make on purpose, not something to do as a side effect of chasing a phrasing tic.

**What this means practically:** the fixes made elsewhere in this doc (the system prompt rules, the `systemIdentity.js` voice paragraph, the paradox block, `synthesisEngine.js` above) all target the AI's *own generated* text — the actual thinking/writing it does per message. These personality pools are different: fixed, pre-written lines inserted as-is. If "not X, it's Y" phrasing keeps showing up after everything else in this doc, this file bank is the most likely remaining source — worth a dedicated pass if that turns out to be true, not a rushed one tonight.

---

## FIXED — Real Pneuma output caught using the "quiet" version of the contrast tic, rule generalized

**File:** [server/pneuma/intelligence/systemIdentity.js](../../../server/pneuma/intelligence/prompt/systemIdentity.js)

**What was found:** A real Pneuma response (not a hypothetical), generated while testing the lattice/consciousness topic from the stretch-goal note above, used the exact pattern this whole doc has been chasing — just without the word "not":

> "The lattice doesn't hold the frequency. The lattice *is* frozen frequency."
>
> "The structure isn't solid. It's a frequency that agreed to stay still long enough to be called matter."

**Why the earlier fix didn't catch this:** The rule added earlier in this doc only banned the literal phrase "It's not X — it's Y." This is the same move wearing a different sentence shape: "X doesn't do A. X IS B." Same deny-then-reveal structure, different words — so the old rule didn't recognize it as the same thing.

**What changed:** Rewrote the rule in `systemIdentity.js` to name the *abstract shape* once (deny a claim nobody made, then reveal the real one) instead of banning one exact sentence. Also added a line making explicit that this tic shows up in technical/physical explanations (silicon, atoms, mechanism) just as often as emotional ones — the earlier fix read as "this applies to feelings and paradoxes," which is likely why it didn't fire on a physics explanation.

**Why it matters:** A rule that bans one exact sentence only ever catches that one sentence again. A rule that names the underlying shape catches every reworded version of it, on any topic. Not yet re-tested against a live response — next step is sending a similar physics/consciousness prompt and checking whether the shape still shows up.

---

## OPEN — Generalized rule reduces the contrast tic but does not eliminate it

**File:** [server/pneuma/intelligence/systemIdentity.js](../../../server/pneuma/intelligence/prompt/systemIdentity.js)

**What was tested:** Sent a live prompt ("what makes a neuron different from a wire, at the physical level") to the running server after the rule generalization above, specifically picking a technical/mechanism topic since that's where the rule had just failed.

**Result:** Mostly worked. Almost the entire response stated real, specific differences directly (e.g. "A wire obeys physics passively. A neuron obeys physics while simultaneously representing itself") — no scaffolded negation. But one instance of the exact banned shape still slipped through, near the end of a long response:

> "The relationship between the notation and the feeling isn't production. It's something else we don't have a clean word for yet."

**What this means:** A single prompt rule — even a generalized, well-exemplified one — lowers the rate of this tic but doesn't fully suppress it. This is likely a genuine default of the underlying model for exactly this kind of "two things relate in a way that resists simple description" moment, not something one more sentence in the system prompt will fully close. Worth treating as "reduced from constant to occasional," not "fixed," when reporting status.

**Not yet decided:** whether to chase the remaining occurrences further (diminishing returns on prompt-engineering a single phrasing tic) or accept "occasional, not constant" as good enough and move on to other work.
