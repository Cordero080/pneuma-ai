# Pneuma

**A personality architecture for LLMs.**

> Multi-LLM Compound AI System — LLMs calling other LLMs as tools: intent classification (Claude), semantic routing (OpenAI embeddings), and generation (Claude) run as separate model calls within a single agentic pipeline, with text-based emotion detection on the transcript.

<p align="center">
  <img src="https://img.shields.io/badge/Category-Multi--LLM_Compound_AI_System-8B5CF6?style=for-the-badge" alt="Multi-LLM Compound AI System" />
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=three.js&logoColor=white" alt="Three.js" />
  <img src="https://img.shields.io/badge/Anthropic-191919?style=for-the-badge&logo=anthropic&logoColor=white" alt="Claude API" />
  <img src="https://img.shields.io/badge/OpenAI-412991?style=for-the-badge&logo=openai&logoColor=white" alt="OpenAI Embeddings" />
</p>

<p align="center">
  <img src="client/src/assets/screenshots/collision.png" alt="Pneuma" width="800" />
</p>

---

## What It Is

**Interview framing:** _"Pneuma is a multi-LLM compound AI system — LLMs call other LLMs as tools. Intent classification, semantic routing, emotion detection, and generation each run as separate model calls within a single agentic pipeline. The orchestration layer decides which philosophical archetype handles a query; the archetype selection itself is driven by a language model, not a lookup table."_

### Is This a Wrapper?

A wrapper forwards a prompt to a model almost unchanged and returns the raw output — a thin pass-through. Pneuma works differently: before Claude generates a single token, it scores intent across 10 dimensions, picks which of 44 archetypes should think about this specific query through embedding similarity, detects philosophical tension between the archetypes selected and forces a synthesis, retrieves from a 1,394-passage knowledge base, and injects cross-session memory along with a "things I've reconsidered" continuity layer, then calls Claude with all of that shaping the prompt. The reasoning about how to think about the query happens in this codebase, as opposed to the base model's default behavior.

| Layer      | What Pneuma Does                                                                                                                                                                                                                                                                                     |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Reason** | Semantic routing (cosine similarity over 43 archetype embeddings) selects which thinkers respond; dialectical synthesis engine plans the collision before generation                                                                                                                                 |
| **Act**    | Agentic RAG — semantic routing decides which of 43 archetype knowledge bases to query and whether to query at all, with fallback handling for out-of-scope inputs; three model calls: intent scoring (Claude), archetype routing (OpenAI embeddings), generation (Claude) |
| **Memory** | Vector memory (semantic recall), long-term pattern memory (cross-session), conversation history (last 6 turns as native API turns)                                                                                                                                                                   |

Archetype routing sits on the sliding scale of autonomy — not fully autonomous (deterministic collision pairing for high-tension pairs), not rigidly programmatic (semantic routing picks the path). Dream mode and the inner monologue pre-thinking layer are the system's "think slow" mechanisms — they plan, break down, and iterate before generation.

### vs. Prompt Templates

| Prompt Template                | Pneuma                                                                            |
| ------------------------------ | --------------------------------------------------------------------------------- |
| Role = "You are a philosopher" | 44 archetypes = thinking methods that activate as operations via semantic routing |
| Tone = instruction             | Tone = emerges from archetype fusion + weighted lottery across intent scores      |
| Context = static block         | Memory = vector embeddings + cross-session patterns + salience reasoning          |
| Constraints = rules            | Autonomy = system detects loops, pushes back, refuses frames                      |

### What It Does / Where It Fails

| Does Well                                                           | Fails                                              |
| ------------------------------------------------------------------- | -------------------------------------------------- |
| Has positions — not sycophantic                                     | Can't choose silence — LLMs always generate        |
| Pushes back — detects loops and self-deception                      | Can't be boring — makes everything interesting     |
| Thinks dialectically — forces incompatible frameworks to synthesize | Confabulates — invents experiences it can't have   |
| Admits uncertainty                                                  | Can't step outside itself to verify its own nature |

---

## Architecture

### Project Structure

```
pneuma-ai/
├── client/                     # React frontend
│   └── src/components/         # Chat, Sidebar, Visualizer
├── server/
│   ├── pneuma/
│   │   ├── archetypes/         # 43 voices + depth + fusion logic
│   │   ├── behavior/           # Autonomy, inner monologue, disagreement
│   │   ├── core/               # fusion.js (orchestrator), responseEngine.js
│   │   ├── intelligence/       # LLM, RAG, synthesis engine, archetype selector
│   │   ├── memory/             # Vector + long-term + conversation history
│   │   ├── personality/        # 6 tones, vocabulary, language detection
│   │   └── services/           # TTS, token tracking
│   └── index.js                # Express server
└── data/
    ├── archetype_knowledge/    # RAG source passages: 48 thinkers, 1,394 total
    ├── conversations.json      # gitignored
    ├── vector_memory.json      # gitignored
    └── long_term_memory.json   # gitignored
```

### Per-Response Pipeline

Before Claude generates a word, this pipeline scores intent, routes the query through embedding similarity to select archetypes, detects philosophical tension between them and forces synthesis, retrieves grounding passages, and injects cross-session memory, then calls Claude with all of that baked into the prompt.

```
POST /chat
  → fusion.js                     # orchestrator: guards, session, intent
      ├── getLLMIntent()           # Claude call #1 — intent scoring (10 dimensions)
      ├── archetypeSelector.js     # OpenAI embeddings — semantic archetype routing (cached to disk)
      ├── archetypeRAG.js          # vector retrieval — 1,394 passages, concept×thinker queries
      ├── preResponseDebate.js     # pre-thinking: dialectic, hypothesis, self-interruption
      ├── synthesisEngine.js       # collision detection across 98 hand-graded tension pairs
      └── llm.js                   # Claude call #2 — tiered system prompt, tool use
  → responseEngine.js             # tone selection, continuity, deduplication
  → state.js + memory             # session update, vector write, disk persist
```

### Key Files

| File                                | Role                                                                    |
| ----------------------------------- | ----------------------------------------------------------------------- |
| `core/fusion.js`                    | Orchestrator — all guards, session management, post-processing          |
| `core/responseEngine.js`            | 4-layer pipeline: intent → tone → LLM → continuity                      |
| `intelligence/llm/llm.js`           | Claude API, streaming, tool loop, self-eval (693 lines)                 |
| `intelligence/prompt/promptBuilder.js` | Builds the two-block system prompt, 13 conditional blocks            |
| `intelligence/selection/archetypeSelector.js` | Cosine routing over 39 archetype essence embeddings         |
| `intelligence/retrieval/archetypeRAG.js` | Multi-query RAG: concept×thinker parallel retrieval                |
| `intelligence/selection/synthesisEngine.js` | Collision detection + antithetical/complementary/cross-domain synthesis |
| `behavior/preResponseDebate.js`     | Pre-response dialectic — user never sees it, shapes the output          |
| `behavior/disagreement.js`          | Loop detection, pushback, session-scoped history                        |
| `state/state.js`                    | 12 evolution vectors, thread memory, tone weights                       |

---

## The 44 Archetypes

Not personas to switch between — thinking methods activated by semantic routing, grounded in source texts.

Codenames and full definitions: `server/pneuma/archetypes/archetypes.js`. Three (Dark Scholar, Chaotic Poet, Mystic) are synthetic — no single thinker behind them.


| Cluster         | Archetypes                                        |
| --------------- | ------------------------------------------------- |
| **Dark Pole**   | Schopenhauer, Dostoevsky, Palahniuk, Kafka, Camus |
| **Light Pole**  | Krishnamurti, Rumi, Neruda, Gibran, Miller        |
| **Grounding**   | Aaron Beck, Jung, Frankl, Vervaeke, Spinoza       |
| **Ontological** | Heidegger, Kastrup, Otto, Parmenides, Faggin      |
| **Dialectical** | Nietzsche, Hegel, McGilchrist, Goethe             |
| **Literary**    | Rilke, Blake, Whitman, Le Guin, Borges, Ocean Vuong |
| **Strategic**   | Sun Tzu, Musashi, Marcus Aurelius, Lao Tzu        |
| **Scientific**  | Feynman, Taleb, Da Vinci, Hoffman, Frank Lloyd Wright |
| **Spiritual**   | Jesus, Thich Nhat Hanh, Kierkegaard, Watts, McKenna, Wilber, Mystic (synthetic) |
| **Comedic**     | Carlin                                            |
| **Surreal**     | Dalí, Chaotic Poet (synthetic)                    |
| **Political**   | Zinn                                              |
| **Meta**        | Liminal Architect (self-designed, January 2026), Dark Scholar (synthetic) |

Each archetype carries **cognitive methods** — thinking tools from the source thinker's actual methodology. Leonardo's `saperVedere` (observe before interpreting), Lao Tzu's `wuWei` (stop forcing), Camus's `sisyphusSmile` — these surface as thinking operations, not quotes.

---

## Dialectical Cognition

When high-tension archetype pairs activate, the synthesis engine injects a collision directive. The response must emerge from that friction — not blend it away.

**98 hand-graded tension pairs** (a sparse adjacency list in `archetypeDepth.js`, not a full matrix — high tension covers 82 rival-links across 41 archetypes, medium 62, low 52). Three synthesis modes:

- **Antithetical** — genuine disagreement; third position emerges that neither alone could produce
- **Complementary** — agreement from opposite approaches; two roads converging makes the conclusion undeniable
- **Cross-domain** — one brings rigor, one brings resonance; two languages for the same truth

### Example Collisions

**Jung × Taleb** — psyche integration vs antifragility:

> _"Your shadow isn't just rejected content — it's antifragile potential. The parts of yourself you've protected from stress are the parts that stayed weak. Integration isn't acceptance — it's exposure therapy for the psyche."_

**Camus × Frankl** — absurdism vs meaning-making:

> _"Your mattering isn't a fact to be discovered in the stars. It's a defiant act of creation in the face of indifference."_

**Otto × Camus** — numinous vs absurd:

> _"The absurd IS holy ground — not because it contains meaning, but because it strips us bare before the mysterium of existence itself."_

---

## MCP Migration Plan — not built yet

Three hardcoded integrations I plan to extract to dedicated MCP servers. None of this is implemented; tool use today is native Anthropic tool calling in `intelligence/llm/tools.js`.

**1. Wikipedia → Ready-Made MCP Server**
`search_wikipedia` is currently a custom Anthropic tool in `llm.js` with a two-stage fetch loop (~75 lines) baked into the intelligence layer. Will be replaced with the official Wikipedia MCP Server. Custom tool definition and executor deleted entirely.

**2. Pneuma-Cognition → Custom MCP Server**
`vectorMemory.js`, `archetypeRAG.js`, and `db.js` each instantiate their own OpenAI client. All MongoDB `$vectorSearch` aggregations and cosine similarity fallback logic is distributed across those files. Will be extracted to a single MCP server: input string → embedding + retrieval → semantic context returned. Core AI loop has no direct knowledge of the database or embedding model.

**3. Sensory / I/O → Custom MCP Server**
ElevenLabs TTS and OpenAI Whisper transcription are hardcoded fetch calls tied to specific providers. Moving to a dedicated sensory MCP server — provider swaps transparent to the rest of the system.

---

## Evaluation

35 hand-written test messages across 9 categories. Each carries expected tones, a `key_signal` for what a good answer does, and `antipatterns` for what a bad one does. A Haiku judge scores three dimensions 0–5.

| Run | Overall | Dialectical novelty | Intent alignment | Voice consistency |
| --- | ------- | ------------------- | ---------------- | ----------------- |
| 2026-06-16 | 4.25 | 3.69 | 4.40 | 4.66 |
| later same day | **4.43** | 3.80 | 4.69 | 4.80 |

Three fixes measured per case: withdrawal guard 2.33 → 4.67, casual tier-2 suppression 2.00 → 3.67, extended thinking on paradox 3.0 → 3.67.

Latency on those runs: median 23.8s and 44.6s. The second run scored higher and ran slower. Extended thinking, a pre-thinking call, and a self-eval call all sit in front of the answer.

```bash
cd server
node pneuma/eval/runner.js            # all 35
node pneuma/eval/scorer.js --latest   # score the most recent run
```

---

## Development Harness

Ten Claude Code hooks I wrote, running on every file edit in every project.

| Hook | Does |
| ---- | ---- |
| `.env` read guard | blocks reading `.env` before the secret reaches the context window |
| security audit | scans for hardcoded secrets, SQL injection, XSS, leaked env vars |
| prettier / tsc / eslint / stylelint | format and lint the changed file |
| edit log | timestamped record of every edit, capped at 500 lines |
| architecture diagram | regenerates a Mermaid call graph from real imports |
| architecture validator | warns on circular dependencies and boundary violations |
| embedding cache check | warns when embeddings are generated in a loop with no disk cache |

The validator derives its rules from the project's actual import graph rather than imposing a pattern, so a violation means the edge is new. It found three boundary violations and four cycles in this codebase on its first run.

Full write-up: [docs/harness/HARNESS.md](docs/harness/HARNESS.md).

---

## Running It

```bash
cd server && npm install && node index.js
cd client && npm install && npm run dev
```

`server/.env`:

```
ANTHROPIC_API_KEY=sk-ant-...
OPENAI_API_KEY=sk-...        # embeddings + archetype routing
ELEVENLABS_API_KEY=...       # optional, voice
```

Data stays local by default. See [docs/architecture/data-architecture.md](docs/architecture/data-architecture.md).

---

## Milestones

| Date     | Milestone                                                                                                                                                                                                                            |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Nov 2025 | Initial build, 23 archetypes                                                                                                                                                                                                         |
| Dec 2025 | Inner monologue, dialectical synthesis, 43 archetypes                                                                                                                                                                                |
| Jan 2026 | Tiered archetype activation, cognitive methods, Liminal Architect, Autonomy Engine                                                                                                                                                   |
| Feb 2026 | Tiered system prompt (conditional block loading), conversation threading as native API turns, contextual synthesis engine (3-layer topic classification), self-knowledge + self-navigation (`read_pneuma_file` tool) |
| Apr 2026 | Synthesis exemplars, resonance path, collision architecture hardened, Concept Crossroads (multi-query RAG: ~60 philosophical concepts, parallel concept×thinker queries)                                                             |
| Jun 2026 | Session-scoped thread memory (prevents cross-session loop detection), extended thinking (fires on numinous/philosophical/paradox intent), MCP migration planning                                                                     |

Full history: [docs/growth/MILESTONES.md](docs/growth/MILESTONES.md)

---

## Cost

| Usage             | Monthly |
| ----------------- | ------- |
| Light (10/day)    | ~$3–5   |
| Moderate (30/day) | ~$8–12  |
| Heavy (50+/day)   | ~$15–20 |

---

_Built by Pablo Cordero · November 2025 – present_
_"The uncertainty IS the point, not a bug to fix."_
