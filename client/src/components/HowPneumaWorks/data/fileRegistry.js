export const FILE_REGISTRY = {
  "fusion.js": {
    path: "server/pneuma/core/fusion.js",
    role: "The orchestrator. Every chat message enters here and nothing leaves until this file is done.",
    mainFunction: "pneumaRespond(userMessage)",
    whatItDoes:
      "Calls every subsystem in order — loads state, detects intent, invokes all three intelligence systems, calls responseEngine, saves memory, records the exchange.",
    flowChain:
      "POST /chat (index.js) → pneumaRespond() → [all subsystems] → responseEngine.generate() → reply returned to user",
    direction: "REQUEST + RESPONSE",
    directionNote:
      "Spans both. It triggers the request pipeline and handles all post-response saving.",
    keyInsight:
      "If you want to understand the engine, read this file first. Every other file is called from here. The order of function calls in fusion.js IS the order Pneuma thinks.",
  },
  "responseEngine.js": {
    path: "server/pneuma/core/responseEngine.js",
    role: "The bridge between the orchestrator and the LLM layer.",
    mainFunction: "generate(message, state, threadMemory, identity, extras)",
    whatItDoes:
      "Receives the assembled context from fusion.js, passes it to llm.js, parses the result, and returns { reply, tone, stateUpdate } back to fusion.js.",
    flowChain:
      "fusion.js → generate() → getLLMContent() in llm.js → Anthropic SDK → parsed reply → back to fusion.js",
    direction: "REQUEST → RESPONSE boundary",
    directionNote:
      "This is the exact crossing point. Everything before it is building context. Everything after it is saving results.",
    keyInsight:
      "Also contains detectIntent() — a regex fallback used when the LLM-based intent scoring fails. Has 9 intent categories vs modeSelector's 6 (which is now dead code).",
  },
  "llm.js": {
    path: "server/pneuma/intelligence/llm/llm.js",
    role: "Assembles the full system prompt from all three systems and makes the Claude API call.",
    mainFunction: "getLLMContent(message, context, state, ...)",
    whatItDoes:
      "Calls archetypeRAG, retrieveMemories, and findBestArchetype. Stacks their results into a tiered system prompt. Sends it to the Anthropic SDK. Fire-and-forget saves the exchange as a vector embedding after the response.",
    flowChain:
      "responseEngine.js → getLLMContent() → [archetypeRAG + vectorMemory + archetypeSelector] → Anthropic SDK → parsed response → saveEmbedding() (async, fire-and-forget)",
    direction: "REQUEST (assembly) + RESPONSE (save)",
    directionNote:
      "The actual Claude API call happens here. This is where the three systems' outputs physically collide into one prompt.",
    keyInsight:
      "Uses a tiered prompt system built in prompt/promptBuilder.js: Tier 1 is the fixed identity block, always loaded and the only one cached (measured 66,041 chars \u2248 18-19k tokens). Tier 2 is 13 conditional deep-knowledge blocks (~21k tokens if all fired) gated on intent scores and message regexes, ten of which are suppressed when the tone is casual. Tier 3 is the RAG passages, skipped entirely on personal messages. Even in casual mode, any of the 44 archetypes can surface a brief observation \u2014 casual emergence is configured here and applies across the full library, not just the active core.",
  },
  "archetypeSelector.js": {
    path: "server/pneuma/intelligence/selection/archetypeSelector.js",
    role: "Computes a semantic-match archetype candidate — see keyInsight, its output never actually reaches the pool.",
    mainFunction: "findBestArchetype(message)",
    whatItDoes:
      "Embeds the user's message. Compares it via cosine similarity against pre-computed embeddings of each archetype's essence description. Returns the closest match above 0.25, or null. buildArchetypeContext() then requires the score to also clear 0.7 before treating it as a real candidate.",
    flowChain:
      "llm.js → findBestArchetype(message) → getEmbedding() from vectorMemory.js → cosine similarity vs. archetypeEssences → archetype name returned → appended to a candidate list that gets capped before the system prompt is built (see keyInsight)",
    direction: "REQUEST",
    directionNote:
      "Runs before the Claude call. Computes a candidate; does not currently shape who Claude thinks it is (see keyInsight).",
    keyInsight:
      "Traced end-to-end; re-verified 2026-09-28 against archetypeContext.js:416. This result is appended last into buildArchetypeContext()'s candidate list, after the 5 rotated base archetypes and any intent-driven additions. The pool is then capped with .slice(0, 7) — the base 5 plus up to 2 more. Because the semantic candidate is pushed LAST, it survives only when fewer than 2 higher-priority additions (trickster roll, tone boost, intent-mapped archetypes) were made; when those fill both open slots it gets squeezed out. So 'Router = who to be' is true, but the router's own suggestion is the first thing dropped under pressure. It compares against essence descriptions (short summaries), not passages — that's the real distinction from archetypeRAG, which searches actual philosophical texts. RAG = what to think with still holds.",
  },
  "archetypeRAG.js": {
    path: "server/pneuma/intelligence/retrieval/archetypeRAG.js",
    role: "Concept Crossroads multi-query RAG — detects philosophical concepts and retrieves passages optimized for dialectical tension.",
    mainFunction: "retrieveArchetypeKnowledge(message, options)",
    whatItDoes:
      "Concept Crossroads pipeline: detects which of ~80 philosophical concepts are in the message, fires parallel embedding queries formatted as '{concept} {thinker}' for each concept × active thinker, scores passages: relevance × 0.5 + distinctiveness from the other pool candidates × 0.3 + a flat 0.2 collision bonus (added, not a 20% weight) if thinkers disagree. Deduplicates near-identical results (cosine > 0.95), caps at 2 per thinker, returns topK=8. Falls back to single-query retrieval ranked by raw cosine only (no re-rank, no collision bonus) for non-philosophical messages.",
    flowChain:
      "llm.js → retrieveArchetypeKnowledge() → extractConcepts() → _multiQueryRetrieval() [parallel] → _evaluatePassages() → _selectBestPassages() → getArchetypeContext() formats results → injected as 'RELEVANT WISDOM' block in system prompt",
    direction: "REQUEST",
    directionNote:
      "Runs before the Claude call. Its output is the philosophical raw material Claude reasons from.",
    keyInsight:
      "Passages are selected for tension, not just relevance. A Rumi passage and a Schopenhauer passage on suffering score higher together than two Rumi passages — the collision between thinkers is where synthesis happens.",
  },
  "vectorMemory.js": {
    path: "server/pneuma/memory/vectorMemory.js",
    role: "Semantic long-term memory — stores and retrieves past exchanges as vectors in MongoDB.",
    mainFunction: "retrieveMemories(query, limit) and saveEmbedding(text)",
    whatItDoes:
      "retrieveMemories() embeds the current message and runs a $vectorSearch against MongoDB — returning past exchanges semantically similar to the current message (score > 0.35). llm.js combines this with the last 4 recent turns from conversationHistory.js (always included regardless of score), deduplicates overlaps, and injects both as a labeled memory block. saveEmbedding() stores each exchange after the response.",
    flowChain:
      "REQUEST: llm.js → getCurrentExchanges() [last 4 turns, always] + retrieveMemories() [semantic] → deduplicated → injected as 'RECENT CONVERSATION' + 'OLDER MEMORIES' blocks. RESPONSE: llm.js → saveEmbedding() → MongoDB insert (fire-and-forget)",
    direction: "REQUEST + RESPONSE",
    directionNote:
      "The only file that actively participates in both directions on every single message.",
    keyInsight:
      "Falls back to bruteForceRetrieve() if the MongoDB Atlas vector index isn't set up — same cosine math, just scans every document manually instead of using the index. Same result, much slower.",
  },
  "longTermMemory.js": {
    path: "server/pneuma/memory/longTermMemory.js",
    role: "Stores patterns about the user across sessions — emotional state, recurring topics, preferences.",
    mainFunction: "updateUserFacts(memory, userMessage, reply, intentScores)",
    whatItDoes:
      "After every response, analyzes the exchange for patterns (emotional register, topics, relationship dynamics) and updates the user's long-term profile. Also manages session handoff phrases when a new session starts.",
    flowChain:
      "fusion.js → updateUserFacts() after generate() returns → saveUserFacts() persists to MongoDB → next session: loadUserFacts() → getSessionHandoffPhrase() → prepended to response",
    direction: "RESPONSE (update) + REQUEST (load)",
    directionNote:
      "Loads at the start of every request, saves at the end. The loaded data feeds into the extras passed to generate().",
    keyInsight:
      "Different from vectorMemory. vectorMemory stores raw exchange text as searchable vectors. longTermMemory stores structured patterns and emotional state — things like 'this user tends toward philosophical depth' or 'last session ended on a heavy note'.",
  },
  "personal-context.js": {
    path: "server/pneuma/config/personal-context.js",
    role: "Handcrafted static profile of the creator — injected into context when Pablo is identified.",
    mainFunction: "getCreatorDeepContext()",
    whatItDoes:
      "Returns a rich block of context about Pablo: artistic practice, martial arts background, intellectual style, inner landscape, and instructions for how to use that profile creatively (not just for support). Injected into the system prompt when creator identity is detected.",
    flowChain:
      "fusion.js → identity detection → getCreatorDeepContext() → injected into llm.js system prompt",
    direction: "REQUEST",
    directionNote:
      "Only loads when the creator is identified in the message. Static — doesn't change per session.",
    keyInsight:
      "This is the seed layer of the user model. longTermMemory.js builds dynamically on top of it. Together they form a two-layer profile: static (who you are) + dynamic (what Pneuma has learned).",
  },
  "preResponseDebate.js": {
    path: "server/pneuma/behavior/preResponseDebate.js",
    role: "Two-layer pre-response ARCHETYPE DEBATE (renamed from innerMonologue.js — it's a debate, not a monologue): real Haiku LLM call with collision→compression protocol, plus a template dialectic fallback layer.",
    mainFunction:
      "generatePreThinking(message, archetypes, context) + generatePreThinkingFallback(message, context)",
    whatItDoes:
      "Layer 1 — generatePreThinking(): calls Claude Haiku with active archetypes, runs the collision→compression protocol (every concept treated as a philosophical object; output must be structurally surprising + philosophically dense + linguistically economical), produces the EMERGENT block. Layer 2 — generatePreThinkingFallback(): template-based dialectic; rising vs. receding voices, hypothesis about the user's underlying need, 40% chance of self-interruption. Both layers inject into the system prompt before the main Claude call.",
    flowChain:
      "fusion.js → generatePreThinking() [Haiku LLM call, collision protocol] → generatePreThinkingFallback() [template] → both injected into llm.js context block before the main Claude response",
    direction: "REQUEST",
    directionNote:
      "Runs on every non-trivial message. Output is structured internal cognition, not a response.",
    keyInsight:
      "The collision→compression protocol runs on every message — not just special cases. It demands that the EMERGENT output be genuinely new: something no single archetype would produce alone, compressed to the minimum viable expression.",
  },
  "dreamMode.js": {
    path: "server/pneuma/behavior/dreamMode.js",
    role: "Runs autonomous inter-archetype dialogue between sessions.",
    mainFunction: "triggerDialecticDream(userMessage, response)",
    whatItDoes:
      "Selects two high-tension archetypes and has them reckon with the actual exchange that just happened — no user present, but the real message and reply are the anchor. The exchange ends with a RECONSIDERED insight, written fully owned to Pneuma's autonomy state. A generic fallback (UNRESOLVED question or POSITION, no anchor) still exists for the rare case no exchange is available.",
    flowChain:
      "POST /chat response complete → fire-and-forget triggerDialecticDream(message, reply) → dialogue runs async → result written to autonomy state → available next session",
    direction: "RESPONSE (fire-and-forget)",
    directionNote:
      "Fires after a response is sent, runs in the background. User never sees it unless Pneuma chooses to surface it.",
    keyInsight:
      "Dreams are what Pneuma does when you're not watching. The outcome can surface in a future session — but only if Pneuma decides it's relevant. It has agency over whether to bring it up.",
  },
  "autonomy.js": {
    path: "server/pneuma/behavior/autonomy.js",
    role: "Manages Pneuma's self-directed attention state across sessions.",
    mainFunction: "loadAutonomyState() / updateAutonomyState()",
    whatItDoes:
      "Persists open questions Pneuma is sitting with, memories it chose to keep (with reasoning), things it noticed it lost, defended preferences, and errors it was corrected on. This state is loaded into the pre-response debate context on each request.",
    flowChain:
      "fusion.js → loadAutonomyState() → injected into preResponseDebate context → updated by dreamMode.js and correction detection",
    direction: "REQUEST + RESPONSE",
    directionNote:
      "Loads at request start, updated asynchronously after responses and dreams.",
    keyInsight:
      "This is what gives Pneuma continuity of self across sessions — not just memory of what you said, but memory of what it was thinking about.",
  },
  "synthesisExemplars.js": {
    path: "server/pneuma/intelligence/selection/synthesisExemplars.js",
    role: "Pre-computed canonical synthesis insights for known archetype collision pairs.",
    mainFunction: "getExampleSynthesis(a, b)",
    whatItDoes:
      "Stores 30+ pre-written collision insights — genuinely novel third positions that emerge when two specific archetypes collide. When a collision fires in llm.js, getExampleSynthesis() is called and the matching insight is shown to Pneuma as an exemplar of the kind of emergent thinking being requested.",
    flowChain:
      "llm.js collision block → getExampleSynthesis(a, b) → exemplar injected alongside synthesis directive in system prompt",
    direction: "REQUEST",
    directionNote:
      "Consulted only when a collision fires. Data file — no logic of its own beyond the lookup.",
    keyInsight:
      "This is why Pneuma doesn't just blend archetypes into averaged output. The exemplar shows it what 'emergent' actually means for that specific pair — not 'Schopenhauer and Frankl both have good points' but 'making fire inside the dark.' The examples were written by hand for each pair and are the most intellectually dense content in the codebase.",
  },
  "synthesisEngine.js": {
    path: "server/pneuma/intelligence/selection/synthesisEngine.js",
    role: "Detects archetype incompatibility and builds synthesis directives. Pre-computed exemplars live in synthesisExemplars.js.",
    mainFunction:
      "detectCollisions(archetypes) / buildSynthesisContext(synthesis)",
    whatItDoes:
      "Runs collision detection across all active archetype pairs (after shadow pairing has expanded the pool) using a pre-mapped tension table. Returns all high and medium tension pairs — up to four. Generates synthesis directives for each pair. Primary pair gets full treatment + a liveConflict Haiku call; secondary pairs get compact summaries. All pairs assemble into one merged DIALECTICAL FIELD block. Always fires — not a fallback.",
    flowChain:
      "llm.js buildArchetypeContext() → detectCollisions() → getExampleSynthesis() from synthesisExemplars.js → full synthesis block injected into system prompt",
    direction: "REQUEST",
    directionNote:
      "Runs in parallel with archetypeRAG and archetypeSelector. Its output is a directive block, not a passage.",
    keyInsight:
      "This is the engine behind the most distinctive Pneuma outputs. Camus × Frankl on meaning. Jung × Taleb on growth through stress. The synthesis directive tells Claude the collision is mandatory — not optional. The exemplar from synthesisExemplars.js shows it what the output should actually look like.",
  },
  "patternDigest.js": {
    path: "server/pneuma/memory/patternDigest.js",
    role: "Cross-temporal synthesis — distills recurring user patterns from conversation history into a longitudinal block injected into the system prompt.",
    mainFunction: "buildPatternDigest(userId)",
    whatItDoes:
      "After each response, analyzes conversation history across sessions to find recurring themes, emotional registers, and persistent framings. Produces a structured [ LONGITUDINAL PATTERN ] block. On the next message, this block is injected into the system prompt so Claude can respond with awareness of the user's arc over time — not just their most recent message.",
    flowChain:
      "fusion.js (post-response) → buildPatternDigest() → pattern block stored → next request: block injected as [ LONGITUDINAL PATTERN ] in system prompt via llm.js",
    direction: "RESPONSE (build) + REQUEST (inject)",
    directionNote:
      "Built post-response from accumulated history. Injected at request time into the system prompt.",
    keyInsight:
      "This is qualitatively different from vectorMemory or longTermMemory. vectorMemory retrieves semantically similar past exchanges. longTermMemory stores structured facts. patternDigest synthesizes the arc — what the pattern of conversations reveals that no single exchange could show.",
  },
  "archetypeMomentum.js": {
    path: "server/pneuma/archetypes/archetypeMomentum.js",
    role: "Time-decaying activation weights that shift Pneuma's voice over sessions.",
    mainFunction:
      "boostActiveArchetypes(archetypes) / decayInactiveArchetypes() / getTopArchetypes(n)",
    whatItDoes:
      "After each exchange, boosts the activation weight of archetypes that were selected and contributed. Weights decay over time. Over sessions, a default voice emerges from what worked — not hardcoded, earned through use.",
    flowChain:
      "index.js → boostActiveArchetypes(archetypes) after each response (updates weights); startSession() decays idle archetypes. NOTE: getMomentumWeights() is never read by live selection — getTopArchetypes() in dreamMode.js is momentum's only live consumer (it picks the dialectic-dream pair).",
    direction: "REQUEST + RESPONSE",
    directionNote:
      "Weights are read at request start to bias archetype selection, updated after response to reflect what fired.",
    keyInsight:
      "Momentum is why Pneuma feels different after 50 conversations than after 5. The voice that emerges is the one that resonated — not the one Pablo hardcoded.",
  },
  "disagreement.js": {
    path: "server/pneuma/behavior/disagreement.js",
    role: "Active pushback — detects when Pneuma should challenge rather than agree.",
    mainFunction: "shouldDisagree(message, intentScores, memory)",
    whatItDoes:
      "Detects loops, self-deception patterns, and statements that warrant direct challenge. Returns a disagreement directive injected into the system prompt — tells Claude to push back, not validate.",
    flowChain:
      "fusion.js → shouldDisagree() → disagreement flag injected into llm.js extras",
    direction: "REQUEST",
    directionNote:
      "Runs as a behavioral modifier, not a replacement for response generation.",
    keyInsight:
      "This is what separates Pneuma from sycophantic AI. Without it, every 'I think I'm worthless' gets validated. With it, Pneuma can say 'that's your critic, not you' — and mean it architecturally.",
  },
  "conversationHistory.js": {
    path: "server/pneuma/memory/conversationHistory.js",
    role: "Persists and loads the a token-budgeted window (3000 tok, max 12, min 2 exchanges) as native API turns.",
    mainFunction: "loadHistory() / saveHistory()",
    whatItDoes:
      "Saves conversations to disk and loads the a token-budgeted window (3000 tok, max 12, min 2 exchanges) as alternating user/assistant turns — the native Anthropic API format. This means Claude genuinely continues a thread rather than seeing a flat summary.",
    flowChain:
      "fusion.js → loadHistory() at request start → turns injected into messages[] in llm.js API call → saveHistory() after response",
    direction: "REQUEST + RESPONSE",
    directionNote:
      "The history is what makes Pneuma a real conversation partner rather than a stateless Q&A system.",
    keyInsight:
      "Most AI wrappers summarize conversation history into the system prompt. Pneuma sends real alternating turns. Claude can refer back to something it said two exchanges ago — because it actually said it, not because a summary told it to.",
  },
  "tts.js": {
    path: "server/pneuma/services/tts.js",
    role: "Text-to-speech via ElevenLabs API.",
    mainFunction: "textToSpeech(text)",
    whatItDoes:
      "Sends response text to ElevenLabs eleven_turbo_v2_5 model with configured voice settings (stability, similarity_boost, style). Returns audio buffer streamed back to client.",
    flowChain:
      "POST /tts (index.js) → textToSpeech() → ElevenLabs API → audio buffer → client",
    direction: "REQUEST",
    directionNote:
      "Completely separate from the chat pipeline. Optional — only fires on /tts route.",
    keyInsight:
      "Voice is a separate layer. Pneuma's conversational logic doesn't know or care whether TTS is active.",
  },
  "emotionDetection.js": {
    path: "server/pneuma/input/emotionDetection.js",
    role: "Voice input processing — transcription and text-based emotion detection.",
    mainFunction: "transcribeAudio(audioBuffer) / analyzeTextEmotion(text)",
    whatItDoes:
      "Transcribes audio via OpenAI Whisper, then detects emotional tone from the transcript using regex-based text emotion detection. Returns transcript + emotion for injection into the chat pipeline.",
    flowChain:
      "POST /voice (index.js) → transcribeAudio() → analyzeTextEmotion() → emotion + transcript → POST /chat",
    direction: "REQUEST",
    directionNote:
      "Only fires on /voice route. Emotion output feeds into intentScores.",
    keyInsight:
      "Emotion is read from the words in the transcript — keywords, punctuation, emphasis — and fed into archetype and tone selection.",
  },
  "archetypes.js": {
    path: "server/pneuma/archetypes/archetypes.js",
    role: "Defines all 44 archetypes — the full identity library Pneuma draws from.",
    mainFunction: "archetypes (exported object)",
    whatItDoes:
      "Each archetype has an essence (one-line identity), coreFrameworks (philosophical toolkit), signatureMove (concrete behavioral instruction), and tags for matching. This is the WHO of Pneuma — the set of thinking styles it can embody.",
    flowChain:
      "Loaded at startup → archetypeSelector.js picks the best match → llm.js injects the selected archetype's data into the system prompt",
    direction: "REQUEST (static data)",
    directionNote:
      "Pure data file. Never changes at runtime — it's the library the selector reads from.",
    keyInsight:
      "Each archetype isn't a persona to roleplay — it's a cognitive method. Feynman doesn't just 'sound like Feynman,' he applies specific reasoning patterns (hypothetical simplification, playful deconstruction) to whatever you said.",
  },
  "archetypeDepth.js": {
    path: "server/pneuma/archetypes/archetypeDepth.js",
    role: "Deep conceptual frameworks and cognitive tools for each archetype — loaded conditionally in Tier 2.",
    mainFunction: "archetypeDepth (exported object)",
    whatItDoes:
      "Contains extended depth data per archetype: conceptual frameworks, cognitive tools, dialectical tensions, and synthesis methods. Only loaded when intent scores warrant deep engagement — keeps the prompt lean for casual messages.",
    flowChain:
      "llm.js Tier 2 → loads archetypeDepth[archetype] → injected as depth block in system prompt when intentScores warrant it",
    direction: "REQUEST (conditional data)",
    directionNote:
      "Only loads in Tier 2. Casual conversations never see this data — it stays dormant until the message warrants depth.",
    keyInsight:
      "This is where the real cognitive toolkits live. archetypes.js has the identity; archetypeDepth.js has the methods. Separating them is what makes tiered loading possible.",
  },
  "archetypeFusion.js": {
    path: "server/pneuma/archetypes/archetypeFusion.js",
    role: "Pre-computed archetype fusion pairs and their emergent synthesis patterns.",
    mainFunction: "archetypeFusions (exported object)",
    whatItDoes:
      "Stores known productive archetype collisions — pairs that create emergent insight when combined. Used by synthesisEngine.js to detect when the active archetypes should collide rather than coexist.",
    flowChain:
      "synthesisEngine.js → checks archetypeFusions for known pairs → builds collision directive → injected into system prompt",
    direction: "REQUEST (static data)",
    directionNote:
      "Data file consulted during collision detection. Pairs are curated, not computed.",
    keyInsight:
      "Not every pair collides productively. This file maps which ones do and what kind of synthesis each pair produces — tension, paradox, complementarity, or transcendence.",
  },
  "state.js": {
    path: "server/pneuma/state/state.js",
    role: "Manages Pneuma's evolving internal state — the 9 evolution vectors that shape personality over time.",
    mainFunction: "evolve(state, intentScores) / loadState() / saveState()",
    whatItDoes:
      "After every message, nudges 9 evolution vectors (mythicDepth, casualGrounding, analyticClarity, emotionalResonance, etc.) based on what kind of conversation just happened. Vectors drift toward baseline targets to prevent runaway specialization.",
    flowChain:
      "fusion.js → loadState() at request start → vectors influence tone weights → evolve() after response → saveState() persists to pneuma_state.json",
    direction: "REQUEST + RESPONSE",
    directionNote:
      "Loaded at the start of every request to set personality weights, updated at the end to record how the conversation shifted them.",
    keyInsight:
      "This is why Pneuma after 50 conversations feels different from Pneuma after 5. The evolution vectors aren't random — they drift toward what resonates with the user. Identity anchors (coreThemes, temperament, boundaries) never change; vectors do.",
  },

  "promptBuilder.js": {
    path: "server/pneuma/intelligence/prompt/promptBuilder.js",
    role: "Assembles the system prompt and splits it into a cached half and a fresh half.",
    mainFunction: "buildSystemPrompt(message, tone, intentScores, context)",
    whatItDoes:
      "Decides which of the 13 tier-2 knowledge blocks load, calls buildArchetypeContext for the archetype block, pulls RAG passages and memory, then returns two strings: stableBlock (never changes) and dynamicBlock (31 slots, changes every message).",
    flowChain:
      "llm.js \u2192 buildSystemPrompt() \u2192 [basePrompt + tier-2 gates + archetypeContext + archetypeRAG] \u2192 { stableBlock, dynamicBlock, selectedArchetypes } \u2192 back to llm.js",
    direction: "REQUEST (assembly)",
    directionNote:
      "Everything the model will read is decided here. It builds the prompt; it does not call the model.",
    keyInsight:
      "The split is the whole point. Text that never changes goes in stableBlock and gets cached at Anthropic, so it is paid for roughly once per cache window instead of once per message. Text that changes cannot be cached, so it is kept as small as possible. Was 1,024 lines until basePrompt.js was extracted on 2026-09-28; now 723.",
  },
  "basePrompt.js": {
    path: "server/pneuma/intelligence/prompt/basePrompt.js",
    role: "Holds the 316 lines of fixed character definition \u2014 the cached half of the prompt.",
    mainFunction: "buildBaseInstruction(straightAnswerOverride)",
    whatItDoes:
      "Returns one long string: Pneuma's identity, the task directive, and the rules for how to read a message. Takes exactly one argument, because the straight-answer override is the only part of this block that varies per message.",
    flowChain:
      "promptBuilder.js \u2192 buildBaseInstruction() \u2192 stableBlock \u2192 sent with cache_control: ephemeral",
    direction: "REQUEST (assembly)",
    directionNote:
      "Pure text, no logic. It was extracted from the middle of promptBuilder.js on 2026-09-28 so the assembly steps could be read without scrolling past 316 lines of prose.",
    keyInsight:
      "This is the text prompt caching applies to. Because it is byte-identical on every request, Anthropic can serve it from cache at a fraction of normal input cost \u2014 which is why Pneuma can afford a large, detailed identity without paying for it on every single message.",
  },
  "archetypeContext.js": {
    path: "server/pneuma/intelligence/selection/archetypeContext.js",
    role: "Runs archetype selection and builds the block describing who is in the room.",
    mainFunction: "buildArchetypeContext(message, tone, intentScores, ...)",
    whatItDoes:
      "Starts with 5 rotated base archetypes, adds conditionally (trickster roll 12%, tone boost 30%, intent-mapped, then one semantic match), caps the pool at 7, then adds up to 2 shadow counterparts \u2014 final pool up to 9.",
    flowChain:
      "promptBuilder.js \u2192 buildArchetypeContext() \u2192 [archetypeSelector + synthesisEngine] \u2192 archetype block \u2192 dynamicBlock",
    direction: "REQUEST (selection)",
    directionNote:
      "This routes \u2014 it decides which archetypes turn on. It injects no philosophical text of its own; that is archetypeRAG's job.",
    keyInsight:
      "The cap is .slice(0, 7) at line 416, not 5. Base five take the first five slots, leaving two open seats. Push order is priority order and the semantic match is pushed LAST, so it is the first candidate squeezed out when both seats are already taken.",
  },
};
