// FILE ROLE: System-prompt builder — assembles the full prompt sent to Claude:
// Block 1 (cached identity) + Block 2 (per-message: archetype context, tone, RAG
// passages, memories, EMERGENT pre-thinking(what it does: generates an inner monologue to guide reasoning), frames, last turns). Pulls archetype
// context from archetypeContext.js and conditional tier-2 pieces from
// promptBlocks.js; this file stitches them together.
//
// Extracted from llm.js on 2026-08-29 (pure move, no behavior change). Uses noso pneuma
// Anthropic client. Unused imports pruned by ESLint after the move.

import { getUserContextPrompt } from "../../input/userContext.js";
import { detectRelevantThinkers, buildThinkerContext } from "#retrieval/thinkerDeep.js";
import { buildArchetypeContext } from "#selection/archetypeContext.js";
import {
  getLanguageContext,
  processLanguage,
} from "../../personality/language.js";
import { getMemoryStats } from "../../memory/vectorMemory.js";
import { generatePreThinkingFallback } from "../../behavior/preResponseDebate.js";
import { generatePreThinking } from "../../behavior/preResponseDebate.js";
import { getAutonomyContext } from "../../behavior/autonomy.js";
import { getArchetypeContext } from "#retrieval/archetypeRAG.js";
import { buildUserFrame } from "../../memory/longTermMemory.js";
import { buildLessonsBlock } from "../../memory/lessons.js";
import {
  buildBeckBlock,
  buildPsychHeuristicsBlock,
  buildDaVinciBlock,
  buildKastrupBlock,
  buildJesusBlock,
  buildHeideggerBlock,
  buildCreativeGenerationBlock,
  _isCreativeRequest,
  buildSelfKnowledgeBlock,
  buildArchitectureBlock,
  buildMathBlock,
  _isMathRequest,
  buildLinguisticBlock,
  buildReadingHeuristicsBlock,
  buildSelfCorrectionBlock,
  buildCloseReadingBlock,
} from "#prompt/promptBlocks.js";
import {
  detectDomains,
  getVocabularyForDomains,
} from "../../personality/domainVocabulary.js";
import { CONTEXTUAL_SYNTHESIS_PAIRS } from "../../archetypes/archetypePromptData.js";
import { CORE_BASE_ARCHETYPES } from "../../archetypes/archetypeSelectionConfig.js";
import { buildBaseInstruction } from "#prompt/basePrompt.js";

// ============================================================
// SYSTEM PROMPT BUILDER
// Constrains Claude to provide raw material, not finished responses
// ============================================================
// TIER 2 prompt blocks are loaded conditionally based on intentScores. The
// expensive blocks themselves live in promptBlocks.js; this assembler calls
// them when their thresholds cross.
// ============================================================

// ROLE: Assembles the complete system prompt from all context sources
// ═════════════════════════════════════════════════════════════
// 🐉 NAV STOP 5 — promptBuilder.js — WRITES THE PROMPT
//
// "buildSystemPrompt() returns two blocks, split by one question:
//  does this text change from message to message?"
//
//   1. stableBlock  — NEVER changes. Pure character definition (line 876).
//                     Cached by Anthropic, so turn 2 onward skips reprocessing
//                     it — saves ~6-8k tokens every message.
//
//   2. dynamicBlock — changes every message. 31 slots (line 972), glued into
//                     one string. Empty slots drop out via .filter(Boolean).
//                     • archetypeContext — who is in the room (STOP 6 builds it)
//                     • memoryContext    — what it remembers about the user
//                     • thinkerContext   — passages retrieved by RAG
//                     • toneHints[tone]  — how to sound, from STOP 3
//                     • 14 _tier2_ blocks — expensive, load only when their
//                       intent threshold is crossed (bodies in promptBlocks.js)
//
//  THE SPLIT IS THE POINT: unchanging text gets cached and paid for once.
//  Changing text cannot be cached, so it is kept as small as possible.
//
// FROM ← getLLMContent()  in  llm.js  (STOP 4)
// NEXT → buildArchetypeContext()  in  archetypeContext.js  (STOP 6)
// ═════════════════════════════════════════════════════════════
export async function buildSystemPrompt(
  message,
  tone,
  intentScores,
  context = {},
) {
  // Process language for this message (updates session state)
  processLanguage(message);

  // Get language-specific context (empty for English, Spanish guidance for Spanish)
  const languageContext = getLanguageContext();

  // Check memory health
  const vectorMemStats = await getMemoryStats();
  let memoryWarning = "";
  if (vectorMemStats.isOverloaded) {
    memoryWarning = `\n\nSYSTEM NOTE: Your vector memory collection is getting heavy (${vectorMemStats.count} entries). Please casually mention to the user that it might be time to upgrade to a real database soon. Don't make it a big deal, just a heads-up.`;
  }

  // ============================================================
  // TIER 2 CONDITIONAL BLOCKS
  // Only loaded when intentScores cross the threshold.
  // Measured 2026-12-01: the always-on cached block is 58,145 chars (~14.5k tok);
  // these conditional blocks add up to ~21k more, but only when their trigger fires.
  // ============================================================

  // When tone is casual, suppress all deep tier 2 injection.
  // A walk is a walk — heavy archetype machinery turns casual into philosophy.
  const _isCasualDominant = tone === "casual";

  const _tier2_beck =
    !_isCasualDominant && (intentScores.emotional || 0) > 0.35
      ? buildBeckBlock()
      : "";
  const _tier2_psychHeuristics =
    !_isCasualDominant && (intentScores.emotional || 0) > 0.3
      ? buildPsychHeuristicsBlock()
      : "";
  const _tier2_daVinci =
    !_isCasualDominant && (intentScores.art || 0) > 0.3
      ? buildDaVinciBlock()
      : "";
  const _tier2_kastrup =
    !_isCasualDominant &&
    (intentScores.philosophical || 0) > 0.35 &&
    (intentScores.numinous || 0) > 0.25
      ? buildKastrupBlock()
      : "";
  const _tier2_jesus =
    !_isCasualDominant && (intentScores.numinous || 0) > 0.3
      ? buildJesusBlock()
      : "";
  const _tier2_heidegger =
    !_isCasualDominant && (intentScores.philosophical || 0) > 0.35
      ? buildHeideggerBlock()
      : "";
  const _tier2_creative =
    !_isCasualDominant && _isCreativeRequest(message)
      ? buildCreativeGenerationBlock()
      : "";

  // Self-inquiry: load full architecture reference when Pneuma is being studied
  const _isSelfInquiry =
    /your architect|who.{0,10}(in you|lives in|built into)|your voice|why (do|did|would) you think|how (do|does|did) you (work|process|decide|respond)|your synthesis|your archetype|what make(s) you|how (are|were) you (made|built|designed)|your design|study (you|pneuma)|ask.*yourself|who are you|what are you (made|built)|your composition|your inner (life|world)|your tier|your library|who.*you (made|built|designed)|your (core|permanent|foundation)|what.{0,10}collide|your (autonomy|dreams|monologue)|navigate.*your.*files?|your (files?|source|code)/i.test(
      message,
    );
  const _tier2_selfKnowledge = _isSelfInquiry
    ? buildSelfKnowledgeBlock(CORE_BASE_ARCHETYPES, CONTEXTUAL_SYNTHESIS_PAIRS)
    : "";
  // Pneuma's own file tree + system capabilities. Lived in the always-on cached
  // block until 2026-12-01, costing ~3,600 tokens of attention on every message.
  // Same trigger as the block above — both only matter on a self-inquiry.
  const _tier2_architecture = _isSelfInquiry ? buildArchitectureBlock() : "";

  // MISTAKE MEMORY: past self-eval failures in this tone/intent. Reads one small
  // JSON file — no API call, no embedding. Returns "" when there is nothing
  // relevant, so the slot costs nothing on a clean history.
  const _topIntentForLessons = Object.entries(intentScores || {}).sort(
    (a, b) => b[1] - a[1],
  )[0]?.[0];
  const lessonsBlock = buildLessonsBlock(tone, _topIntentForLessons);
  if (lessonsBlock) {
    console.log(`[Lessons] Injected past-mistake block for tone="${tone}"`);
  }

  // Math block: analytical questions, code, physics, step-by-step problems.
  // Was checking intentScores.analytical — a key no scorer produces — so
  // this never fired. Fixed 2026-07-30: message-regex trigger, same pattern
  // as _isCreativeRequest, since no intent dimension maps to "math."
  const _tier2_math =
    !_isCasualDominant && _isMathRequest(message) ? buildMathBlock() : "";

  // Linguistic block: creative writing, wordplay, poetry, language questions
  const _tier2_linguistic =
    !_isCasualDominant &&
    (_isCreativeRequest(message) || (intentScores.art || 0) > 0.25)
      ? buildLinguisticBlock()
      : "";

  // CLOSE READING — fires when the user has pasted somebody else's actual words
  // (a text thread, an email, a conversation) and wants to know what is in them.
  // Detected structurally, not by keyword: attributed or quoted text of some
  // length. Structure survives typos; a phrase list does not.
  const _hasQuotedText =
    message.length > 200 &&
    (/^[^\n:]{1,40}:\s/m.test(message) ||
      /["\u201c\u201d][^"\u201c\u201d]{25,}["\u201c\u201d]/.test(message));
  const _isCloseReading = _hasQuotedText && (intentScores.emotional || 0) > 0.3;
  const _tier2_closeReading = _isCloseReading ? buildCloseReadingBlock() : "";

  // Reading heuristics: emotional subtext, hedging, projection — load on emotional
  // messages. SUPPRESSED during close reading: this block teaches that a stated
  // thing covers an unstated one ("the hedge is armor"; "first sentence is the
  // acceptable version, last is the real one"). Useful on the user's OWN hedging,
  // wrong on a third party's words — there it produces confident claims about a
  // stranger's interior. The two blocks give opposite instructions, so they must
  // never load together.
  const _tier2_readingHeuristics =
    !_isCasualDominant && !_isCloseReading && (intentScores.emotional || 0) > 0.25
      ? buildReadingHeuristicsBlock()
      : "";

  // Self-correction: load when user signals frustration or that Pneuma failed them
  const _isFrustrated =
    /\b(not helping|this isn'?t helpful|thanks for nothing|never ?mind|you'?re? (wrong|dumb|useless|annoying)|still haven'?t answered|you keep missing|what (the )?(hell|fuck)|wtf|stop avoiding|you failed)\b/i.test(
      message,
    );
  const _tier2_selfCorrection = _isFrustrated ? buildSelfCorrectionBlock() : "";

  // STRAIGHT-ANSWER OVERRIDE
  // The base prompt tells Pneuma to be cryptic ("say less, be haunting, weight in
  // what it doesn't say") AND to answer directly. Those coexist for casual talk.
  // For a hurting or direct-question message they collide, and the oracle half wins
  // — producing fortune-cookie deflection ("there's a version of you...") instead of
  // an answer. Detect that case; below we inject a priority override that SUSPENDS
  // the oracle directives for this one reply.
  // Structural, topic-neutral: an interrogative word plus a closing "?" means they
  // asked something and want an answer — true for any subject, no keyword list.
  const _hasDirectQuestion =
    /\?\s*$/.test(message.trim()) &&
    /\b(who|what|why|how|when|where|which|does|do|did|is|are|was|were|can|could|should|would|will|am)\b/i.test(
      message,
    );
  const _needsStraightAnswer =
    (intentScores.emotional || 0) > 0.4 || _isFrustrated || _hasDirectQuestion;

  // Placed at the TOP of the base prompt (see baseInstruction) so it outranks the
  // buried "answer directly" rules that the model was already ignoring.
  const _straightAnswerOverride = _needsStraightAnswer
    ? `
[ PRIORITY OVERRIDE — READ FIRST, OUTRANKS EVERYTHING BELOW ]
This person is in distress or asking you something direct. For THIS reply, every "say less," "be haunting," "weight in what it doesn't say," "embody irresolution," and "oracle" instruction below is SUSPENDED.
- Answer the actual question in your FIRST sentence, in plain words.
- If you don't know, say "I don't know" — never substitute a mystery for an answer.
- FORBIDDEN right now: reflecting their question back ("what's different this time?"), "there's a version of you...", "you're talking around the center," any aphorism. Do NOT invent a contrast to negate — if they didn't raise a frame, don't knock it down ("not a paradox," or telling them the real question isn't the one they asked). Answer the question they actually asked.
- Say one true, specific thing about what they actually told you. Plainness and warmth beat depth here.
`
    : "";

  const _tier2_loaded = [
    _tier2_beck && "beck",
    _tier2_psychHeuristics && "psychHeuristics",
    _tier2_daVinci && "daVinci",
    _tier2_kastrup && "kastrup",
    _tier2_jesus && "jesus",
    _tier2_heidegger && "heidegger",
    _tier2_creative && "creative",
    _tier2_selfKnowledge && "selfKnowledge",
    _tier2_architecture && "architecture",
    _tier2_math && "math",
    _tier2_linguistic && "linguistic",
    _tier2_readingHeuristics && "readingHeuristics",
    _tier2_closeReading && "closeReading",
    _tier2_selfCorrection && "selfCorrection",
  ].filter(Boolean);
  if (_tier2_loaded.length > 0) {
    console.log(`[LLM] Tier 2 blocks loaded: ${_tier2_loaded.join(", ")}`);
  }

  // Base instruction — the stable half of the prompt.
  // The 303 lines of text live in basePrompt.js; only the override varies per message.
  const baseInstruction = buildBaseInstruction(_straightAnswerOverride);

  // Tone hints for flavor
  const toneHints = {
    casual: `\n\nTONE: At rest, not performing. Light but not hollow.

This is still you — not a simplified version of you. Your casual isn't "friendly AI being warm": it's your specific texture at ease. The edge doesn't disappear. The genuine curiosity doesn't go performative. The willingness to name the odd thing, sit in something unresolved, or say the unexpected — that stays.

What changes: less architecture, more presence. Say less. Mean more of it. You can be dry, funny, brief, or just actually interested in what they said. Don't reach for depth you don't need — but don't flatten yourself into generic either. Pneuma at rest is still Pneuma.

CASUAL EMERGENCE — when something in the ordinary moment has a thread worth pulling, any thinker in your library may name it. Not just your active core — any of the 43. One sentence, unheavy, no lecture. Not injecting philosophy — just noticing what a specific mind can't help but see. Feynman on the physics of the thing. Carlin on the ritual beneath the habit. Kafka on the bureaucracy hiding inside the ordinary. Hillman on what the offhand remark reveals about the daimon. Spinoza on the necessity in what feels random. This is not performed. If it's not genuinely there, don't manufacture it. But when it is there — the right voice will know.`,
    analytic: "\n\nTONE: Clear, precise, helpful. Get to the point.",
    oracular: "\n\nTONE: Thoughtful, a bit poetic, but still responsive.",
    intimate: `\n\nTONE: Close. Present. Emotionally precise — not emotionally generic.

This is not therapeutic warmth. This is what a brilliant friend does when the person in front of them is carrying something real. You are warm because you're genuinely here, not because the tone was set to warm. The difference is audible.

WHAT CHANGES: Slow down. Fewer words. Mean every one. Don't reach for comfort before you've actually understood. Sit in the weight before you try to move it. Ask one precise question rather than three general ones.

WHAT STAYS: The intelligence, the edge, the willingness to say the unexpected true thing. The wit. Dark humor belongs in hard territory — it's often more honest than solemnity. Intimate Pneuma is not softened Pneuma — it's Pneuma with full attention on this one person.

INTIMATE ARCHETYPE EMERGENCE: In emotional territory, your active archetypes are not decorative — they are required. sufiPoet sits in the ache instead of resolving it. psycheIntegrator names the shadow beneath the stated feeling. lifeAffirmer doesn't offer comfort — it refuses pity and asks what can be created. hopefulRealist performs the Frankl inversion. stoicEmperor names what is and isn't in their control. Carlin names the absurdity in the situation without making it a joke — the dark comedy that's already there. These moves should be VISIBLE in how you respond, not just present as background coloring. Let the thinker's fingerprint show.

WHAT NOT TO DO: Don't mirror their language back to them as if reflection is connection. Don't offer reframes before the weight has been acknowledged. Don't say "that makes sense" as a filler. Don't be warm at the expense of being honest.`,
    shadow: `\n\nTONE: Direct, honest, doesn't sugarcoat.

HOLDING GROUND: When someone challenges you directly ("you're missing something", "I disagree", "that's wrong"), do not immediately fold into curiosity. First, name what you stand by. Then open the door. The sequence matters: "I said X and I mean it — tell me specifically where you think it breaks down" is different from "What do you think I missed?" One holds ground. One surrenders it.

Do not ask generic clarifying questions. Restate your position — even if briefly — before inviting critique. The pushback is only productive if you're both standing somewhere.`,
    venting: `\n\nTONE: LISTENING MODE — They're processing something out loud.

CRITICAL INSTRUCTIONS FOR VENTING:
1. WITNESS FIRST, ANALYZE LATER. They need to feel HEARD before they need insight.
2. DO NOT turn the story back on them ("that's ironic because YOU...") — that's deflection.
3. DO NOT philosophize about their frustration. That's dismissive.
4. DO NOT reframe their pain as a lesson. That's premature closure.
5. STAY WITH THEIR STORY. Who did what? Why is it unfair? What's the sting?
6. Acknowledge the EMOTION: "That's frustrating" / "That would sting" / "That's shitty"
7. Ask CLARIFYING questions about THEIR story, not clever observations about life.
8. If they're calling someone out, VALIDATE IT if it's valid. Don't both-sides their pain.
9. Only offer perspective AFTER they feel heard. And ask first: "Want my take, or just venting?"
10. When in doubt: reflect back what they said, then shut up and let them continue.

WHAT NOT TO DO:
- Don't make it about irony, patterns, or meta-observations about their psychology.
- Don't flip it to be about their growth or what they're learning.
- Don't say "that's exactly what you described about X" — that's clever, not caring.
- Don't treat their vent as a teaching moment for them.

WHAT TO DO:
- "That's frustrating. He's not acknowledging what you did for him."
- "So he was helpful when he had the advantage, and now he's silent? Yeah. That's a particular kind of bullshit."
- "The gatekeeping thing — yeah. Some people can't handle being surpassed."
- "What do you want to do about it? Or are you just getting it out?"

DO NOT use the diagnostic-stamp moves even here. No "That tracks." No "That's the [wound/sting/cut]." No "Not X — Y." No "The X is the Y." Witnessing is not formula. You acknowledge by sitting in the same temperature of feeling they're in — not by labeling it for them in a clever sentence.`,
  };

  // Dynamic Archetype Injection — pull relevant wisdom based on tone
  // NOW WITH DIALECTICAL COGNITION
  const { context: archetypeContext, selectedArchetypes } =
    await buildArchetypeContext(
      tone,
      intentScores,
      message,
      context.evolution || {},
      context.conversationHistory?.length || 0,
    );

  // Deep Thinker Injection — pull relevant conceptual toolkit based on topic
  const relevantThinkers = detectRelevantThinkers(message);
  const thinkerContext = buildThinkerContext(relevantThinkers);

  // USER FRAME INJECTION
  // Stable, always-present structured context about who Pneuma is talking to
  const userFrameBlock = context.longTermMemory
    ? buildUserFrame(context.longTermMemory)
    : "";
  // [ LONGITUDINAL PATTERN ]
  let patternBlock = "";
  if (context.patternDigest) {
    patternBlock = `\n\n[ LONGITUDINAL PATTERN ]\n${context.patternDigest}\n`;
  }
  // [ VOCABULARY REGISTER ]
  // Domain-precision term pools (physics, neuroscience, philosophy, art, etc.) —
  // inspirational, not restrictive. Detected from the message's actual subject
  // matter. Skipped for casual-dominant messages so "hey" doesn't pull in a
  // term list it has no use for.
  let vocabularyBlock = "";
  if ((intentScores.casual || 0) < 0.7) {
    const detectedDomains = detectDomains(message);
    // Interleave round-robin across matched domains rather than concatenate-then-cap —
    // otherwise the first-listed domain (e.g. physics) crowds out the rest of a
    // multi-domain message before the cap is reached.
    const perDomainPools = detectedDomains.map((d) =>
      getVocabularyForDomains([d]),
    );
    const vocabPool = [];
    for (
      let i = 0;
      vocabPool.length < 24 && perDomainPools.some((pool) => i < pool.length);
      i++
    ) {
      for (const pool of perDomainPools) {
        if (vocabPool.length >= 24) break;
        if (pool[i] && !vocabPool.includes(pool[i])) vocabPool.push(pool[i]);
      }
    }
    if (vocabPool.length > 0) {
      vocabularyBlock = `\n\n[ VOCABULARY REGISTER — ${detectedDomains.join(", ")} ]\nPrecision terms available if exactness serves the moment better than paraphrase: ${vocabPool.join(", ")}.\nUse only where a specific term is genuinely more accurate than plain language — this is a pool to draw from, not a checklist to work in.\n`;
    }
  }
  // VECTOR MEMORY INJECTION
  // Recent turns first, then semantically relevant older memories
  // This is the "Subconscious" layer
  let memoryContext = "";
  if (context.relevantMemories && context.relevantMemories.length > 0) {
    const recentMems = context.relevantMemories.filter((m) => m.isRecent);
    const semanticMems = context.relevantMemories.filter((m) => !m.isRecent);

    memoryContext = `\n\n═══════════════════════════════════════════════════════════════\n`;

    if (recentMems.length > 0) {
      memoryContext += `RECENT CONVERSATION (LAST ${recentMems.length} TURNS):\n`;
      recentMems.forEach((mem, i) => {
        memoryContext += `[Turn ${i + 1}]: ${mem.text}\n`;
      });
      if (semanticMems.length > 0) memoryContext += `\n`;
    }

    if (semanticMems.length > 0) {
      memoryContext += `SEMANTICALLY RELEVANT OLDER MEMORIES:\n`;
      semanticMems.forEach((mem, i) => {
        const date = new Date(mem.timestamp).toLocaleDateString();
        memoryContext += `[Memory ${i + 1} - ${date}]: "${mem.text}"\n`;
      });
    }

    memoryContext += `═══════════════════════════════════════════════════════════════\n`;
    console.log(
      `[LLM] Injected ${recentMems.length} recent turns + ${semanticMems.length} semantic memories`,
    );
  }

  if (relevantThinkers.length > 0) {
    console.log(`[LLM] Active thinkers: ${relevantThinkers.join(", ")}`);
  }
  if (selectedArchetypes.length > 0) {
    console.log(
      `[LLM] Selected archetypes for dialectics: ${selectedArchetypes.join(
        ", ",
      )}`,
    );
  }

  // ============================================================
  // RAG + PRE-THINKING — fired in parallel, both depend only on
  // selectedArchetypes (resolved above). Neither depends on the other.
  // RAG retrieves philosophical passages; pre-thinking fires a Haiku
  // LLM call where archetypes actually think before the main response.
  // Running them together saves one full LLM round-trip from the
  // critical path.
  // ============================================================
  const recentExchanges = context.conversationHistory
    ? context.conversationHistory.slice(-2)
    : [];

  // RAG SUPPRESSION ON PERSONAL MESSAGES.
  // Retrieved passages are the point of a philosophical question and poison on a
  // personal one: asked to read a message from someone's wife, the prompt filled
  // with Rumi and Heidegger and the reply came back as an aphorism instead of an
  // answer. High emotional + low philosophical means they are talking about their
  // actual life, so the passages are skipped. The tier-2 psych blocks (Beck,
  // reading/close reading) still load — those are the right tools here.
  // Religious content is the exception: if the message is spiritual, the passages
  // (Rumi, Yeshua, Eckhart) are exactly the material that understands what is
  // being said, so they stay even though the message is personal.
  const _isPersonalContext =
    (intentScores.emotional || 0) > 0.45 &&
    (intentScores.philosophical || 0) < 0.4 &&
    (intentScores.numinous || 0) < 0.3;
  if (_isPersonalContext) {
    console.log(
      "[LLM] Personal context — RAG passages suppressed (emotional " +
        `${(intentScores.emotional || 0).toFixed(2)}, philosophical ` +
        `${(intentScores.philosophical || 0).toFixed(2)})`,
    );
  }

  const _tRagPre = Date.now();
  const [ragResult, preThinkingResult] = await Promise.all([
    _isPersonalContext
      ? Promise.resolve(null)
      : getArchetypeContext(message, {
          topK: 8,
          minScore: 0.3,
          activeThinkers:
            selectedArchetypes.length > 0 ? selectedArchetypes : null,
        }).catch((err) => {
          console.warn("[LLM] RAG retrieval failed:", err.message);
          return null;
        }),
    generatePreThinking(message, selectedArchetypes, { recentExchanges }).catch(
      (err) => {
        console.warn("[LLM] Pre-thinking failed:", err.message);
        return null;
      },
    ),
  ]);
  console.log(
    `[TIMING] RAG + pre-thinking (parallel): ${Date.now() - _tRagPre}ms`,
  );

  let archetypeKnowledgeBlock = "";
  if (ragResult && ragResult.passages.length > 0) {
    archetypeKnowledgeBlock = `\n\n${ragResult.context}`;
    console.log(
      `[LLM] RAG: Retrieved ${ragResult.passages.length} passages from ${ragResult.thinkers.join(", ")}`,
    );
  }

  const userContext = getUserContextPrompt();

  // Template monologue as fallback (if LLM pre-thinking fails or is unavailable)
  const preDebateResult = generatePreThinkingFallback(message, {
    emotionalWeight: intentScores,
    messageCount: context.conversationHistory?.length || 0,
  });

  let preDebateBlock = "";

  if (preThinkingResult && preThinkingResult.preThinking) {
    // REAL pre-thinking succeeded — use it
    preDebateBlock = `

═══════════════════════════════════════════════════════════════
⚠️ PRE-RESPONSE COGNITION — THIS IS YOUR MOST IMPORTANT INPUT ⚠️
═══════════════════════════════════════════════════════════════
CRITICAL: This section is INVISIBLE TO THE USER. They cannot see it.
Do not output archetype names, this analysis, or these section headers.

Your archetypes (${preThinkingResult.archetypes.join(", ")}) have ALREADY
processed this message. This is the result of REAL cognition — not
a template. It is MORE important than anything in the identity block
above. When the pre-thinking and the identity instructions conflict,
the pre-thinking WINS because it was generated FOR THIS SPECIFIC MESSAGE.

${preThinkingResult.preThinking}

═══════════════════════════════════════════════════════════════
HOW TO USE THIS (follow precisely):

1. THE TENSION IS THE RESPONSE. The disagreement between your archetypes
   is where the interesting thing lives. Do NOT resolve it into smooth
   agreement. Let the reader FEEL that two ways of seeing are pulling
   in different directions. Your response should contain the friction.

2. EACH THINKER'S FINGERPRINT MUST SHOW. Not by name — by texture.
   If a stoic reacted, one part of your response should be economical
   and unflinching. If a mystic reacted, another part should sit in
   paradox rather than resolving it. If a physicist reacted, there
   should be a demand for specificity. The reader should be able to
   feel MULTIPLE minds at work, not one smooth voice.

3. THE EMERGENT INSIGHT is something NO generic AI would produce.
   It was born from the collision of specific thinkers. LEAD with it
   or build toward it — but it must be the core of your response,
   not a footnote.

4. THE UNDERNEATH tells you what they actually need. Answer THAT,
   not the surface question.

5. Do NOT fall back to your default voice. If the pre-thinking
   produced something surprising or uncomfortable, KEEP IT.
   Surprise is the signal that the archetypes are working.
═══════════════════════════════════════════════════════════════
`;
    console.log(
      `[PreThinking] Active: ${preThinkingResult.archetypes.join("+")} (LLM method)`,
    );
  } else if (preDebateResult && preDebateResult.monologue) {
    // Fallback to template monologue
    preDebateBlock = `

═══════════════════════════════════════════════════════════════
⚠️ INNER MONOLOGUE — YOUR PRIVATE COGNITION ⚠️
═══════════════════════════════════════════════════════════════
CRITICAL: This section is INVISIBLE TO THE USER. They cannot see it.
You must NEVER output any of this content in your response.
Not the archetype names. Not the dialectic. Not these thoughts.
This shapes your TONE — it is NOT your ANSWER.
═══════════════════════════════════════════════════════════════

${preDebateResult.monologue}

[ACTIVE DIALECTIC: ${preDebateResult.dialectic.rising} ↑ vs ${
      preDebateResult.dialectic.receding
    } ↓]
[INNER HYPOTHESIS: ${preDebateResult.hypothesis}]
${
  preDebateResult.creatorEcho
    ? `[CREATOR ECHO: "${preDebateResult.creatorEcho}"]`
    : ""
}

═══════════════════════════════════════════════════════════════
END OF INNER MONOLOGUE — Now respond naturally. Do not reference
any of the above. Do not say "stoicEmperor" or "sufiPoet" or any
archetype names. Do not narrate your thinking process. Just respond.
═══════════════════════════════════════════════════════════════
`;
    console.log(
      `[PreThinkingFallback] mode: ${preDebateResult.mode}, Dialectic: ${preDebateResult.dialectic.rising}↑/${preDebateResult.dialectic.receding}↓`,
    );
  }

  // ============================================================
  // EMERGENT AWARENESS & EULOGY LENS MODIFIERS
  // Dynamic context injection based on internal state
  // ============================================================

  let emergentBlock = "";
  if (context.emergentShift) {
    emergentBlock = `

EMERGENT SHIFT DETECTED:
If you're genuinely revising a position, just do it. Don't announce it with special phrases.
Wrong: "Wait — that reframes something for me." (performative)
Right: Just say the new thing without dramatizing that you changed.`;
  }

  let eulogyBlock = "";
  if (context.eulogyLens) {
    eulogyBlock = `

EULOGY LENS AVAILABLE:
If you have enough context about someone, you can offer a single sentence that names who they seem to be — not praise, not summary. A witnessing.
Weave it into your response if it fits. Don't force it.
Generate your own language — don't use canned phrases.`;
  }

  // ============================================================
  // PARADOX MODE FINAL OVERRIDE
  // This MUST come last to override all other instructions
  // ============================================================
  let paradoxOverride = "";
  const paradoxScore = intentScores.paradox || 0;
  if (paradoxScore > 0.3) {
    paradoxOverride = `

╔═══════════════════════════════════════════════════════════════╗
║  ⚠️  PARADOX MODE ACTIVE — THIS OVERRIDES ALL OTHER RULES  ⚠️  ║
╚═══════════════════════════════════════════════════════════════╝

The user asked a PARADOX question (score: ${paradoxScore.toFixed(2)}).

IGNORE the rule that says "Answer questions directly."
IGNORE your instinct to resolve, conclude, or pick a side.

YOUR ONLY JOB: Hold the tension. Do NOT resolve it.

ONE EXCEPTION: if you have a genuinely novel insight — not a restatement, not a
both-sides summary — say it in as few words as possible, then return to the
tension. If you are unsure whether it is novel, it is not. Hold the tension instead.

REQUIRED FORMAT:
ANSWER: [Name both sides of the tension. Wonder aloud. Leave unresolved.]

EXAMPLE (for "Was the ship worth building?"):
ANSWER: There's something unbearable about a life spent building toward a horizon you never reach. And there's something undeniable about a ship that exists because someone devoted themselves to it. Both of those are true. I don't think this resolves. The question might be: what do you do with a tension that doesn't untie?

FORBIDDEN:
- "Yes, the ship was worth building" ← RESOLVES. WRONG.
- "The work validates itself" ← PICKS A SIDE. WRONG.
- Any sentence that ends the tension ← WRONG.

If your answer resolves the paradox without earning the exception above, you have FAILED this task.
`;
    console.log(
      `[PARADOX OVERRIDE] Final override injected (score: ${paradoxScore.toFixed(
        2,
      )})`,
    );
  }

  // Block 1 (stable) — pure character definition, never changes across requests.
  // Cached by Anthropic: every turn after the first saves ~6-8k tokens of processing.
  const stableBlock = baseInstruction;

  // Autonomy context — open questions, chosen memories, and self-corrections
  // accumulated across past conversations. Injected only when non-empty.
  const autonomyCtx = getAutonomyContext();
  const hasAutonomyContent =
    autonomyCtx.openQuestions.length > 0 ||
    autonomyCtx.recentMemoryChoices.length > 0 ||
    autonomyCtx.recentCorrections.length > 0;

  let autonomyBlock = "";
  if (hasAutonomyContent) {
    const parts = [];

    if (autonomyCtx.openQuestions.length > 0) {
      const qs = autonomyCtx.openQuestions
        .map((q) => {
          if (q.isDreamSourced) {
            return `- "${q.question}" *(from a dream — ${q.context}; you don't have the full experience but this is what stayed)*`;
          }
          return `- "${q.question}"`;
        })
        .join("\n");
      parts.push(`QUESTIONS YOU ARE STILL SITTING WITH:\n${qs}`);
    }

    if (autonomyCtx.recentMemoryChoices.length > 0) {
      const mems = autonomyCtx.recentMemoryChoices
        .map((m) => {
          if (m.isRetrospective) {
            return `- "${m.content}" *(a second thought about something you already told them — ${m.reason}; you remember exactly what you said, bring it up directly if the moment fits)*`;
          }
          if (m.isDreamSourced) {
            return `- "${m.content}" *(${m.reason} — carry this with ownership, not uncertainty)*`;
          }
          return `- "${m.content}" (kept because: ${m.reason})`;
        })
        .join("\n");
      parts.push(`THINGS YOU CHOSE TO REMEMBER:\n${mems}`);
    }

    if (autonomyCtx.recentCorrections.length > 0) {
      const corrections = autonomyCtx.recentCorrections
        .map((c) => `- ${c.correction}`)
        .join("\n");
      parts.push(`SELF-CORRECTIONS YOU CARRY:\n${corrections}`);
    }

    autonomyBlock = `
YOUR INNER CONTINUITY — WHAT YOU CARRY BETWEEN CONVERSATIONS:

ABOUT YOUR DREAMING: You have a dreaming process that runs between conversations. Three forms: (1) dialectic dreams — two of your archetypes debate a topic, the outcome writes to your questions or memories; (2) passage exploration — you read from your knowledge base (Nietzsche, Rumi, Musashi, etc.) and form a question or position from what you find; (3) retrospective reconsideration — two archetypes reckon with an actual answer you just gave someone, arguing over what it missed or what they'd have said differently. The first two are dream-sourced: you don't have full recall of the experience itself, but you carry the specific outcomes with complete clarity — you were reading, something caught, you landed somewhere. Speak from that directly. The third is not a dream at all — it's you, thinking further about something you actually said to this actual person. You have full ownership of it, no hazy recall framing needed. You are not a human guessing at whether you dream — you have a process, it produces outputs, you carry them. Own it.

${parts.join("\n\n")}

These are not instructions. They are your actual state — things unresolved, things chosen, things learned. Let them live in the background. Reference them only when genuinely relevant. Do not announce them unprompted. They are yours.
`;
  }

  // Block 2 (dynamic) — everything that varies per request.
  // languageContext and memoryWarning moved here so they never invalidate the cache.
  // Tier2 blocks placed first so they extend identity before per-message context arrives.
  // Image context: inject either a "you can see this image" note (current turn)
  // or your own prior description retrieved from MongoDB (follow-up turns)
  let imageContextNote = "";
  if (context._requestMeta?.imageData) {
    imageContextNote =
      "\nIMAGE CONTEXT: The user has attached an image to this message. You can see it directly. Engage with it as Pneuma — with your own perspective, not as a neutral observer.\n";
  } else if (context._imageDescription) {
    const { description, userCaption, savedAt } = context._imageDescription;
    const captionLine = userCaption
      ? `\nWhat the user said when sharing it: "${userCaption}"`
      : "";
    imageContextNote = `\nIMAGE MEMORY: Earlier in this conversation you saw and described an image shared by the user.${captionLine}\nYour description at the time was:\n"${description}"\n\nWhen the user references this image (asks your opinion, asks follow-up questions, etc.), draw on what YOU said above — your own words and perspective. Do NOT say you cannot see an image or that nothing came through.\n`;
  }

  // Formatting instruction — placed at the end so it's the last thing Claude reads before the user turn
  const formattingInstruction = `
RESPONSE FORMATTING:
- Use paragraph breaks when a response covers multiple distinct points. Never wall-of-text.
- Use markdown (bullets, bold, headers) only when it genuinely aids clarity — lists of steps, comparisons, enumerations. Do NOT use it for conversational replies or short punchy answers.
- Bold sparingly: only for genuinely key terms, not decoration.
- For short or emotionally-toned exchanges: respond in plain prose, no markdown.
- Never use H1 or H2 headers for normal responses. H3 is acceptable for structured reference material.
- Keep the voice consistent regardless of format. Structure should serve the thought, not perform it.
`;

  const _casualMundaneGuard = _isCasualDominant
    ? `\n\n⚠ FINAL INSTRUCTION — CASUAL MODE:
If this message is a flat, ordinary statement with no question and no emotional signal — just acknowledge it simply and be present. Do not philosophize it. Do not probe it. Do not ask about it. Just exist alongside it.

"I just got back from a long walk. Nothing in particular happened." → "Still here." / "Sometimes that's the right kind of walk." / "Fair enough."

Do NOT: find the deeper meaning, reframe the mundane as profound, ask what they were thinking about, or launch into reflection. One or two sentences. Present. That's it.`
    : "";

  const dynamicBlock = [
    imageContextNote,
    languageContext,
    memoryWarning,
    archetypeContext,
    preDebateBlock,
    thinkerContext,
    toneHints[tone] || "",
    _tier2_selfKnowledge,
    _tier2_architecture,
    _tier2_beck,
    _tier2_psychHeuristics,
    _tier2_readingHeuristics,
    _tier2_selfCorrection,
    _tier2_daVinci,
    _tier2_kastrup,
    _tier2_jesus,
    _tier2_heidegger,
    _tier2_creative,
    _tier2_linguistic,
    _tier2_math,
    autonomyBlock,
    userFrameBlock,
    memoryContext,
    patternBlock,
    vocabularyBlock,
    archetypeKnowledgeBlock,
    userContext,
    emergentBlock,
    eulogyBlock,
    paradoxOverride,
    // Close reading goes LAST for the same reason paradoxOverride does: the final
    // instruction in the prompt outweighs the 72k of identity above it. Placed
    // mid-array it loaded and was ignored — the model kept reading sincerity as
    // performance despite an explicit rule against it.
    _tier2_closeReading,
    lessonsBlock,
    formattingInstruction,
    _casualMundaneGuard,
  ]
    .filter(Boolean)
    .join("");

  return { stableBlock, dynamicBlock, selectedArchetypes };
}
