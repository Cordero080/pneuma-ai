# PNEUMA — State for Study

_Snapshot 2026-08-30, verified against source. Built to defend the current architecture in a technical interview after a major refactor. Everything here is checked against the actual code, not memory._

**One-line thesis:** Pneuma is a cognitive-orchestration layer over Claude — 44 philosophical archetypes that collide before generation, a persistent evolving identity, and a longitudinal user-portrait — built **without LangChain** so every token, threshold, and cache boundary is under direct control.

---

## 1. Current folder structure — `server/pneuma/` with line counts

```
server/pneuma/
├── core/
│   ├── fusion.js                670   orchestrator: pneumaRespond() — guards + gather intelligence + call generate
│   └── responseEngine.js        531   generate(): intent → tone → getLLMContent → applyPersonality
├── intelligence/                      ← the layer refactored this month
│   ├── llm.js                   622   THIN ORCHESTRATOR: getLLMContent, streamGeneration, isLLMAvailable
│   ├── promptBuilder.js         969   buildSystemPrompt() — assembles Block 1 (cached) + Block 2 (per-message)
│   ├── archetypeContext.js      760   buildArchetypeContext() — archetype SELECTION engine
│   ├── archetypeRAG.js          777   RAG-1: 1,394 passages, brute-force cosine, collision-aware re-rank
│   ├── systemIdentity.js        630   Block-1 static identity string (PNEUMA_IDENTITY)
│   ├── synthesisExemplars.js    409   collision/resonance exemplar lookups
│   ├── synthesisEngine.js       305   detectCollisions() — which archetypes should clash
│   ├── archetypeSelector.js     231   findBestArchetype() — cosine vs 39 essences + evolution bias
│   ├── toolExecutors.js         120   native tool loop: read_pneuma_file (sandboxed) + wikipedia
│   ├── intentClassifier.js      104   getLLMIntent() — Haiku intent scorer (10 dims)
│   ├── outputParser.js           98   parseLLMOutput() — raw text → {answer,concept,…}
│   ├── evalResponse.js           74   Haiku self-eval / regenerate gate
│   ├── tools.js                  45   native tool SCHEMAS
│   ├── promptBlocks.js         1260   conditional tier-2 blocks (DATA-heavy: Beck, DaVinci, Kastrup…)
│   └── thinkerDeep.js          1532   deep per-thinker knowledge blocks (DATA-heavy)
├── archetypes/
│   ├── archetypeDepth.js       2687   frameworks, cognitive tools, tensionMap (DATA)
│   ├── archetypePromptData.js  1643   ARCHETYPE_DESCRIPTIONS/INTEGRATION/METHODS, TONE_ARCHETYPE_MAP (DATA)
│   ├── archetypes.js            703   44 archetype defs + 39 essence vectors (DATA)
│   ├── archetypeFusion.js       379   collision-feedback scaffolding
│   ├── archetypeMomentum.js     322   time-decay activation weights (feeds dreams only)
│   └── archetypeSelectionConfig.js 102 CORE_BASE_ARCHETYPES, ON_DEMAND_LIBRARY, MAXIMUM_DISTANCE_PAIRS
├── memory/
│   ├── longTermMemory.js       1159   ~23-field user-fact store; extractFactsWithLLM, buildUserFrame
│   ├── conversationHistory.js   762   last 6 turns as native API turns
│   ├── vectorMemory.js          223   RAG-2: Atlas $vectorSearch >0.35, brute-force + JSON fallback
│   ├── imageMemory.js           104   image-description recall
│   └── patternDigest.js          83   longitudinal user-portrait digest (Haiku)
├── behavior/
│   ├── dreamMode.js             765   between-session dreams + weekly baseline evolution
│   ├── innerMonologue.js        650   generatePreThinking (EMERGENT) + template fallback
│   ├── uncertainty.js           512   epistemic-humility flag (>0.5)
│   ├── disagreement.js          503   pushback guard (confidence >0.55 → exits)
│   └── autonomy.js              379   self-direction (poseQuestion, chooseToRemember, discoverError)
├── personality/
│   ├── personality.js          2142   ~85 micro-engines + buildResponse() (FALLBACK voice engine)
│   ├── domainVocabulary.js     1051   detectDomains() → precise word pools (DATA)
│   ├── artKnowledge.js          414   art-domain knowledge (DATA)
│   ├── vocabularyExpansion.js   391   phrase-pool banks (DATA)
│   └── language.js              215   language detection/switching
├── input/
│   ├── synesthesia.js           632   emotion → sensory dimension mapping
│   ├── emotionDetection.js      324   Whisper transcribe + text-based emotion
│   ├── rhythmIntelligence.js    259   conversation-tempo modifiers
│   └── userContext.js           193   known-user detection + context prompt
├── state/
│   └── state.js                 591   9 evolution vectors + 5 tone weights (evolve(), baseline drift)
├── eval/
│   ├── scorer.js                313   Haiku-as-judge, 0–5 novelty/alignment/voice
│   └── runner.js                213   offline: 35-message test set through the real pipeline
├── services/
│   ├── tokenTracker.js          246   usage/budget accounting (recordUsage)
│   └── tts.js                   116   ElevenLabs TTS
├── config/personal-context.js   172   creator context strings
└── utils/
    ├── mismatchLogger.js        173   logs tone/intent mismatches
    └── upgrade.js               169   runtime parameter-override parsing
```

Server root (outside pneuma/): `index.js` 325 · `routes/{conv,media,dream}Routes.js` 64/39/51 · `stores/conversations.js` 43 · `lib/sse.js` 19 · `config/{models,paths}.js` 21/69.

---

## 2. What changed since the last major refactor (Aug 2026)

**The headline: `llm.js` god-file split (Aug 29).** `llm.js` went from **2,617 → 622 lines** (693 today, after the Sept folder split), cut into 6 focused modules, one at a time, each smoke-tested before commit. Nothing was deleted — these are pure moves (same behavior).

| Was in llm.js | → became | new file |
| --- | --- | --- |
| `getLLMIntent` | split out | `intentClassifier.js` (104) |
| `evalResponse` | split out | `evalResponse.js` (74) |
| `parseLLMOutput`+`extractSection` | split out | `outputParser.js` (98) |
| native tool loop | split out | `toolExecutors.js` (120) |
| `buildArchetypeContext` (+helpers) | split out | `archetypeContext.js` (760) |
| `buildSystemPrompt` | split out | `promptBuilder.js` (969) |

**Also this month:**
- **`index.js` split (Aug 26):** ~546 → ~325 lines. `/conversations`→`routes/convRoutes.js` (+`stores/conversations.js`), `/tts`+`/transcribe`→`mediaRoutes.js`, `/dreams`+`/momentum`→`dreamRoutes.js`, SSE plumbing→`lib/sse.js`.
- **Data/identity extraction (Aug 19–20):** constants→`archetypeSelectionConfig.js`, prompt-data maps→`archetypePromptData.js`, static identity→`systemIdentity.js`, tool schemas→`tools.js`.
- **Abort-on-disconnect (Aug 29):** `index.js` AbortController on `res.on("close")`.
- **Rewritten (behavior, not moves):** `personality.js` stopped gluing fixed templates onto AI output; `synthesisEngine.js` reworded off the negate-then-affirm reflex.
- **Deleted:** nothing of substance — `docs/pipeline/PROJECT-TREE.md` relocated to `docs/project-tree/`; a stray audio artifact untracked.
- **New tooling:** `scripts/smoke-test.mjs` (end-to-end `/chat` safety net).

---

## 3. Top files to retype (dependency order)

**Read `fusion.js` first for the map, then retype in this order (leaf → root).** Typing forces you to notice control flow and thresholds you'd skim past when reading.

| # | File · lines | What it does | Why TYPE it (not just read) |
| --- | --- | --- | --- |
| 1 | `state/state.js` · 591 | Two-clock identity: 9 evolution vectors (`evolve()`, rate 0.015) + 5 tone weights *derived* from them; weekly baseline drift. | The tone-weight derivation and the fast/slow clocks are the "persistent self" claim — typing it is the only way to truly own *why* personality drift changes both archetype pick and tone odds. |
| 2 | `intelligence/archetypeRAG.js` · 777 | RAG-1: brute-force cosine over 1,394 passages, then a collision-aware re-rank (relevance×0.5 + distinctiveness×0.3 + flat 0.2 collision bonus), orphan/dedup/2-per-thinker/top-8. | The re-rank math is your strongest "custom, not framework" story — you must be able to write the formula from memory and defend the flat bonus vs a weight. |
| 3 | `intelligence/archetypeContext.js` · 760 | The archetype SELECTION engine: base 5, tier-2 adds (Trickster→tone-boost→intent→semantic), the 7-cap, ≤2 shadows, max-distance mode. | This is the differentiator. The push-order = priority logic and the 5–9 / 3–5 counts are the #1 thing interviewers probe; typing it burns the ordering in. |
| 4 | `intelligence/promptBuilder.js` · 969 | `buildSystemPrompt()`: assembles Block 1 (cached identity) + Block 2 (archetypes, tone, RAG, EMERGENT, frames, last 6 turns); the `Promise.all` for RAG + pre-thinking. | The Block-1/Block-2 cache boundary is your prompt-caching story; typing it shows you *where* the savings live and what's conditional. |
| 5 | `intelligence/llm.js` · 622 | `getLLMContent()` orchestrates: parallel memory fetch → buildSystemPrompt → `streamGeneration` (SSE + tool loop + abort signal) → `parseLLMOutput` → eval/regenerate. | This is the generation core after the split — the streaming state machine and the thinking-vs-tools branch are subtle; reading hides them, typing exposes them. |
| 6 | `core/responseEngine.js` · 531 | `generate()`: `getLLMIntent` (with `detectIntent` regex fallback) → `selectTone` weighted lottery → `getLLMContent` → `applyPersonality`. | The intent→tone→generate spine of a single turn; typing clarifies which intent path actually runs in production (LLM, not regex). |
| 7 | `core/fusion.js` · 670 | `pneumaRespond()`: the 6 guards (3 exit early), then gathers all intelligence and calls `generate`; fires post-response fact extraction. | The orchestrator — the one file that, once you can type it, means you can walk the whole request from memory. |

---

## 4. Read but do NOT retype

| File · lines | Why read-only |
| --- | --- |
| `intelligence/promptBlocks.js` · 1260 | Literal tier-2 prompt TEXT (Beck/DaVinci/Kastrup blocks) — read for *content*, it's a wall of prose, no logic to own. |
| `intelligence/thinkerDeep.js` · 1532 | Same shape — data blocks injected by topic detection. |
| `archetypes/archetypeDepth.js` · 2687 | Hand-authored archetype DATA (frameworks + tensionMap). Read one entry to see the shape; typing 2,687 lines teaches nothing. |
| `archetypes/archetypePromptData.js` · 1643 | Data maps (descriptions/integration/methods/tone map). |
| `archetypes/archetypes.js` · 703 | Archetype definitions + essence vectors — data. |
| `personality/personality.js` · 2142 | The FALLBACK voice engine (~85 micro-engines). Read `buildResponse()` + one micro-engine to get the pattern; it only runs when the LLM is down, so it's low-priority. |
| `personality/domainVocabulary.js` · 1051 · `artKnowledge.js` · 414 · `vocabularyExpansion.js` · 391 | Word/phrase pools — data. |
| `systemIdentity.js` · 630 | Static identity STRING — read the content (it's Block 1), don't type it. |
| `tools.js` · 45 · `intentClassifier.js` · 104 · `outputParser.js` · 98 · `evalResponse.js` · 74 · `toolExecutors.js` · 120 | Small and self-contained — read once to confirm they do one thing; not worth retyping. |
| `routes/*`, `stores/conversations.js`, `lib/sse.js`, `config/*` | Plumbing — Express routers, file I/O, model IDs. Standard, no architecture. |
| `services/{tokenTracker,tts}.js`, `utils/*`, `eval/*` | Support systems — know they exist and what they do; the eval harness is worth *understanding* (offline 0–5 judge) but not typing. |

---

## 5. Current call flow — request → response, file by file

1. **`server/index.js:73`** — `app.post("/chat", …)` anonymous arrow handler. Builds an `AbortController` (aborts on `res.on("close")`), a per-request `requestContext` ("backpack"), opens the SSE stream via `sse(res)`.
2. **`index.js:145`** → `await pneumaRespond(message, onChunk, requestContext)` — `pneuma/core/fusion.js:233`.
3. **`fusion.js` `pneumaRespond()`** — runs the **6 regex guards** (diagnostics/upgrade/direct/withdrawal/continuation/blacklist; 3 exit early). If none exit, gathers intelligence and calls `generate`.
4. **`fusion.js` → `responseEngine.js:328` `generate()`**.
5. **`responseEngine.js:359`** — `getLLMIntent(message)` (`intelligence/intentClassifier.js:28`, Haiku) scores 10 intents. If it returns null, falls back to `detectIntent()` (`responseEngine.js:98`, regex).
6. **`responseEngine.js:369`** — `selectTone(intentScores, state, threadMemory)` (`:153`) — weighted lottery over 5 tones + anti-monotony.
7. **`responseEngine.js:460`** — `getLLMContent(message, tone, intentScores, context, onChunk, ctx)` (`intelligence/llm.js:243`).
8. **`llm.js:269`** — `Promise.all([...])` parallel memory fetch (vector memory, long-term memory, image desc).
9. **`llm.js:304`** — `await buildSystemPrompt(...)` (`intelligence/promptBuilder.js:58`).
10. **`promptBuilder.js:539`** — `await buildArchetypeContext(...)` (`intelligence/archetypeContext.js:224`) — selects the archetypes (base 5 + adds + shadows / max-distance).
11. **`promptBuilder.js:646`** — `Promise.all([ RAG-1 getArchetypeContext(), pre-thinking generatePreThinking() ])` run in parallel; assembles Block 1 (cached) + Block 2 (dynamic).
12. **`llm.js:376`** — `await streamGeneration(...)` — calls `anthropic.messages.stream()` with the abort signal; streams tokens to `onChunk` (SSE). Drives `runToolLoop` (`toolExecutors.js:98`) if the model requests a tool.
13. **`llm.js:421`** — `parseLLMOutput(finalText)` (`outputParser.js:12`) → `{answer, concept, …}`.
14. **`llm.js` eval** — `evalResponse()` (`evalResponse.js:26`, Haiku 0–1); if < threshold, one retry at temp 0.8 (`streamGeneration` again, `:460`).
15. **back in `responseEngine.js:472`** — `applyPersonality(...)` → `buildResponse()` (`personality/personality.js:1936`). If `llmContent.answer` exists (normal case) it's passed through; else micro-engine fallback.
16. **return up the stack** to `index.js`, which sends the final `done` SSE event.
17. **post-response, fire-and-forget (user waits for none):** `index.js:154` `boostActiveArchetypes`, `:177` `triggerDialecticDream`, `:184` `triggerDreaming`, `:190` `triggerBaselineEvolution`; `fusion.js:630` `extractFactsWithLLM`, `:393` `generateUserPatternDigest`.

---

## 6. Known gaps / dead code / weaknesses (be honest)

- **Momentum feeds only dreams, not responses.** `archetypeMomentum` is updated after every reply (`boostActiveArchetypes`) and read via `getTopArchetypes` → `getMomentumWeights`, but the only consumer of `getTopArchetypes` is `dreamMode`. So momentum shapes which archetype *leads a between-session dream* — it does **not** influence live archetype selection or the response. (A client doc, `termRegistry.js`, previously overclaimed that momentum feeds `archetypeSelector` scoring — that's stale/false.)
- **Extended thinking and tools are mutually exclusive.** In `streamGeneration`'s `makeParams`, when `useThinking` is on (philosophical>0.5 / paradox>0.4 / numinous>0.5) the request sets `thinking` and drops `tools` (interleaved-thinking beta would be required). So on deeply philosophical messages the model has **no file/wikipedia access at all** — a deliberate tradeoff worth naming.
- **Single-process background clocks.** The dream/evolution throttles are in-memory timestamps with no lock — two instances behind a load balancer would double-fire. Fine for single-user scope; the fix is a shared store with a distributed lock or a job queue.
- **Hume voice-emotion was removed** (vendor discontinued the Expression Measurement API — returns HTTP 403). Emotion now comes from `analyzeTextEmotion()` on the Whisper transcript. Voice route is not in production. Restoring true voice-tone emotion would mean self-hosting an open-source model (wav2vec2).
- **Retrieval latency isn't measured in isolation.** Timing exists for `getLLMIntent` and `getLLMContent`, but the latter bundles retrieval + selection + assembly + generation. "I haven't measured retrieval alone" is the honest answer.
- **Client-side Anthropic client duplication.** The 6 extracted modules each construct their own Anthropic client — a shared `anthropicClient.js` is the one small refactor step still pending. Cosmetic, no behavior impact.
- **The personality micro-engines are a fallback, not a differentiator.** Finite hand-written pools, randomly shuffled, only fire when the LLM is down. Present as graceful degradation, not intelligence — don't oversell.

_(Explicitly resolved this month, so don't list as gaps: the `pnuema` history typo, the `.slice(0,5)` pool-cap bug, the dead `0.25` essence threshold — now `minScore=0.7` — and no-abort-on-disconnect.)_

---

## 7. Standard patterns vs. custom (the no-LangChain story)

- **RAG — standard pattern, custom implementation.** No framework. Brute-force cosine over an in-memory array of 1,394 passages (justified at this scale) + a **collision-aware re-rank** that boosts passages whose thinker is in a declared tension pair with one already selected. LangChain's retrievers don't express "prefer contradiction," so a framework would've been fought, not used.
- **Tool use — standard (native Anthropic `tool_use`), custom loop, not MCP.** Two tools (`read_pneuma_file` sandboxed, `search_wikipedia`) in a `tools:` array; a hand-written `runToolLoop` drives streaming + buffered paths identically. No MCP indirection.
- **Prompt caching — standard (Anthropic ephemeral `cache_control`), custom 2-block boundary.** Block 1 (identity, never changes) is cached; Block 2 (per-message) is rebuilt. The cache boundary is a deliberate design decision, and retry feedback appends to Block 2 only so the cache survives.
- **Custom, no standard equivalent — the actual differentiators:**
  - **Archetype collision / synthesis** — incompatible thinkers forced into the prompt before generation (+ a Haiku pre-thinking pass that produces the EMERGENT block).
  - **Two-clock evolving identity** — fast per-message vector nudges + slow weekly baseline drift; tone weights are *derived* from the vectors.
  - **Evolution-biased selection** — `findBestArchetype` adds an evolution-vector bias on top of raw cosine, so the personality drifts *which* archetype the router picks.
  - **Longitudinal user-portrait** — a Haiku digest of recurring themes/growth arcs, injected into every prompt and repainted fire-and-forget.
- **Why no LangChain, in one line:** *"The core logic — collision, the two-clock identity, the cache boundary — doesn't map onto chain/agent abstractions. Building direct gives exact control over every token and native tools with no indirection; the tradeoff is I own the plumbing, but the plumbing is the point."*

_Sources of truth: `docs/pipeline/PIPELINE.md` (runtime flow), `docs/pipeline/NAVIGATION.md` (code-nav + module map), `docs/project-tree/PROJECT-TREE.md` (tree + changelog), `docs/interview/QA-DEPTH.md` (Q&A)._
