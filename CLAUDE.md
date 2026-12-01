# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Before Working on Architecture, Stretch Goals, or "What to Build Next"

Read these two first (`PNEUMA_VISION.md` no longer exists — its content lives here now):

- **`docs/PNEUMA.md`** — the north star: what Pneuma is, why it isn't an LLM wrapper, and the Pneuma 2.0 end goal.
- **`docs/stretch-goals/README.md`** — the prioritization logic (different-in-kind vs. better-in-degree), current top priorities, and the status of every pending goal.

For the current state of a system, prefer the code and `docs/pipeline/BACKEND-PIPELINE.md` over any prose doc.

Completed stretch goals live in `docs/growth/MILESTONES.md`.
Active stretch goals live in `docs/stretch-goals/README.md`.

## Commit Message Rules

- Never add Co-authored-by lines to commit messages
- Never add any attribution trailers
- Keep commit messages clean and concise

## Pipeline Doc Sync Rule (non-negotiable)

Any addition or removal of anything in this project — a function, a trigger condition, a threshold, a whole feature — requires revising `docs/pipeline/BACKEND-PIPELINE.md` **and** these four client components, in the same pass, not as an afterthought:

- `client/src/components/ArchitectureDiagram/` (including `LearningCenter/` modals)
- `client/src/components/HowPneumaWorks/`
- `client/src/components/InterviewPrep/`
- `client/src/components/RagLlmExplanation/`

This is not a spot-fix pass. These five things are entangled — the same mechanism gets described from multiple angles across all of them (a study reference, a plain-English explainer, interview soundbites, a Q&A deep-dive), and a change in one place has a way of making a claim in a completely different section quietly wrong. Treat every change as grounds for a full revision/audit of all five, not a search-and-replace for the one fact that obviously changed.

Before editing any of them, read the file's existing structure — its sections, its Q&A format, its registries — and place the update where it actually belongs. Do not bolt content on wherever it fits mechanically. `HowPneumaWorks.jsx` in particular has its own annotation convention (see below) that must be followed, not skipped. Match each file's established format and tone; don't jumble unrelated content together.

## File Discipline (do NOT create new files by reflex)

Before writing anything to a new file, check whether it belongs in a file that already exists — and put it there. There is a home for almost everything:

- A **future improvement, limitation, or "I'd fix it this way"** → it's a **stretch goal**. Add it to `docs/stretch-goals/README.md` in the right tier. Do NOT invent a new notes/roster file.
- **Interview talking points / flexes / pitches** → an existing file under `docs/interview/` (e.g. `what-i-built.md`, `QA.md`, `presentation.md`) — the one whose format fits.
- **A completed goal** → move it out of `docs/stretch-goals/` and mark it done (see `docs/growth/MILESTONES.md`).

**When you touch the stretch-goals file, prune it:** anything already shipped gets marked ✅ Complete or removed, and any stale claim (old file names, "not yet fixed" bugs that are fixed) gets corrected in the same pass. A stretch-goals list full of done items is worse than useless — it hides the real work.

Creating a brand-new file is the exception, not the default. If nothing fits, say so and ask before creating one.

## Development Commands

**Server (Node.js/Express, runs on port 3001):**

```bash
cd server && npm run dev    # auto-restart with --watch
cd server && npm start      # production
```

**Client (React/Vite, runs on port 5173):**

```bash
cd client && npm run dev    # dev server
cd client && npm run build  # production build
cd client && npm run lint   # ESLint
```

**Both together:**

```bash
make dev       # starts both in background
make install   # installs deps for both
make s         # server only
make c         # client only
```

**Environment:** `.env` files live in `server/` and `client/`. The server requires `ANTHROPIC_API_KEY`; `ELEVENLABS_API_KEY`, `OPENAI_API_KEY`, and `HUME_API_KEY` + `HUME_SECRET_KEY` (both required together for Hume) are optional.

## Architecture Overview

Pneuma is a **cognitive orchestration layer** that shapes how Claude thinks before responding. It is not a chatbot wrapper — it uses 44 philosophical archetypes (Schopenhauer, Rumi, Heidegger, Jung, etc.) as **thinking methods** that collide and synthesize, producing insights neither archetype alone would generate.

### Message Flow

```
POST /chat (index.js)
  → fusion.js:pneumaRespond()        # command dispatcher — gathers all intelligence
      ├─ responseEngine.js           # intent scoring (getLLMIntent) & tone selection via weighted lottery
      ├─ archetypeSelector.js           # selects archetypes by embedding similarity
      ├─ archetypeRAG.js             # retrieves relevant passages from knowledge base
      ├─ preResponseDebate.js        # pre-response dialectical cognition
      ├─ synthesisEngine.js          # detects archetype collisions → synthesis
      └─ llm.js                      # builds tiered system prompt
  → responseEngine.js:generate()     # assembles context + calls Claude API
  → save conversation, update momentum, fire dream (background)
```

### Key Subsystems

**`server/pneuma/core/`** — The spine:

- `fusion.js` — Orchestrates every subsystem; entry point for all responses
- `responseEngine.js` — Assembles conversation turns, runs intent scoring via getLLMIntent(), and calls the Anthropic SDK

**`server/pneuma/intelligence/`** — Cognitive engines:

- `llm.js` — Claude API integration: streaming, tool loop, self-eval. The prompt is built in `intelligence/prompt/promptBuilder.js`, which returns two blocks: a fixed identity block (~14.5k tokens, the only one cached) and a per-message block carrying 13 conditional tier-2 blocks (~21k if all fired, ten suppressed when casual)
- `archetypeSelector.js` — Archetype selection via OpenAI embeddings (text-embedding-3-small)
- `synthesisEngine.js` — Detects when incompatible archetypes should collide
- `archetypeRAG.js` — Vector-based passage retrieval from `data/archetype_knowledge/`
- `thinkerDeep.js` — Loads conditional deep knowledge blocks

**`server/pneuma/archetypes/`** — The 44 archetypes:

- `archetypes.js` — Full archetype definitions
- `archetypeDepth.js` — Conceptual frameworks & cognitive methods per archetype
- `archetypeMomentum.js` — Time-decaying activation weights; recent usage boosts an archetype

**`server/pneuma/memory/`** — Persistence:

- `conversationHistory.js` — a token-budgeted window (3000 tok, max 12, min 2 exchanges) stored as native API turns (Claude continues threads)
- `longTermMemory.js` — Cross-session user patterns & semantic memory
- `vectorMemory.js` — Embedding storage & semantic search

**`server/pneuma/behavior/`** — Personality dynamics:

- `preResponseDebate.js` — Dialectical thinking before responding (renamed from `innerMonologue.js`)
- `dreamMode.js` — Autonomous inter-archetype dialogue that fires between sessions (fire-and-forget)
- `autonomy.js`, `disagreement.js`, `uncertainty.js` — Self-direction, pushback, and epistemic humility

**`server/pneuma/personality/`** — Six tones: casual, analytic, oracular, intimate, shadow, diagnostic.

### Data Layer

All persistent state lives in `data/` (git-ignored, local-first):

- `conversations.json` — Full exchange history
- `vector_memory.json` — Semantic embeddings
- `long_term_memory.json` — User patterns
- `pneuma_state.json` — Evolution vectors, mood, identity weights
- `archetype_embeddings.json` — Pre-computed embeddings (~51MB)
- `archetype_knowledge/` — 48 thinker folders, each with `passages.json`

MongoDB and ChromaDB are optional integrations; the system runs fully on local JSON.

### Frontend

React 19 + Vite 7 SPA. Key components: `ChatBox` (message I/O), `Sidebar` (conversation list), `Title3D` (Three.js animation), `ConsciousnessIndicator` (engine visualization). `App.jsx` owns routing and top-level state.

### HowPneumaWorks.jsx — Annotation Convention

`client/src/components/HowPneumaWorks/HowPneumaWorks.jsx` is a living technical doc for non-technical readers. **Any time content is added or edited here, apply these rules:**

**`<FileRef name="filename.js" />`** — wrap every bare filename that links to a real server file. Renders as a cyan chip + `?` that opens a modal with the file's role, key function, flow chain, and insight. Data lives in `FILE_REGISTRY` at the top of the file.

**`<TermRef name="term" />`** — wrap every technical term a non-developer might not know. Renders as an amber chip + `?` that opens a plain-language explanation. Data lives in `TERM_REGISTRY` at the top of the file.

**What warrants a `TermRef`:**

- Database/search jargon: "vector memory", "semantic search", "vector index", "deduplication", "recency"
- Math concepts: "cosine similarity", "embedding", "vector", "threshold"
- Architecture patterns: "RAG", "fire-and-forget", "brute-force fallback"
- Any phrase where a curious reader would think "what does that actually mean?"

**When adding a new term:** add the entry to `TERM_REGISTRY` first (`what` + `inPneuma` fields), then wrap the term in JSX with `<TermRef name="..." />`. If a new file is referenced, add it to `FILE_REGISTRY` too.

**Do not leave bare technical jargon** in paragraph text, accordion answers, cheat sheet items, or flow diagram labels — if a term exists in `TERM_REGISTRY`, always use `<TermRef>` instead of writing it plain.

### Diagnostic Hooks (runtime)

- Type "enter diagnostics" → dumps internal state as JSON
- Type "Drop the quotes" → Direct mode (suppresses archetype injection)
- `GET /momentum` → real-time archetype activation weights
- `GET /dreams` → autonomous dream dialogue output
