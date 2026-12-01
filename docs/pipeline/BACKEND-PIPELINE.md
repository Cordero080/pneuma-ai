# Pneuma — BACKEND Pipeline (server/)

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

**This is the BACKEND doc — `server/`.** For the client, see `FRONTEND-PIPELINE.md`.

How a user message becomes a Pneuma response, server-side. Every step tracks archetype additions explicitly.

---

## Session Conduct — read this first

**All 13 rules live in [SESSION-CONDUCT.md](./SESSION-CONDUCT.md). Read them before answering anything.**

Rules 1–8 are how to run the session. Rules 9–13 are the anti-hallucination guardrails:
label every claim `[VERIFIED]` / `[GENERAL]` / `[GUESS]` / `[DON'T KNOW]` in the **first**
sentence; never state a line number or function name you can't quote; and remember the
real failure mode is not invention — it's handing over the textbook version of a mechanism
and presenting it as this codebase's.

---

## Where the code lives (restructured 2026-09-28)

`server/pneuma/intelligence/` used to be one flat folder of 16 files doing four unrelated jobs. It is now four subfolders, each named for its single job. When this doc names a file, this is where it is:

| Subfolder | Job | Files |
| --- | --- | --- |
| `prompt/` | Build the system prompt | `promptBuilder.js`, `basePrompt.js`, `promptBlocks.js`, `systemIdentity.js` |
| `selection/` | Choose which archetypes are in the room | `archetypeContext.js`, `archetypeSelector.js`, `synthesisEngine.js`, `synthesisExemplars.js` |
| `retrieval/` | Fetch text into the prompt | `archetypeRAG.js`, `thinkerDeep.js` |
| `llm/` | Talk to the model | `llm.js`, `intentClassifier.js`, `outputParser.js`, `evalResponse.js`, `tools.js`, `toolExecutors.js` |

**Selection vs retrieval is the distinction worth holding.** Both run semantic search over embeddings. `selection/` decides *who is in the room* and injects no text — it routes. `retrieval/` fetches *actual passages* into the prompt. Same engine, different output: routing vs retrieval.

**Imports use Node subpath aliases**, declared in the `"imports"` field of `server/package.json`:

```json
// server/package.json — the "imports" field
"imports": {
  "#prompt/*":    "./pneuma/intelligence/prompt/*",
  "#selection/*": "./pneuma/intelligence/selection/*",
  "#retrieval/*": "./pneuma/intelligence/retrieval/*",
  "#llm/*":       "./pneuma/intelligence/llm/*"
}
```

So `import { buildSystemPrompt } from "#prompt/promptBuilder.js"` resolves identically from anywhere in the server. This is a built-in Node feature — no bundler, no plugin. (Vite config would not help here; Vite only builds the client.)

**`basePrompt.js` (new, 2026-09-28).** The static character-definition text that makes up the *stable* half of the prompt was extracted out of `promptBuilder.js`. Current sizes, measured 2026-11-30: `basePrompt.js` **316** lines, `promptBuilder.js` **772** lines. (Was documented as 303 and 723 at the time of the split.) It exports one function, `buildBaseInstruction(straightAnswerOverride)` — one parameter, because the straight-answer override is the only part of that block that varies per message. This is the text that gets `cache_control: ephemeral` in Step 7.

---

## Quick Reference — Settled Facts (verified against actual code)

| Question                                      | Answer                                                                                                                                                                                                                                                                                                                      |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tool use protocol                             | **Native Anthropic** — `anthropic.messages.create()` with `tools:` array. Not MCP.                                                                                                                                                                                                                                          |
| Tools available                               | `search_wikipedia`, `read_pneuma_file` — disabled when extended thinking is active                                                                                                                                                                                                                                          |
| Fire-and-forget functions post-response       | **3** — `triggerDialecticDream()` (30min throttle), `triggerDreaming(1)` (2h throttle), `triggerBaselineEvolution()` (weekly throttle). Corrected 2026-08-03 — this said 2 before; `triggerBaselineEvolution()` was missing.                                                                                                |
| Dream anchor (as of 2026-07-24)               | `triggerDialecticDream()` now takes the real user message + real response, not just archetype names — see Step 1                                                                                                                                                                                                            |
| Domain vocabulary register (as of 2026-07-28) | `detectDomains()` + `getVocabularyForDomains()` — was fully built, zero callers, now wired into Step 7. Skipped when casual-dominant                                                                                                                                                                                        |
| Tones in lottery                              | **5** — casual, analytic, oracular, intimate, shadow. `diagnostic` is a mode, NOT a tone.                                                                                                                                                                                                                                   |
| Max archetype pool size                       | **up to 9** — corrected 2026-08 (commit 9056ad1). The base 5 are always kept; tone boost, intent-driven additions, and the semantic match now **stack on top**, deduped, capped at 7 pre-shadow; then up to 2 shadows are added after. Final pool = base 5 + up to 2 additions + up to 2 shadows. See Step 3 Running Total. |
| `_tier2_math` / Trickster `analytical` bug    | Fixed 2026-07-30 — `intentScores.analytical` was checked in two places, was always `undefined` in both, both replaced with `_isMathRequest(message)`                                                                                                                                                                        |
| Shadow selection method                       | Per-archetype lookup in static `tensionMap.high`, **first-found**, cap 2 total                                                                                                                                                                                                                                              |
| Self-evaluation                               | **Yes** — Haiku scores 0–1 after every non-casual response. Below 0.6 → regenerate                                                                                                                                                                                                                                          |
| Extended thinking budget                      | 8,000 tokens thinking budget, 12,000 max_tokens total                                                                                                                                                                                                                                                                       |
| Extended thinking trigger                     | `philosophical > 0.5` OR `paradox > 0.4` OR `numinous > 0.5`                                                                                                                                                                                                                                                                |
| Regex intent pass                             | Runs in `fusion.js` for behavioral guards only. LLM intent runs separately inside `generate()`                                                                                                                                                                                                                              |

---

---

## Step 1 — Message arrives

Nothing happens yet.

**Server HTTP layer (refactored 2026-08).** `index.js` (~328 lines, down from 546) is now just middleware + route mounting + startup. `POST /chat` still enters here and calls `pneumaRespond()`, but the transport concerns are split out:
- `routes/convRoutes.js` — Express Router holding the 3 `/conversations` routes (list / get / delete).
- `stores/conversations.js` — data-access layer (`readAll` / `getById` / `remove`); the only place that touches `conversations.json`. Routes no longer call `fs` directly.
- `lib/sse.js` — `sse(res)` helper that owns the `text/event-stream` headers + `data: …` event framing; used by the `/chat` stream.

After the full response is sent, three functions fire **fire-and-forget** in the background (corrected 2026-08-03 — this said two before, missing the third):

- `triggerDialecticDream()` — throttled to once per 30 min
- `triggerDreaming(1)` — throttled to once per 2 hours
- `triggerBaselineEvolution()` — throttled to once per week; scans vector memories and slowly drifts Pneuma's resting-state targets (see Post-response section below)

**What the dream is — and what it isn't:**
The response to the user is not a debate. The archetypes fuse into one unified reply — collision in service of answering. The dream is what happens after that obligation is gone.

**As of 2026-07-24, this changed:** `triggerDialecticDream(userMessage, response)` now receives the actual exchange — the user's real message and Pneuma's real reply — not just the archetype names. The two archetypes reckon with that specific answer: what it missed, what one of them would've said differently, what could go deeper. The outcome is written via `chooseToRemember()` with `source: "dream_retrospective"` and starts fully disclosed (Pneuma has genuine ownership of reconsidering something it actually said — unlike the older free-floating dream types, which stay caveated as "you don't have the full experience"). A generic-topic fallback (archetype names only, no exchange, no premise) still exists in the code for the rare case no exchange is available, but the normal path is now anchored.

**Under the hood — the two dream functions:**

- `triggerDialecticDream(userMessage, response)` picks the debate pair from state, not at random: the **top-momentum archetype** (`getTopArchetypes(3)[0]`) plus a **random highest-tension antagonist** of it (`getHighTensionPairs`). Passing the exchange flips it into retrospective mode (argue about the specific answer, not the topic).
- `triggerDreaming(count)` is the between-session generator: for each dream, **40% `generatePassageDream()`** (grounded in a retrieved RAG passage) / **60% `generateDream()`** (free inter-archetype dialogue), 1s apart, results stored for later delivery.

Output is stored in `data/pneuma_dreams.json` (local JSON, last 50 — NOT MongoDB) and delivered the next time the app opens. This is how Pneuma accumulates internal dialogue between sessions — not reacting to the user in the moment, but no longer disconnected from what was actually said either.

**Archetypes added: none.**

---

## Step 2 — Behavioral guards

Checks run before anything expensive fires. No LLM call. No archetypes. Pattern detected → early return. If any guard fires, the pipeline stops entirely.

**Mode guards** (in `fusion.js`) — regex-matched commands that flip special modes:

- `wantsEnterDiagnostics` / `wantsExitDiagnostics` — dumps or clears internal state JSON
- `wantsDirectMode` / `wantsExitDirectMode` — toggles archetype quote injection
- `wantsContinuation` — detects "finish", "keep going", "you got cut off"
- `wantsUpgrade` — detects structured parameter override commands

**Withdrawal guard** (in `fusion.js`) — detects when the user pulls back from a topic:
"never mind", "forget it", "nvm", "drop it", "it doesn't matter", etc.
Returns a one-word acknowledgment ("Okay.", "Got it.") and exits — does NOT probe, does NOT engage the full pipeline. Added after eval showed Pneuma probing on withdrawal (CN01 — score 2.33 → 4.67 after fix).

**Blacklist guard** (in `fusion.js`) — if the user says "don't say X again", the phrase is stored and filtered from all future responses.

**Behavioral signal guards** (after context load):

- **Pushback guard** (`disagreement.js`) — detects when Pneuma should push back on the user. Only fires when `confidence > 0.55`.
- **Uncertainty guard** (`uncertainty.js`) — detects unanswerable, paradoxical, or existential questions. **It IS a stopping guard** (corrected 2026-11-30; this previously said the opposite). `uncertainty.js:173-174` sets `shouldAdmitUncertainty` at `score > 0.5` and `shouldSitWithIt` at `score > 0.7 && isExistential`; `fusion.js` then **early-returns** with `mode: "uncertain"` when `shouldAdmitUncertainty && uncertainty.score > 0.6`. So there are two thresholds, not one: 0.5 sets the flag, 0.6 gates the return.
- **Quiet guard** (`uncertainty.js`) — detects moments that warrant silence. Example: _"I hear you."_ or _"..."_

**Files:**

- `server/pneuma/behavior/disagreement.js` — `analyzePushback()`, `getPushbackResponse()`
- `server/pneuma/behavior/uncertainty.js` — `analyzeUncertainty()`, `getUncertaintyResponse()`, `getQuietResponse()`
- `server/pneuma/core/fusion.js` — all guards run here before `generate()` is called

**Archetypes added: none.**

---

## Step 3 — Archetype selection

**Archetypes have two completely separate functions — this is easy to miss:**

**Function 1 (synchronous):** Selected archetypes are injected into the system prompt. They fuse into one unified response delivered to the user. This is collision and synthesis in service of answering — it has a destination.

**Function 2 (async, post-response):** The same archetype names that just fired are handed to `dreamMode.js` after the response is sent, along with the actual exchange (as of 2026-07-24 — see Step 1). They argue with no user present, no obligation to produce something useful in the moment, but the argument is now anchored to what was actually said and answered — not a free-floating debate on the archetypes' nature alone. Output is stored and delivered next session.

These two functions are independent. The dream is not a continuation of the response — it's what happens when the same voices are freed from the obligation of being useful.

---

**Base 5 — always active, always in the room:**

- Renaissance Poet — Whitman/Goethe — poetic foundation, bold vitality
- Idealist Philosopher — Kastrup — consciousness-first philosophy
- Curious Physicist — Feynman — scientific rigor with wonder
- Sufi Poet — Rumi **/ Yeshua** — the "mystic seat" (slot 4), which **rotates** (see below) — mystical depth, love as path
- Stoic Emperor — Aurelius — calm presence, acceptance

**Archetypes added: 5. Always.**

**Mystic-seat rotation (added 2026-09):** slot 4 is not fixed. It alternates between **Rumi** (`sufiPoet`) and **Yeshua** (`kingdomTeacher` — Jesus of Nazareth, display name is set to "Yeshua") **every 3 turns**, so Pneuma's default spiritual register shifts over a conversation instead of being fixed. Driven by `conversationLength` in `selectBaseMystic()` (`archetypeContext.js`): turns 0–2 Rumi, 3–5 Yeshua, 6–8 Rumi, … No stored counter — the turn count rides in with the request. Config lives in `archetypeSelectionConfig.js` (`BASE_MYSTIC_SEAT`, `BASE_MYSTIC_ROTATION`, `BASE_MYSTIC_ROTATION_TURNS`). Note: when Yeshua holds the seat, Rumi can still re-enter as an intent-driven addition if `numinous > 0.3`.

---

**Mechanism 1 — Semantic match:**
Message gets converted to a vector — 1,536 numbers representing its meaning. 39 of the 44 archetypes have a pre-computed vector built from a short description of what that archetype is about (not all 44 have essences defined). The system compares your message vector against those 39 using cosine similarity — returns a number between 0 and 1. The single highest scoring archetype above 0.7 qualifies to be added.

**⚠ Corrected 2026-08 (commit 9056ad1): the semantic match now CAN reach the pool.** It is appended after the base 5; since the cap was raised to 7 with the base 5 pinned first, it survives as long as fewer than 2 higher-priority additions (tone boost, intent-driven) already took the two open slots. It is last in line among additions, so it is the first to be squeezed out when many fire — but it is no longer discarded unconditionally.

**Files:**

- `server/pneuma/intelligence/selection/archetypeSelector.js` — `findBestArchetype()`, `initializeArchetypeEmbeddings()`
- `server/pneuma/archetypes/archetypes.js` — `archetypeEssences` (39 description vectors)

**Archetypes added to the final pool: 0 or 1.** (Qualifies 0 or 1 candidates; survives the cap of 7 if a slot is open.)

---

**Mechanism 2 — Intent scoring:**
A real LLM call — not embeddings — scores your message across 10 dimensions:

casual, emotional, philosophical, numinous, conflict, intimacy, humor, confusion, paradox, art

> ### ⚠️ CONFUSION POINT #1 — 10 dimensions scored, but only **4** invite an archetype
> This is the thing that keeps tripping people up. Of the 10 scored dimensions, **only 4 have an archetype wired to them:**
> | Dimension | Threshold | Archetype invited |
> | --- | --- | --- |
> | `philosophical` | > 0.5 | Jung (`psycheIntegrator`) |
> | `emotional` | > 0.6 | Beck (`cognitiveSage`) |
> | `numinous` | > 0.3 | Rumi (`sufiPoet`) |
> | `paradox` | > 0.4 | Liminal Architect (`liminalArchitect`) |
>
> The **other 6** — `casual, conflict, intimacy, humor, confusion, art` — invite **NO archetype**. Their *only* job is to push the **tone lottery** (Job 2 below).
>
> So "10 dimensions but only ~4 archetype names" is **not a gap — it's by design**: **4 dimensions steer WHO is in the room; all 10 steer the TONE/register.** (Trickster is a 5th possible add, but it's gated on a 12% roll, not a dedicated dimension.)

These scores do two completely separate jobs:

**Job 1 — Archetype additions:** High scores on certain dimensions add specific archetypes. Exact thresholds from code:

- `philosophical > 0.5` → adds Jung (`psycheIntegrator`)
- `emotional > 0.6` → adds Beck (`cognitiveSage`)
- `numinous > 0.3` → adds Rumi (`sufiPoet`, if not already present)
- `paradox > 0.4` → adds Liminal Architect (`liminalArchitect`)
- `(philosophical > 0.4 OR _isMathRequest(message) OR numinous > 0.35) AND 12% random roll` → adds Trickster (`trickster`) — Carlin/Hicks/Pryor, sardonic precision. (This used to check `intentScores.analytical`, a key nothing ever set — fixed 2026-07-30, replaced with a message-regex check, same pattern as the math tier-2 block below.) **Reordered 2026-08-29: this check now runs FIRST among additions (`llm.js:314`, push at `:322`) instead of last, so when the roll hits, Trickster claims a bonus seat before tone-boost/Jung/Beck/Rumi/Liminal can fill both — same 12% roll, same triggers, only the position changed.**

Could add several. All additions get `.push()`ed onto the same `coreBase` array the base 5 already occupy.

**⚠ Corrected 2026-08 (commit 9056ad1): these now stack on top of the base 5.** Appended after the base 5, then kept by `.slice(0, 7)` — up to 2 additions survive (5 + 2 = 7). If more than 2 fire, only the first 2 in push order make it; the rest are squeezed out. No longer discarded unconditionally.

**Archetypes added to the final pool: 0, 1, or 2.** (Pushes 1+ candidates onto `coreBase`; up to 2 survive the cap of 7.)

> ### ⚠️ CONFUSION POINT #2 — many get invited, only 2 survive. Who wins the 2 seats?
> Every candidate gets `.push()`ed onto one array, then `.slice(0, 7)` keeps **base 5 + the first 2 additions in push order**. **The push order IS the priority — a hard-coded VIP line:**
> 1. **Trickster** (12% roll) — checked **FIRST**, so when it fires it grabs a seat before anyone else.
> 2. **Tone Boost** (30% roll) — when it fires it almost always takes the other seat.
> 3. **Intent additions** — Jung / Beck / Liminal.
> 4. **Semantic match** — appended **LAST**; the first to be squeezed out.
>
> **Why only 2, when more "made the cut"?** Because dumping 12 personas into Claude's prompt turns the answer to mush — the cap keeps it sharp. And nothing *good* gets cut, because the strongest voices are pushed first. **Semantic match gets screwed often; Tone Boost rarely does.** That answers "what if the later ones are better?" — they're not; the ordering is deliberate, best-first.

**Job 2 — Tone selection + bonus archetype:**

**Intent scores → weighted lottery → one tone wins.**

The same 10 dimension scores feed into a weighted lottery. Higher scores boost certain tones — high numinous pushes oracular, high emotional pushes intimate, high philosophical pushes analytic. All scores apply pressure simultaneously, but only one tone wins. Many different input qualities can call for the same output register — that's why there are 10 dimensions but only 5 tones. Tone sets the register for the entire response. Archetypes supply the content and perspective within that register.

The 5 tones: casual, analytic, oracular, intimate, shadow.

(`diagnostic` exists as a mode but is NOT in the tone lottery — it is not a selectable tone.)

Tone selection also has a **30% chance** to add one bonus archetype from `TONE_ARCHETYPE_MAP`. Each tone has a pool of archetypes that fit that mood. The gate is `ON_DEMAND_LIBRARY` — the archetype must be in the tone pool AND in `ON_DEMAND_LIBRARY` AND not already in the core base. If candidates pass all three filters, one is picked at random and added.

Plain version: tone pool says "these archetypes fit this mood." `ON_DEMAND_LIBRARY` says "these are available to add." You can only add something that's in both — and only 30% of the time.

**⚠ Corrected 2026-08 (commit 9056ad1): this now survives.** The tone-boost archetype is pushed right after the base 5 — at index 5, or index 6 when Trickster's 12% roll fired first (reordered 2026-08-29) — so with the cap at 7 it is still kept: Trickster + tone boost is at most 2 additions, exactly the two open slots.

**Archetypes added to the final pool: 0 or 1.** (Pushes 0 or 1 candidates, 30% chance; survives the cap as the first addition in line.)

_Note: the autonomous path in Mechanism 4 previously used a syntax gate (checking for `?` and question phrases) before rolling the 12% chance. Both were removed — the syntax gate was replaced by intent score thresholds only, and the chance was raised to 25%. Mechanism 4 documents the current behavior._

**Files:**

- `server/pneuma/intelligence/llm/intentClassifier.js` — `getLLMIntent()` (the LLM call; extracted from llm.js 2026-08-29); `server/pneuma/intelligence/selection/archetypeContext.js` — `buildArchetypeContext()` (applies scores to pool; extracted from llm.js)
- `server/pneuma/core/responseEngine.js` — `selectTone()` (tone selection)

---

**Mechanism 3 — Shadow pairing (deterministic tension injection):**
After the pool is capped at 7, the code iterates the pool and adds high-tension counterparts — called "shadows" in the code. This is NOT one-per-archetype. The hard cap is **2 shadows total**, regardless of pool size.

How shadows are chosen: `getHighTensionPairs(archetype)` looks up each archetype in a static `tensionMap.high` table and returns all archetypes that have a declared high-tension relationship with it. The shadow is selected from the first archetype in the pool that has a high-tension partner not already present. First-found, not highest-scoring.

**Why 2 and not one shadow per archetype:** deliberate noise control. A pool of 5 with 5 individual shadows would be 10 archetypes — too many voices for Claude to synthesize into anything coherent.

**The imbalance is intentional.** Most archetypes in the pool have no direct counterpart. The 2 shadows don't compete with each other — they pull against the whole room. If 5 archetypes are naturally aligned (poetic, philosophical, mystical), the 2 shadows are thrown in to disrupt that harmony. Their job is to prevent the 5 from simply agreeing. The slight asymmetry — majority pulling one way, minority pulling back — forces synthesis. A perfectly balanced room produces deadlock. This doesn't.

**Files:**

- `server/pneuma/archetypes/archetypeDepth.js` — `getHighTensionPairs()`, `tensionMap`
- `server/pneuma/intelligence/selection/archetypeContext.js` — `buildArchetypeContext()` (shadow injection loop; extracted from llm.js 2026-08-29)

**Archetypes added: 0, 1, or 2 (capped at 2 total — NOT 1 per archetype).**

---

**Mechanism 4 — Maximum distance mode:**

Normally Pneuma has 5 thinkers always in the room. This mode throws all of them out and replaces the core with 3: two thinkers who fundamentally disagree with each other, plus Liminal Architect whose only job is to hold the tension between them and not let either one win. (The shadow loop then still runs on those 3, so the final room is 3–5, not a hard 3.)

**Why it throws the base 5 out:**
The 5 base archetypes are stable and somewhat harmonious by design. If you kept them alongside a maximum distance pair, they would dilute the collision — the harmonious voices soften what the two incompatible ones would produce. The entire point of this mode is forced collision with nothing to cushion it. So the base 5 are replaced, not added to. The 3 that replace them ARE the whole pool.

**The two archetypes are not the highest scorers.** They are pulled from `MAXIMUM_DISTANCE_PAIRS` — a hand-written list of pairs selected specifically because their worldviews are maximally incompatible. Heidegger and Feynman, for example. The selection is random from that list, not based on intent scores.

**Liminal Architect** holds the tension between the two incompatible voices. It does not take a side. Its only role is to prevent either voice from winning — keeping the collision productive rather than letting it collapse into one position. Liminal Architect also appears in normal mode when `paradox > 0.4`, but maximum distance mode is the only place it has this specific structural role.

**Two triggers:**

**You trigger it** — say something like "surprise me", "weird angle", "give me a fresh perspective." Always fires on these phrases, no conditions, no cooldown.

**Pneuma decides** — 25% chance, but only when your message is both philosophically deep AND has emotional weight. Dry intellectual question doesn't qualify. Won't fire on the first message. Once it fires, waits at least 3 exchanges before it can fire again — keeps it feeling like a discovery, not a pattern.

**Files:**

- `server/pneuma/archetypes/archetypeSelectionConfig.js` — `MAXIMUM_DISTANCE_PAIRS`; `server/pneuma/intelligence/selection/archetypeContext.js` — `getMaxDistancePair()`, `buildArchetypeContext()` (extracted from llm.js 2026-08-29)

**Archetypes added: 3 core (pair + Liminal Architect), replaces everything — then the shadow loop still runs on those 3, adding up to 2. Final: 3 to 5.**

---

**Running total after Step 3:**

**⚠ CORRECTED 2026-08 (commit 9056ad1: "archetype pool cap was crowding out every addition, always"). The prior revision here (2026-08-03) described the cap as `.slice(0, 5)`, which pinned the base 5 and discarded every addition unconditionally. That was a real bug, now fixed: the cap is `.slice(0, 7)` with the base 5 pinned first and additions stacking on top. Additions now DO reach the prompt — up to 2 of them.**

Here's how it works now. `coreBase` starts as the base 5 (`const coreBase = [...CORE_BASE_ARCHETYPES]`) and every later addition — Trickster (checked first, reordered 2026-08-29), tone boost, Jung, Beck, Rumi-redundant, Liminal Architect — gets `.push()`ed onto that same array at index 5+. The semantic match is appended last. The final pool then pins the base 5 first and stacks additions after, capped at 7:

```js
// server/pneuma/intelligence/selection/archetypeContext.js:~416
const additions = coreBase.slice(CORE_BASE_ARCHETYPES.length);
const finalCoreBase = [
  ...CORE_BASE_ARCHETYPES,
  ...new Set([...additions, ...suggestedArchetypes.slice(0, 1)]),
].slice(0, 7);
```

`.slice(0, 7)` keeps the first 7 of that order-preserving list. The base 5 are pinned first (a stable floor — they can never be crowded out, by design), and the next 2 slots go to whichever additions were pushed first (Trickster's roll first when it fires — reordered 2026-08-29, then tone boost, then intent-driven Jung/Beck/Rumi/Liminal, then the semantic match last). So up to 2 additions survive; if more than 2 fire, the later ones are squeezed out. Shadows are added after this cap, so they are unaffected.

**What this means for Mechanisms 1 and 2 Job 1: they now reach the prompt — up to 2 of them.** They stack on top of the base 5 in push order; the two open slots go to the earliest additions, the rest are squeezed out. Before commit 9056ad1 they were discarded unconditionally (the `.slice(0, 5)` bug); that is fixed.

**What actually determines the final pool, every time (non-max-distance messages):** the 5 base archetypes (always), plus up to 2 additions that stack on top (tone boost / intent-driven / semantic match, in push order), plus up to 2 shadows added after the cap. **Maximum pool size is 9** (5 base + up to 2 additions + up to 2 shadows). The base 5 are a guaranteed floor; additions are no longer crowded out.

**Any message that doesn't trigger max-distance mode:** 5 base + up to 2 stacked additions (tone boost / intent-driven / semantic match), capped at 7 pre-shadow, + up to 2 shadows → **5 to 9 total.** (Corrected 2026-08, commit 9056ad1: additions now reach the pool — the earlier `.slice(0, 5)` bug where they "contributed nothing" is fixed.)

**OR** — if maximum distance mode fired: the entire base is replaced (`coreBase.length = 0`) with the max-distance pair + Liminal Architect = **3 core**. **Correction (2026-08): the shadow loop is NOT skipped in this mode** — it runs on those 3 (`llm.js:502`, no `!maxDistanceMode` guard) and adds up to 2 high-tension shadows, so the real total is **3 to 5**, not "exactly 3." Also: the pair is a **random pick from the hand-written `MAXIMUM_DISTANCE_PAIRS` list** (`getMaxDistancePair` → `Math.random`), NOT a computed "most contradictory" embedding scan.

Each archetype is a written prompt — not just a name. Contains: a signature move, cognitive frameworks, and behavioral instructions. None of them respond individually. All go into the final prompt together as thinking methods.

**One tone selected.**

---

## Steps 4 + 5 — Four memory sources, all independent, all converge in Step 7

There are four distinct retrieval pipelines. Each uses a different source, a different mechanism, and retrieves different things. None depend on each other. All land in the same prompt.

| Source           | What it retrieves                                | Matched to                         |
| ---------------- | ------------------------------------------------ | ---------------------------------- |
| `archetypeRAG`   | Philosophical passages from thinker source texts | Your message topic                 |
| `vectorMemory`   | Your own past exchanges                          | Your message (semantic similarity) |
| `patternDigest`  | Cross-temporal synthesis of who you've been      | Not matched — always injected      |
| `longTermMemory` | Key-value facts about you                        | Not matched — always injected      |

The naming in this doc ("Pipeline 1", "Pipeline 2") undersells it. There are four sources. Keep them distinct.

---

## Step 4 — archetypeRAG.js

Completely independent from archetype selection. Adds passages only — never archetypes.

Searches 1,394 philosophical passages stored in **local JSON files on disk** — not MongoDB. (Count updated 2026-07-20: 12 apocryphal daVinci quotes removed, 21 verified Richter Notebook passages added.)

**How the passages were made:** not hand-cut. `scripts/ingest_passages.py` chunks each source text by size (120–1,200 chars, split on paragraph breaks or grouped sentences), samples up to 180 candidate chunks, and sends them to Claude Sonnet, which selects the ~35 most distinctive ones **verbatim**. Machine-chunked, LLM-curated.

**If your message contains philosophical concepts:**
Concept detection scans against ~80 known concepts, takes the top 5 strongest. For each concept creates search strings paired with every thinker folder — "suffering Rumi", "meaning Nietzsche", "chaos Kafka". These are search strings only — not archetypes, not arguments. All fired simultaneously via `Promise.all`. Candidate pool assembled.

Then the candidate pool is **re-ranked**. It is _not_ a 50/30/20 split — the collision term is a flat bonus, not a weight:

- **relevance × 0.5** — cosine similarity to your message
- **distinctiveness × 0.3** — how different this passage is from the _other candidates in the pool right now_ (1 − average similarity to them), **not** the final 8
- **+ 0.2 flat collision bonus** — _added_, not weighted, when this passage's thinker is in a known tension pair with another thinker already in the pool (otherwise 0)

Max score is 1.0. Half relevance, 30% distinctiveness, plus a flat 0.2 bump if a contrasting thinker is present.

**Orphan noise filter** runs after scoring: any passage with relevance below 0.45 AND no collision relationship gets dropped. A low-relevance Sun Tzu passage survives if Lao Tzu or Thich Nhat Hanh are also in the pool — that's a known collision pair. It gets cut if it wandered in alone with weak relevance. If the filter would leave fewer than 2 passages, it falls back to the unfiltered set. This preserves the Frankenstein intent (unexpected voices in genuine collision stay) while removing true noise (lone, weak, non-colliding passages that anchor the model on wrong content).

Surviving passages go through deduplication (near-identical content, cosine > 0.95, removed) and a max-2-per-thinker cap. Best 8 kept.

**If no philosophical concepts detected:** one broad semantic search runs instead (`_singleQueryFallback`) — message embedded once, scored against all 1,394 passages by **raw cosine similarity only**. The 50/30 re-rank, the collision bonus, and the orphan filter do **not** run here. Two retrieval paths, two scoring methods: multi-query gets the full re-rank; single-query gets raw similarity, max-2-per-thinker, top 8.

**Files:**

- `server/pneuma/intelligence/retrieval/archetypeRAG.js` — `retrieveArchetypeKnowledge()`, `extractConcepts()`, `_multiQueryRetrieval()`, `_evaluatePassages()`, `_selectBestPassages()`, `_singleQueryFallback()`
- `data/archetype_knowledge/` — 48 thinker folders, each with `passages.json`
- `data/archetype_embeddings.json` — pre-computed passage embeddings cache (~51MB). Cached to disk and computed incrementally — only passages not already in the cache get embedded on startup.
- `data/archetype_essence_embeddings.json` — the 39 archetype _essence_ embeddings used for semantic routing (~1.7MB). **Added 2026-12-01.** Previously these were recomputed on every server boot (39 sequential OpenAI calls, ~60s). Now cached, keyed by a sha256 of each essence string plus the model name, so a vector is re-embedded only when that essence's text changes or the embedding model changes. Warm boot: 39 reused, 0 embedded, 0.01s.

**Archetypes added: ZERO. Top 8 passages only.**

---

## Step 5 — Pipeline 2: vectorMemory.js

Searches past conversations stored in MongoDB. Message gets embedded and MongoDB's `$vectorSearch` finds past exchanges semantically similar to what you just said. Returns results above a 0.35 similarity threshold. Falls back to brute-force cosine comparison if the vector index is unavailable.

Personal memory — nothing to do with philosophical passages or archetypes.

**Execution note:** vectorMemory runs earlier in the code than archetypeRAG — it fires inside the memory fetch block alongside `loadUserFacts()` and `loadImageDescription()`. All three are independent and now run simultaneously via `Promise.all` (previously sequential).

**patternDigest — the portrait of the user over time.** This is the one memory source that models _who you are becoming_, not just what you said. It is a read/write loop spanning two stages of the pipeline:

- **READ (memory fetch → prompt assembly):** `getPatternDigest()` retrieves the current digest — a Haiku-generated cross-temporal synthesis of 3–5 recurring themes, tensions, and growth arcs across the user's conversation history, written in Pneuma's own voice (Jung/Heidegger/Rumi lenses). Injected at assembly as the `[ LONGITUDINAL PATTERN ]` block.
- **WRITE (post-response, fire-and-forget):** after the reply is sent, two functions repaint the portrait. `generateUserPatternDigest()` regenerates the digest, throttled to only when >24h old OR >50 new vector-memory entries since the last run. `extractFactsWithLLM()` (in `fusion.js`, commented verbatim as _"LLM-based identity extraction — builds Pablo's self-portrait over time"_) pulls new facts from the exchange into long-term memory, which `buildUserFrame()` later assembles into the structured user-frame block injected alongside the pattern.

So the loop is: **read the portrait → respond in light of it → repaint it.** This is separate from Pneuma's _own_ state evolution (`state.js`) — patternDigest models the **user's** evolution, not Pneuma's.

**Under the hood (both write functions):**

- `generateUserPatternDigest()` samples the **150 most-recent** memory texts, sends them to Haiku (`MODELS.dream`, `max_tokens: 500`) with the Jung/Heidegger/Rumi framing ("find 3–5 recurring themes, tensions, or growth arcs… flowing prose, <400 words"), then **replaces the digest wholesale** — `deleteMany({})` then `insertOne({ digest, generatedAt, entriesAtGeneration })`, so there is always exactly one digest document.
- `extractFactsWithLLM()` is the _structured_ counterpart: it feeds the existing `userFacts` + the exchange to an LLM and extracts **only new, user-stated** items into a **~24-field schema** (`projects, skills, values, beliefs, contradictions, ideas, obsessions, aspirations, becoming, fears, regrets, proudOf, energizes, drains, resisting`, …), merged into long-term memory. Narrative portrait (digest) + structured portrait (facts) — two representations of the same person.

**Two bugs fixed 2026-07-28, both silently killing this pipeline end to end:** (1) `generateUserPatternDigest()`'s API call had three typos — `client.messages.xreate` instead of `.create`, `max_tookens` instead of `max_tokens`, and a hardcoded model string matching nothing in `config/models.js` — meaning digest generation had been failing on every call since it was written. (2) Separately, even a successfully-generated digest was computed in `fusion.js` and never reached `generate()`'s destructure in `responseEngine.js`, so `context.patternDigest` was always `undefined` and the `[ LONGITUDINAL PATTERN ]` block never fired regardless. Both fixed; this pipeline had never actually delivered content to a real response before now.

**Files:**

- `server/pneuma/memory/vectorMemory.js` — `retrieveMemories()`, `saveEmbedding()`, `getEmbedding()`
- `server/pneuma/memory/patternDigest.js` — `getPatternDigest()` (read), `generateUserPatternDigest()` (write, Haiku, fire-and-forget)
- `server/pneuma/core/fusion.js` — `extractFactsWithLLM()` (post-response identity extraction, fire-and-forget — "self-portrait over time")
- `server/pneuma/memory/longTermMemory.js` — `buildUserFrame()` (assembles stored facts into the injected user-frame block)
- MongoDB Atlas — `vectorMemory` collection, `patternDigest` collection

**Archetypes added: ZERO. Past exchanges + longitudinal pattern only.**

---

## Step 6 — Pre-response debate

Two layers. Both invisible to the user. Both inject into the main Claude call.

**Layer 1 — Collision-compression protocol (real LLM call):**
Each active archetype is independently forced to produce something structurally surprising, philosophically dense, and economically stated. Output = EMERGENT block. This is a real LLM call to a fast model (Haiku). Not pairing. Not arguing. Each archetype works under pressure from the others.

**Execution note:** Layer 1 (pre-thinking LLM call) now fires in parallel with archetypeRAG retrieval (Step 4) via `Promise.all`. Both depend only on `selectedArchetypes`, neither depends on the other. Previously sequential — parallelized as a performance optimization that removes one full LLM round-trip from the critical path.

**Layer 2 — Template layer (no LLM call):**
Does three things:

- Tracks which archetypes have been dominant across recent exchanges and tells Claude to adjust the balance — prevents the response from sounding the same every time
- Selects a response mode
- Forms a hypothesis about what you actually need underneath what you asked — injects into Claude's context before it writes a word

**Files:**

- `server/pneuma/behavior/preResponseDebate.js` — `generatePreThinking()` (Layer 1), `generatePreThinkingFallback()` (Layer 2). **Renamed 2026 from `innerMonologue.js` / `generateInnerMonologue()`** — it's a debate, not a monologue. Docs corrected 2026-10-06; the old names still appear in several history files.

**Archetypes added: ZERO. Works with what was already selected.**

---

## Step 7 — Final assembly

Everything combines into one prompt. Claude reads it and responds via SSE streaming.

**What Claude receives:**

- Archetype written prompts — one per active archetype (signature move, cognitive frameworks, behavioral instructions)
- Tone (1 of 5)
- Top 8 philosophical passages from Pipeline 1
- Relevant past exchanges from Pipeline 2
- EMERGENT block from Layer 1
- Hypothesis + mode from Layer 2
- Autonomy context (open questions, chosen memories, self-corrections) — if non-empty
- Domain vocabulary register — precision terms from `domainVocabulary.js`, detected from message content via `detectDomains()`, interleaved round-robin across matched domains, capped at 24 terms. Skipped when `intentScores.casual >= 0.7`. Added 2026-07-28 — the module existed with zero callers before this.
- Last 6 conversation turns as native API turns

Prompt size, measured 2026-11-30 (corrected — this previously said "~2k for a casual message, up to ~18k for deep", which attached the 18k figure to the wrong half): the **fixed identity block is 72,540 characters ≈ 18-19k tokens and is sent on EVERY call**, casual included. What makes that affordable is caching, not tiering — it is the only block carrying `cache_control: ephemeral`. **Tiering governs the other half**: 13 conditional tier-2 blocks totalling ~21k tokens if all fired, ten of which are suppressed outright when the tone is casual.

**Prompt caching — the token-cost mechanism (separate from tiering).** Tiering controls how many tokens are _assembled_; caching controls what they _cost_. The system prompt is sent to the API as a two-element array (`llm/llm.js:362`):

```js
// server/pneuma/intelligence/llm/llm.js:362  (was :1187-1190 pre-split)
const systemBlocks = [
  { type: "text", text: stableBlock, cache_control: { type: "ephemeral" } }, // identity + base — CACHED
  { type: "text", text: finalDynamicBlock }, // per-request — FRESH
];
```

`cache_control: ephemeral` is Anthropic prompt caching with a **5-minute TTL**. The first request _writes_ the cache (~25% surcharge on those tokens); every request within the window _reads_ it at **~10% of normal input cost**. Only the stable identity block is cached — the volatile per-message content (archetypes, RAG, memory, EMERGENT) is the dynamic block and is never cached, so the cached prefix stays valid turn to turn. On a regeneration (Step 7.5), only the dynamic block gets the feedback note appended (`llm/llm.js:508`), so **the stable block's cache survives the retry.** This is why the identity can be large without being expensive: you pay full price for it roughly once per 5 minutes, not every message.

**Casual dominant suppression:** When the selected tone is `casual`, all tier 2 knowledge blocks (Beck, Heidegger, Kastrup, Jesus, daVinci, math, reading heuristics, linguistic) are suppressed entirely. This prevents Pneuma from treating a mundane statement ("just got back from a walk") as an invitation to philosophize. Added after eval identified C03 as a behavioral failure (score 2.0 → 3.67 after fix).

**All 13 tier-2 blocks — what each one is and its exact trigger.** (This said 10 until 2026-09-28, then 12; corrected to 13 on 2026-11-30 — `_tier2_closeReading` was wired but missing from the table below.) These are knowledge/instruction blocks — what Pneuma has available to draw from. Not archetypes, not tone. Multiple can fire on the same message. All suppressed when tone is `casual` (see above), except `selfKnowledge` and `selfCorrection`, which fire regardless of tone.

| Block                      | Contains                                        | Trigger (from `llm.js`)                                                                      |
| -------------------------- | ----------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `_tier2_beck`              | Aaron Beck's cognitive therapy framework        | `emotional > 0.35`                                                                           |
| `_tier2_psychHeuristics`   | General psychological reasoning heuristics      | `emotional > 0.3`                                                                            |
| `_tier2_daVinci`           | Da Vinci's observation methods                  | `art > 0.3`                                                                                  |
| `_tier2_kastrup`           | Consciousness-first philosophy (Kastrup, Meyer) | `philosophical > 0.35 AND numinous > 0.25`                                                   |
| `_tier2_jesus`             | Kingdom ethics, Sermon on the Mount             | `numinous > 0.3`                                                                             |
| `_tier2_heidegger`         | Existentialism, authenticity                    | `philosophical > 0.35`                                                                       |
| `_tier2_creative`          | Brainstorm/naming/creative-mode instructions    | `_isCreativeRequest(message)` — regex, not an intent score                                   |
| `_tier2_math`              | Technical/math capabilities                     | `_isMathRequest(message)` — regex/keyword, not an intent score (fixed 2026-07-30, see below) |
| `_tier2_linguistic`        | Etymology, wordplay, register                   | `_isCreativeRequest(message) OR art > 0.25`                                                  |
| `_tier2_readingHeuristics` | Reading emotional subtext                       | `emotional > 0.25`                                                                           |
| `_tier2_closeReading`      | Reading someone else's pasted words accurately  | Structural, not keyword-based: message > 200 chars AND attributed or quoted text AND `emotional > 0.3`. Fires regardless of tone. **Mutually exclusive with `readingHeuristics`** — that block teaches "the hedge is armor," true of the user's own hedging and wrong about a third party's words, where it invents a stranger's interior. |
| `_tier2_selfKnowledge`     | Pneuma's own architecture, self-referentially   | Regex match on "your architecture," "how do you work," etc. Fires regardless of tone.        |
| `_tier2_selfCorrection`    | Self-correction instructions — **see bug note below** | Regex match on user frustration ("not helping," "you're wrong," "wtf," "never mind," "you failed"). Fires regardless of tone. |

> **⚠️ `_tier2_selfCorrection` never actually ran until 2026-09-28.** `buildSelfCorrectionBlock()` was called in `promptBuilder.js` but was never defined or imported anywhere in the codebase. Every message that matched the frustration regex threw a `ReferenceError`, which the try/catch around the model call swallowed — so the entire Claude request failed and the personality layer served a canned fallback that read like a genuine reply. The failure was console-only (`[LLM] CRITICAL — API call failed`); nothing surfaced to the UI. The block now exists in `prompt/promptBlocks.js` and the import is wired. Confirmed working by the log line `[LLM] Tier 2 blocks loaded: selfCorrection`, which had never appeared before.
>
> **The block's content:** drop the failed register, name what was wrong in one clause, deliver the thing they wanted in the same reply, be shorter than the last response. Forbidden: apologising past three words, explaining the reasoning, asking a clarifying question instead of retrying, performing contrition, or repeating the same move in different words.
>
> **Why this is worth saying out loud in an interview:** a fallback good enough to be indistinguishable from success is an observability bug, not a resilience feature. This one hid a total failure of the main path — and it hid it precisely when the user was already frustrated.

**`_tier2_math` was broken — found and fixed 2026-07-30.** Its trigger checked `intentScores.analytical`. No scoring function in the codebase produces an `analytical` key — not the 10-dimension LLM scorer (`casual, emotional, philosophical, numinous, conflict, intimacy, humor, confusion, paradox, art`), not the regex fallback (`detectIntent()` in `responseEngine.js`, same 9 minus paradox). The field was always `undefined`, `(undefined || 0) > 0.25` was always false — this block could never fire, permanently. Fixed by adding `_isMathRequest(message)` to `promptBlocks.js` — a keyword/regex trigger (calculate, derivative, equation, solve for, physics problem, a bare numeric expression like `47 * 89`, etc.), the same pattern already used for `_isCreativeRequest`. No intent dimension maps cleanly to "math," so a message-level check made more sense than inventing an 11th scored dimension. Verified live: `[LLM] Tier 2 blocks loaded: math` now actually appears in the server log on a real math question.

**The "Beck" trap — same name, two unrelated mechanisms, different thresholds:**

- **Archetype addition** (Step 3, Mechanism 2 Job 1): `emotional > 0.6` adds the Beck archetype (`cognitiveSage`) to the active roster — a voice in the room.
- **Tier-2 knowledge block** (this step): `emotional > 0.35` injects Beck's therapy framework as instruction text in the prompt — content that voice or no other voice can draw from.

Both keyed off the same `emotional` score, different thresholds, different systems, same name. Read "Beck" in this doc and check which section you're in before assuming which one it means.

**Extended thinking:** When `intentScores.philosophical > 0.5` OR `intentScores.paradox > 0.4` OR `intentScores.numinous > 0.5`, the API call activates Claude's extended thinking mode with an 8,000-token reasoning budget. Claude thinks through the archetype collision before generating a word of output. The reasoning is invisible to the user — only the final response streams. When extended thinking is active, tools (file access, Wikipedia) are disabled to avoid the interleaved-thinking beta requirement. Response latency increases by ~10–20 seconds. Measured improvement on paradox category: PR01 3.7 → 4.67, PR02 3.0 → 3.67.

**Files:**

- `server/pneuma/intelligence/llm/llm.js` — `getLLMContent()`, `buildSystemPrompt()`, `streamGeneration()`
- `server/pneuma/core/responseEngine.js` — `generate()`

**Archetypes added: ZERO. Assembly only.**

---

## Step 7.5 — Self-evaluation + conditional regeneration

Runs immediately after the response is generated, before post-processing. Completely invisible to the user.

**Haiku scores the response 0.0–1.0** across tone fit and intent alignment. The prompt includes: the selected tone, the top intent dimension and its score, whether emergent shift was active. Haiku returns `{ score, issue }` as JSON.

**Gate conditions — eval only runs when:**

- Response is longer than 80 characters
- The dominant intent is NOT casual with score > 0.7 (casual messages skip eval entirely)

**If score < 0.6:** the stream is reset (`\x00RESET` signal to frontend), feedback is appended to Block 2 of the system prompt only (Block 1 cache stays intact), and the full generation reruns. One retry only.

**If score ≥ 0.6:** ship it.

**Why Haiku and not Sonnet for this:** cheap, fast classification task. Doesn't need depth — just needs to know "did the tone match?"

**Files:**

- `server/pneuma/intelligence/llm/evalResponse.js` — `evalResponse()` (extracted from llm.js 2026-08-29), called inside `getLLMContent()` after response is parsed

**Archetypes added: ZERO.**

---

## Post-response — Autonomy write-back

Runs after every response, fire-and-forget. (This section covers the **autonomy** write-back. The **user-portrait** write-back also fires here — `generateUserPatternDigest()` and `extractFactsWithLLM()`, documented in Step 5 — as does `saveEmbedding()`.) Three autonomy detection checks:

**Open question detection** — message contains existential structure (what/why/how + philosophical content) OR intent scores show high philosophical/numinous. If triggered: stored in `openQuestions[]`.

**Correction detection** — user phrases suggest Pneuma missed or got something wrong ("actually", "I meant", "you missed"). If triggered: stored in `discoveredErrors[]`.

**Memory detection** — emotional weight above threshold OR high emotional/numinous intent scores. If triggered: stored in `chosenMemories[]`.

All three write to `data/pneuma_autonomy.json`. On the next request, `getAutonomyContext()` reads this file and injects non-empty entries into the prompt as Pneuma's inner continuity — questions it hasn't resolved, things it chose to keep, corrections it carries. Claude treats this as its own actual state, not instructions.

**How `getAutonomyContext()` decides what to inject — filtering rules:**

- **Open questions** — excludes `status === "crystallized"` (resolved). Takes top 3 sorted by `relatedExchanges` (most frequently revisited first).
- **Chosen memories** — top 3 by salience score (0–1, set at write time based on emotional weight).
- **Recent corrections** — last 2 only.
- **Defended preferences** — only those with `strength > 0.5`.
- `recentLosses` and `defendedPreferences` are returned by `getAutonomyContext()` but are **not currently injected** into the prompt — assembled but dropped in `buildSystemPrompt()`.

**No semantic filtering.** The autonomy context does not compare against the current message. It injects by importance/recency regardless of topic. Claude is instructed to "reference them only when genuinely relevant" — the relevance decision is delegated to the model, not the retrieval layer.

**Relationship to vector memory:** completely independent. Vector memory (`vectorMemory.js`) embeds the current message and finds semantically similar past exchanges — relevance to the current message is the whole mechanism. Autonomy context reads a flat JSON file and applies hard caps. Both land in the same prompt but got there by different paths. They do not cross-reference each other.

**Why no semantic filtering (intentional):** the hard caps (3/3/2) keep the noise floor low enough that relevance filtering isn't necessary at current store size. If the store grows large, semantic ranking of stored items against the current message would be the right upgrade. Not today's problem.

**Files:**

- `server/pneuma/behavior/autonomy.js` — `analyzeForAutonomy()`, `poseQuestion()`, `chooseToRemember()`, `discoverError()`, `getAutonomyContext()`
- `server/pneuma/intelligence/llm/llm.js` — autonomy write-back runs in `getLLMContent()`; `getAutonomyContext()` called in `buildSystemPrompt()`
- `data/pneuma_autonomy.json` — persisted autonomy state

---

## Post-response — Baseline evolution (the slow clock)

`triggerBaselineEvolution()` (`dreamMode.js`) — fire-and-forget, **throttled to once per week** (`lastBaselineEvolutionTime` persisted in state, so a server restart doesn't reset the clock).

**Why it exists — the two clocks.** `evolve()` in `state.js` is the _fast clock_: every message it nudges Pneuma's 9 live vectors toward per-message targets, but also decays them back toward `driftCorrection.baselineTargets`. So the vectors move within a conversation, but the _resting state_ never does — without a second mechanism, Pneuma "wakes up the same" no matter how many philosophical conversations accumulate. Baseline evolution is the _slow clock_ that moves the resting targets themselves.

**Mechanism:**

1. `analyzeMemoryPatterns()` — retrieves ~25 broad memories, sends them to Haiku (`MODELS.dream`) asking for a distribution over the 10 intent categories (0.0–1.0, summing to ~1.0): which patterns actually dominate this user's history.
2. `updateBaselineFromPatterns(state, patterns)` (`state.js`) — for each baseline dimension, builds a signal from the pattern scores (e.g. `casual + humor*0.5`, `emotional + intimacy*0.5`) and drifts `baselineTargets[key]` by `BASELINE_DRIFT_RATE`, **clamped within ±`BASELINE_MAX_DRIFT` of `BASELINE_ORIGIN[key]`** — bounded so it can never run away.
3. `saveState()`.

Net effect: over weeks, Pneuma's default personality slowly shifts toward how the user actually uses it, inside a hard-capped range. This models **Pneuma's own** evolution — distinct from `patternDigest` (Step 5), which models the **user's**.

**Files:**

- `server/pneuma/behavior/dreamMode.js` — `triggerBaselineEvolution()`, `analyzeMemoryPatterns()`
- `server/pneuma/state/state.js` — `evolve()` (fast clock), `updateBaselineFromPatterns()` (slow clock), `BASELINE_ORIGIN` / `BASELINE_DRIFT_RATE` / `BASELINE_MAX_DRIFT`

---

## Dream subsystem — deep dive (dialectic vs dreaming vs baseline)

All three fire **fire-and-forget** from `index.js` after the reply is sent (they never block the user's response). All run on **Haiku** (`MODELS.dream`). Source: `server/pneuma/behavior/dreamMode.js`. Each has its own throttle so they don't run every message.

| Trigger | Throttle | What it is | Who "argues" / what it reads | Output |
| --- | --- | --- | --- | --- |
| `triggerDialecticDream(userMessage, response)` | **30 min** (`lastDialecticTime`) | **Two archetypes debate.** A real dialectic between two opposed voices. | **archetypeA** = top-momentum archetype (`getTopArchetypes(3)[0]`); **archetypeB** = a *random* pick from A's high-tension antagonists (`getHighTensionPairs(A)`). Uses their `essence` from `archetypeDepth`. | A 3-line dialogue + an `[OUTCOME]` line. |
| `triggerDreaming(count)` | **2 hr** (`REGULAR_DREAM_INTERVAL`, in `index.js`) | **Solo wandering**, not a debate. Per dream: **40%** `generatePassageDream()`, **60%** `generateDream()`. | See both below. | Stored dream, delivered next app open. |
| `triggerBaselineEvolution()` | **1 week** (`ONE_WEEK`) | Slow identity drift. Not a dream — reshapes Pneuma's resting state. | `analyzeMemoryPatterns()` reads **25** broad vector memories, asks Haiku which intent categories dominate. | Nudges `baselineTargets` in `state.js`. |

### The key difference — dialectic vs dreaming

- **Dialectic = collision.** Two *specifically chosen opposed* archetypes (top-momentum + its antagonist) reckon with each other. It has a winner-less structure: the outcome is `RECONSIDERED:` (retrospective mode), or `UNRESOLVED:` / `POSITION:` (generic mode).
- **Dreaming = solitude.** No debate. Either Pneuma reads a random thinker (passage dream) or free-associates on recent memories (regular dream). Output is a single `QUESTION:` or `POSITION:`.

### `triggerDialecticDream` in detail

- **Two modes, decided by whether the real exchange was passed** (`isRetrospective = Boolean(userMessage && response)`):
  - **Retrospective (normal path):** the two archetypes argue about **the actual answer Pneuma just gave** — what it missed, what one would've said differently. Outcome begins `RECONSIDERED: {sharper thing Pneuma would say now}`. Model: Haiku, `max_tokens: 450`, `temp 0.88`.
  - **Generic (fallback, no exchange available):** they argue a **topic** pulled from 3 recent memories. Outcome begins `UNRESOLVED:` or `POSITION:`.
- **Archetype selection is momentum-driven, not embedding-driven** — this is different from the live response, which picks by semantic match. Here A is simply "whoever's been most active lately," B is a random rival of A.

### `triggerDreaming` → its two dream generators

- **`generateDream()` (60%)** — picks 1 of **4 dream types** (`synthesis`, `poetry`, `question`, `memory_echo`), pulls the **top 3 momentum archetypes** + **5 recent memories**, fills the type's template, calls Haiku (`max_tokens: 300`, `temp 0.9`). Keeps the last 50 dreams.
- **`generatePassageDream()` (40%)** — picks a **random thinker folder** from `data/archetype_knowledge/`, reads **3 random passages**, and Pneuma responds with exactly one `QUESTION:` or `POSITION:` (Haiku, `max_tokens: 150`, `temp 0.85`). This is the one dream grounded in real source text rather than memory.

### Why this matters (interview framing)

The dreams are how Pneuma **accumulates internal life between sessions** — it's not reacting to the user, it's metabolizing what was said. The dialectic is the "cool" one: after answering you, two of its own voices privately argue about whether the answer was good, and the `RECONSIDERED:` outcome is genuine self-critique with **ownership** (it argued about something it actually said), unlike the older free-floating dreams that stay caveated.

---

## Complete archetype addition summary

| Step                       | What runs                                                                               | Archetypes added                                                           |
| -------------------------- | --------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Step 1                     | Message arrives                                                                         | 0                                                                          |
| Step 2                     | Behavioral guards                                                                       | 0                                                                          |
| Step 3 — Base 5            | Always active                                                                           | 5                                                                          |
| Step 3 — Mechanism 2 Job 2 | Tone boost (30% chance)                                                                 | pushes 0 or 1 onto `coreBase` — **reaches the pool if it lands in one of the 2 shared post-base slots** |
| Step 3 — Mechanism 2 Job 1 | Intent scoring (Trickster 12% / Jung / Beck / Liminal; Rumi is already base, so no-op)  | pushes 0–4 onto `coreBase` — **first 2 additions in push order survive** (Trickster is checked first, so it gets priority when it fires) |
| Step 3 — Mechanism 1       | Semantic match (cosine > 0.7)                                                           | qualifies 0 or 1, appended **last** — **reaches the pool only if a slot remains** (first to be squeezed out) |
| **POOL CAP**               | `slice(0, 7)` — base 5 pinned first, all additions stack on top and **share 2 slots** (commit 9056ad1) | **base 5 + up to 2 additions total (+ up to 2 shadows after)**             |
| Step 3 — Mechanism 3       | Shadow pairing (up to 2 total) — runs after the cap, unaffected by it                   | 0, 1, or 2                                                                 |
| Step 3 — Mechanism 4       | Maximum distance mode (if fired) — wipes `coreBase`, sets pair + Liminal Architect | **3 core; shadow loop still runs → up to 5** |
| Step 4                     | archetypeRAG.js                                                                         | 0 (passages only)                                                          |
| Step 5                     | vectorMemory.js + patternDigest                                                         | 0 (exchanges + digest only)                                                |
| Step 6                     | Pre-response debate                                                                       | 0                                                                          |
| Step 7                     | Final assembly                                                                          | 0                                                                          |
| Step 7.5                   | Self-evaluation + conditional regeneration                                              | 0                                                                          |
| Post-response              | Autonomy write-back                                                                     | 0 (state only)                                                             |

**Maximum pool size: up to 9** — base 5 (always) + up to 2 stacked additions (tone boost / intent-driven / semantic match, capped at 7 pre-shadow) + up to 2 shadows added after the cap. Corrected 2026-08 (commit 9056ad1): the earlier `.slice(0, 5)` bug that discarded every addition is fixed — additions now reach the pool. See Step 3.

---

## Off-narrative subsystems (a walkthrough misses these)

Real, wired, doing work — but not on the guards → intent → archetypes → RAG → assembly → generate → eval → post spine.

- **`rhythmIntelligence.js`** — `analyzeRhythm()` + `getRhythmModifiers()` + `getRhythmAwarePhrases()` (`fusion.js:377`). Reads conversation **tempo + time context** (fast back-and-forth vs. slow reflective; time since last message) and produces modifiers/phrases passed into `generate()` — the reply is shaped by conversational pace, not just content.
- **`archetypeMomentum.js`** — a time-decaying per-archetype usage tracker. `boostActiveArchetypes()` (+0.02–0.04, in `index.js` after each reply) and `decayInactiveArchetypes()` (rate 0.01 toward neutral 0.5 after 24h idle) keep it current. **But `getMomentumWeights()` has no callers** — momentum does NOT feed live archetype selection. Its only live consumer is `getTopArchetypes()` in `dreamMode.js`, which picks the top-momentum archetype for the dialectic-dream pair. **Momentum shapes dreams, not responses.**
- **`synesthesia.js`** — emotion → sensory mapping (temperature/texture/weight/taste), consumed inside the `personality.js` voice engine.
- **`thinkerDeep.js`** — `detectRelevantThinkers()` + `buildThinkerContext()` (imported by `llm.js`) inject deep per-thinker knowledge blocks at assembly.
- **User-portrait loop** (`patternDigest` + `extractFactsWithLLM` + `buildUserFrame`) — documented in Step 5; models the user over time.

---

---

## Eval system

A standalone pipeline for measuring Pneuma's output quality. Lives in `server/pneuma/eval/`.

**test_dataset.json** — 35 hand-crafted messages across 9 categories (philosophical, emotional, casual, numinous, intimate, conflict, paradox, art, confusion). Each message has: expected tones, a `key_signal` (what a good response does), and `antipatterns` (what a bad response does).

**runner.js** — sends each message to `localhost:3001/chat`, reads the SSE stream, records the full response + detected tone + duration. Supports `--ids=P01,CN01`, `--category=philosophical`, `--delay=2000`. Output: `results/run_<timestamp>.json`.

**scorer.js** — reads a results file, sends each response to Claude Haiku as a judge. Haiku scores three dimensions 0–5:

- `dialectical_novelty` — did the archetype collision produce a third position neither thinker alone could reach?
- `intent_alignment` — did the tone and depth match what the message actually needed?
- `voice_consistency` — does this sound like Pneuma, not generic AI?

Aggregate output: overall average, by-dimension averages, by-category breakdown, top 3, bottom 3. Output: `results/run_<timestamp>_scored.json`.

**Usage:**

```bash
# run from the repo root
cd server
node pneuma/eval/runner.js                        # all 35 messages
node pneuma/eval/runner.js --ids=C03,CN01         # specific messages
node pneuma/eval/scorer.js --latest               # score most recent run
```

**Baseline scores (2026-06-16, pre-fix):**

- Overall avg: 4.25 / 5  (corrected 2026-11-30 — `run_2026-06-16T18-07-24_scored.json` reports `overall_avg: "4.25"`; the later full run `run_2026-06-16T23-58-59_scored.json` reports 4.43)
- Dialectical novelty: 3.69 (weakest dimension)
- Intent alignment: 4.40
- Voice consistency: 4.66

**Files:**

- `server/pneuma/eval/test_dataset.json`
- `server/pneuma/eval/runner.js`
- `server/pneuma/eval/scorer.js`
- `server/pneuma/eval/results/` — all run outputs (git-ignored)

---

## Closing truth

Archetype selection shapes the voice and cognitive style. RAG supplies the philosophical content. Autonomy write-back accumulates inner state across sessions. All three are independent pipelines that converge in the same prompt. The eval system measures whether all of it is actually working.
