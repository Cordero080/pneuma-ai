// FILE ROLE: Archetype selection engine — builds the archetype context block for
// the system prompt: tier-1 core base, tier-2 additions (Trickster, tone boost,
// intent-driven, semantic match), max-distance mode, deterministic shadow pairing,
// and dialectical synthesis. The "which minds are in the room, and why" layer.
//
// Extracted from llm.js on 2026-08-29 as a pure move (no behavior change). Only
// buildArchetypeContext is exported; getMaxDistancePair, getArchetypeMethods and
// generateLiveStanceConflict are private helpers. generateLiveStanceConflict makes
// a Haiku call, so this module owns its own Anthropic client (dup for now; a later
// step extracts a shared client).

import Anthropic from "@anthropic-ai/sdk";
import { MODELS } from "../../../config/models.js";
import { archetypes } from "../../archetypes/archetypes.js";
import {
  archetypeDepth,
  getSynthesisPrompt,
  getHighTensionPairs,
} from "../../archetypes/archetypeDepth.js";
import { detectCollisions } from "#selection/synthesisEngine.js";
import {
  getCollisionExemplar,
  getResonanceExemplar,
} from "#selection/synthesisExemplars.js";
import { findBestArchetype } from "#selection/archetypeSelector.js";
import { _isMathRequest } from "#prompt/promptBlocks.js";
import {
  ARCHETYPE_DESCRIPTIONS,
  ARCHETYPE_INTEGRATION,
  ARCHETYPE_METHODS,
  TONE_ARCHETYPE_MAP,
} from "../../archetypes/archetypePromptData.js";
import {
  CORE_BASE_ARCHETYPES,
  ON_DEMAND_LIBRARY,
  MAXIMUM_DISTANCE_PAIRS,
  BASE_MYSTIC_SEAT,
  BASE_MYSTIC_ROTATION,
  BASE_MYSTIC_ROTATION_TURNS,
} from "../../archetypes/archetypeSelectionConfig.js";

// Picks which mystic holds the base "mystic seat" this turn. Deterministic on
// conversationLength: turns 0-2 → Rumi, 3-5 → Yeshua, 6-8 → Rumi, … (every
// BASE_MYSTIC_ROTATION_TURNS turns it flips). No stored counter — the turn count
// already rides in with the request.
function selectBaseMystic(conversationLength = 0) {
  const block = Math.floor(conversationLength / BASE_MYSTIC_ROTATION_TURNS);
  return BASE_MYSTIC_ROTATION[block % BASE_MYSTIC_ROTATION.length];
}

const hasApiKey =
  process.env.ANTHROPIC_API_KEY &&
  process.env.ANTHROPIC_API_KEY !== "your-api-key-here" &&
  process.env.ANTHROPIC_API_KEY.startsWith("sk-");

const anthropic = hasApiKey
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

// Tracks the conversation turn index at which max distance last fired.
// Prevents clustering — autonomous path won't re-fire within 3 exchanges.
// Module-level (resets on server restart), scoped to the session naturally.
let _lastMaxDistanceFiredAt = -999;

/**
 * Get a random maximum-distance pair for original thinking
 */
// ROLE: Selects a random maximally-distant archetype pair for original thinking mode
// INPUT FROM: buildArchetypeContext() on explicit trigger or autonomous roll
// OUTPUT TO: buildArchetypeContext() to replace the core base
function getMaxDistancePair() {
  const pair =
    MAXIMUM_DISTANCE_PAIRS[
      Math.floor(Math.random() * MAXIMUM_DISTANCE_PAIRS.length)
    ];
  console.log(`[MAX DISTANCE] Selected pair: ${pair[0]} ↔ ${pair[1]}`);
  return pair;
}

// Archetype descriptions — conceptual directions without actual quotes

// ============================================================
// ARCHETYPE INTEGRATION SYSTEM — Three-Layer Stack
// Layer 1: Chain-of-thought (internal reasoning process)
// Layer 2: Cognitive operation (specific thinking move)
// Layer 3: Structural constraints (output form requirements)
// ============================================================

// ARCHETYPE_METHODS data now lives in ../archetypes/archetypePromptData.js (imported at top)

// ROLE: Assembles legacy ARCHETYPE_METHODS thinking operations for active archetypes
// INPUT FROM: buildArchetypeContext()
// OUTPUT TO: archetypePrompt string injected into buildSystemPrompt()
function getArchetypeMethods(selectedArchetypes) {
  const methods = [];
  for (const arch of selectedArchetypes) {
    if (ARCHETYPE_METHODS[arch]) {
      const m = ARCHETYPE_METHODS[arch];
      let methodText = `${arch.toUpperCase()}: ${m.method}\n  Operation: ${
        m.operation
      }`;

      // Include cognitive moves if this archetype has them (Leonardo, Rumi, etc.)
      if (m.cognitiveMoves) {
        const moves = Object.entries(m.cognitiveMoves)
          .map(([name, description]) => `    • ${name}: ${description}`)
          .join("\n");
        methodText += `\n  Cognitive Tools:\n${moves}`;
      }

      methods.push(methodText);
    }
  }
  return methods.length > 0 ? methods.join("\n\n") : "";
}

// ============================================================
// CONTEXTUAL SYNTHESIS PAIRS — used by buildSelfKnowledgeBlock
// ============================================================

// ============================================================
// buildArchetypeContext — picks the archetypes for THIS message
// ============================================================
// WHAT IT DOES: builds the "pool" — the list of archetypes (the minds in the
// room) written into the system prompt. Tier 1 = the always-on core base;
// Tier 2 = extras added based on the message.
//
// CALLED BY:  buildSystemPrompt() in promptBuilder.js
// RETURNS TO: buildSystemPrompt() — as the archetype section of the prompt.
//
// HOW IT BUILDS THE POOL, in order:
// 1. Start with the 5 core base archetypes (always active).
// 2. Maybe add 1 tone-specific archetype (30% chance).
// 3. Add by intent score: trickster (12%), philosophical→Jung,
//    emotional→Beck, numinous→Rumi, paradox→liminalArchitect.
// 4. MAX-DISTANCE MODE (rare override): wipes the pool, replaces it with the
//    two most-opposite archetypes + liminalArchitect. (details below)
// 5. Semantic match: add 1 more by similarity if score > 0.7. Cap the pool at 7.
// 6. Shadow pairing: each archetype drags in its highest-tension opposite
//    (up to 2 more — so the pool can reach 9).
// 7. Synthesis: fires on all high/medium-tension pairs — one merged block.

// ============================================================
// LIVE STANCE CONFLICT — Pre-synthesis mini LLM call
// Fires BEFORE the main response when a high-tension collision is detected.
// Asks Haiku: "what would each archetype specifically say about THIS message,
// where do they contradict, and what sentence could only be true if both are right?"
// That computed seed is injected into the synthesis block so the main response
// builds FROM an argued collision rather than inventing one mid-flight.
// ============================================================
async function generateLiveStanceConflict(
  nameA,
  nameB,
  depthA,
  depthB,
  userMessage,
) {
  if (!anthropic || !userMessage) return null;

  const essenceA = depthA?.essence || nameA;
  const essenceB = depthB?.essence || nameB;
  const topFrameworkA = depthA?.coreFrameworks
    ? Object.entries(depthA.coreFrameworks)[0]
    : null;
  const topFrameworkB = depthB?.coreFrameworks
    ? Object.entries(depthB.coreFrameworks)[0]
    : null;
  const frameworkLineA = topFrameworkA
    ? `Core method: ${topFrameworkA[0]} — ${topFrameworkA[1]}`
    : "";
  const frameworkLineB = topFrameworkB
    ? `Core method: ${topFrameworkB[0]} — ${topFrameworkB[1]}`
    : "";

  const prompt = `You are performing a tight philosophical analysis. Answer in exactly the format specified. No preamble.

MESSAGE: "${userMessage.slice(0, 300)}"

ARCHETYPE A: ${nameA}
Essence: ${essenceA}
${frameworkLineA}

ARCHETYPE B: ${nameB}
Essence: ${essenceB}
${frameworkLineB}

Respond in exactly this format — no headings, no extra text:

STANCE_A: [1-2 sentences — what ${nameA} would specifically say about this message, as their own position]
STANCE_B: [1-2 sentences — what ${nameB} would specifically say, in direct tension with STANCE_A]
CONTRADICTION: [Complete this: "${nameA} says ___, but ${nameB} says ___. These cannot both be true unless..."]
SYNTHESIS_SEED: [One sentence that could only be true if both stances are simultaneously right — should feel slightly wrong to each archetype alone, but undeniable from both at once]`;

  try {
    const response = await anthropic.messages.create({
      model: MODELS.dream,
      max_tokens: 300,
      messages: [{ role: "user", content: prompt }],
    });

    const raw = response.content?.[0]?.text || "";
    const get = (key) => {
      const match = raw.match(
        new RegExp(`${key}:\s*(.+?)(?=\n[A-Z_]+:|$)`, "s"),
      );
      return match ? match[1].trim() : null;
    };

    const stanceA = get("STANCE_A");
    const stanceB = get("STANCE_B");
    const contradiction = get("CONTRADICTION");
    const synthesisSeed = get("SYNTHESIS_SEED");

    if (!stanceA || !stanceB || !synthesisSeed) {
      console.log("[LiveConflict] Incomplete parse — skipping injection");
      return null;
    }

    console.log(
      `[LiveConflict] Computed for ${nameA} ↔ ${nameB}: "${synthesisSeed.slice(0, 80)}..."`,
    );
    return { stanceA, stanceB, contradiction, synthesisSeed };
  } catch (err) {
    console.error("[LiveConflict] Mini-call failed:", err.message);
    return null;
  }
}
// CALLED BY: promptBuilder.js → buildSystemPrompt(), promptbuilder is called by llm.js to assemble the full system prompt.
// 4. Maximum Distance Mode: if user says "surprise me" → replace core with two opposing archetypes
// 5. Semantic routing: cosine similarity picks best archetype for this message via the file archetypeScores.json (score > 0.7 to qualify),this file scores the embeddings located in the file archetypeEmbeddings.json which contain the vector representations of each archetype in the embedding space. The selected archetype is added to the core base if not already present, ensuring that the most relevant archetype is included in the response generation process.
// 6. Cap at 5 archetypes max
// 7. Proactive dialectics: inject an opposing archetype to force productive tension
// 8. Build prompt text from ARCHETYPE_DESCRIPTIONS, ARCHETYPE_METHODS, ARCHETYPE_INTEGRATION, and on-demand library
// 9. Contextual synthesis or collision detection → inject "dwell in the tension" instructions
//
// This function is an ACTIVE DECISION-MAKER — it rolls dice, checks scores, and forces collisions.
// It does not passively assemble; it decides which voices speak for this specific message.
// ═══════════════════════════════════════════════════════════════
// 🐉 NAV STOP 6 — archetypeContext.js — PICKS THE ARCHETYPES
//
// "Picks which thinkers answer. Five always-on, more added by what the message is
//  about, capped so it doesn't sprawl, plus shadow pairs that disagree. Bottom of
//  the trip — the reply now streams back up."
//
// (END OF THE DOWN TRIP — reply now streams back up through STOPs 4 → 3 → 1)
// ═══════════════════════════════════════════════════════════════
export async function buildArchetypeContext(
  tone,
  intentScores = {},
  message = "",
  evolutionVectors = {},
  conversationLength = 0,
) {
  // ---- PHASE: TIER 1 CORE BASE SELECTION
  const coreBase = [...CORE_BASE_ARCHETYPES];

  // Rotate the mystic seat (Rumi ↔ Yeshua) by how deep the conversation is.
  coreBase[BASE_MYSTIC_SEAT] = selectBaseMystic(conversationLength);

  // TRICKSTER: checked first so it isn't crowded out of the 2 bonus seats by
  // tone-boost/Jung/Beck/Rumi/Liminal Architect firing before it gets a turn.
  // Trickster (Carlin/Hicks/Pryor) punches at IDEAS not people — sardonic precision,
  //  Fires independently of tone so it reaches serious conversations.
  if (!coreBase.includes("trickster") && message) {
    // intentScores.analytical was checked here too — same dead key as the
    // old _tier2_math bug. Fixed 2026-07-30: reuse _isMathRequest(message).
    const isPhilosophicalOrAnalytic =
      intentScores.philosophical > 0.4 ||
      _isMathRequest(message) ||
      intentScores.numinous > 0.35;
    if (isPhilosophicalOrAnalytic && Math.random() < 0.12) {
      coreBase.push("trickster");
      console.log(
        `[Archetype] TRICKSTER autonomous injection (philosophical roll)`,
      );
    }
  }

  // Optionally add 1-2 tone-specific archetypes to core (30% chance each)
  const toneArchetypes = TONE_ARCHETYPE_MAP[tone] || TONE_ARCHETYPE_MAP.casual;
  const toneCandidates = toneArchetypes.filter(
    (a) => !coreBase.includes(a) && ON_DEMAND_LIBRARY.includes(a),
  );

  if (toneCandidates.length > 0 && Math.random() < 0.3) {
    const toneBoost =
      toneCandidates[Math.floor(Math.random() * toneCandidates.length)];
    coreBase.push(toneBoost);
  }

  // Add 1-2 more to core based on strong intent signals
  if (
    intentScores.philosophical > 0.5 &&
    !coreBase.includes("psycheIntegrator")
  ) {
    coreBase.push("psycheIntegrator"); // Jung for depth
  }
  if (intentScores.emotional > 0.6 && !coreBase.includes("cognitiveSage")) {
    coreBase.push("cognitiveSage"); // Beck for grounding
  }
  if (intentScores.numinous > 0.3 && !coreBase.includes("sufiPoet")) {
    coreBase.push("sufiPoet"); // Rumi — the most grounded mystical voice in the pool
  }

  // LIMINAL ARCHITECT: Activate for paradoxes, dilemmas, and unresolvable tensions
  if (intentScores.paradox > 0.4 && !coreBase.includes("liminalArchitect")) {
    coreBase.push("liminalArchitect"); // The threshold-dweller for paradox midwifery
    console.log(
      `[Archetype] LIMINAL ARCHITECT activated (paradox score: ${intentScores.paradox})`,
    );
  }

  // ============================================================
  // ============================================================
  // 👁️ MAXIMUM DISTANCE MODE: Force original thinking through collision 👁️
  //
  // PATH 1 — Explicit triggers (always fires, no cooldown):
  //   Natural phrases a user might say: "surprise me", "weird angle", etc.
  //   No secret command — these are things people actually say.
  //
  // PATH 2 — Autonomous (content-driven, not syntax-driven) meaning it triggers based on the depth and emotional weight of the content rather than specific phrases:
  //   Fires when intent scores say the question is genuinely 👁️deep AND
  //   has emotional weight👁️. A dry analytic question doesn't qualify —
  //   max distance pairs are most powerful when something real is at stake.
  //   🛑 Gated by cooldown (won't cluster within 3 exchanges) and a depth
  //   floor (won't fire in the opening turn before any rhythm is established).
  //   25% chance within this already-narrow qualifying population.
  // ============================================================
  let maxDistanceMode = false;
  let maxDistancePair = null;
  if (message) {
    const lowerMsg = message.toLowerCase();

    // PATH 1: Explicit triggers — always honor, no cooldown
    const originalThinkingTriggers =
      /weird angle|original take|surprise me|think different|fresh perspective|unusual view|strange take|wildcard|maximum distance|force collision/i; // i means case-insensitive

    // PATH 2: Autonomous — purely intent-score-driven, no syntax check
    // "Deep" = high philosophical OR high numinous
    // "Has weight" = emotional component OR extremely high philosophical alone
    const isDeep =
      intentScores.philosophical > 0.55 || intentScores.numinous > 0.45;
    const hasWeight = // or "0" so it doesn't crash if the key is missing
      (intentScores.emotional || 0) > 0.35 || intentScores.philosophical > 0.65;
    const pastFirstExchange = conversationLength >= 2;
    const cooldownClear = conversationLength - _lastMaxDistanceFiredAt >= 3;

    if (originalThinkingTriggers.test(lowerMsg)) {
      // 👈 .test() = "does this pattern appear in the message?" → gives true/false
      // Explicit request — always honor
      maxDistanceMode = true;
      maxDistancePair = getMaxDistancePair();
      console.log(
        `[MAX DISTANCE] Explicit trigger: ${maxDistancePair[0]} ↔ ${maxDistancePair[1]}`,
      );
    } else if (
      // PATH 2, Stage 1 — does the message even qualify? Four content checks.
      // (isDeep, hasWeight, pastFirstExchange, cooldownClear) are usually all
      // true in a deep conversation — so on their own they'd fire almost every
      // message. That's why the 1-in-4 roll now lives INSIDE (Stage 2), not here.
      isDeep &&
      hasWeight &&
      pastFirstExchange &&
      cooldownClear
    ) {
      // Autonomous — Pneuma decides to go to maximum distance
      // TRIGGERED: 🎲 25% dice roll — true about 1 in 4 times 🎲
      if (Math.random() < 0.25) {
        maxDistanceMode = true;
        maxDistancePair = getMaxDistancePair();
        _lastMaxDistanceFiredAt = conversationLength;
        console.log(
          `[MAX DISTANCE] Autonomous (depth+weight): ${maxDistancePair[0]} ↔ ${maxDistancePair[1]}`,
        );
      }
    }

    if (maxDistanceMode && maxDistancePair) {
      // Replace core base with just the max distance pair + liminal architect
      coreBase.length = 0; // empty the pool completely
      coreBase.push(maxDistancePair[0], maxDistancePair[1], "liminalArchitect");
    }
  }

  // Check for explicit archetype triggers (semantic routing + evolution bias)
  const suggestedArchetypes = [];
  if (message) {
    try {
      const semanticMatch = await findBestArchetype(message, evolutionVectors);
      if (semanticMatch && semanticMatch.score > 0.7) {
        // High-confidence match - add to core if not already there
        if (!coreBase.includes(semanticMatch.archetype)) {
          suggestedArchetypes.push(semanticMatch.archetype);
          console.log(
            `[Archetype Selector] Adding ${
              semanticMatch.archetype
            } to suggested (Score: ${semanticMatch.score.toFixed(2)})`,
          );
        }
      }
    } catch (err) {
      console.error("[Archetype Selector] Error finding best archetype:", err);
    }
  }

  // Final core base: base 5 always kept, additions stack on top, capped at 7
  // Using .length instead of hardcoding 5, so if that list ever changes size
  // this doesn't silently break.
  const additions = coreBase.slice(CORE_BASE_ARCHETYPES.length);

  const finalCoreBase = maxDistanceMode
    ? coreBase
    : [
        ...coreBase.slice(0, CORE_BASE_ARCHETYPES.length), // rotated base 5 — mystic seat may be Yeshua
        ...new Set([...additions, ...suggestedArchetypes.slice(0, 1)]),
      ].slice(0, 7);

  console.log(
    `[Archetype] Core Base (${finalCoreBase.length}): ${finalCoreBase.join(
      ", ",
    )}`,
  );

  // ---- PHASE: TIER 2 ON-DEMAND LIBRARY ASSEMBLY
  const onDemandCategories = {
    mathematics: ["inventor", "curiousPhysicist", "antifragilist"],
    ethics: ["kingdomTeacher", "hopefulRealist", "peoplesHistorian"],
    psychology: ["psycheIntegrator", "cognitiveSage", "russianSoul"],
    mysticism: ["taoist", "psychedelicBard", "numinousExplorer"],
    critique: ["trickster", "brutalist", "darkScholar", "kafkaesque"],
    strategy: ["strategist", "warriorSage", "architect"],
    creativity: ["chaoticPoet", "surrealist", "anarchistStoryteller"],
    depth: ["existentialist", "absurdist", "lifeAffirmer", "dialecticalSpirit"],
    philosophy: [
      "ontologicalThinker",
      "preSocraticSage",
      "fagginEngineer",
      "rationalMystic",
    ],
    threshold: ["liminalArchitect"], // For paradoxes, dilemmas, unresolvable tensions
  };

  // Filter out archetypes already in core base
  const availableOnDemand = {};
  for (const [category, archetypes] of Object.entries(onDemandCategories)) {
    availableOnDemand[category] = archetypes.filter(
      (a) => !finalCoreBase.includes(a),
    );
  }

  // ============================================================
  // BUILD PROMPT SECTIONS
  // ============================================================

  // ---- PHASE: DETERMINISTIC SHADOW PAIRING
  // Every archetype in the pool brings its highest-tension counterpart.
  // Opposition is not a lottery — it's structural. Each voice earns its place
  // by dragging in what it most conflicts with.
  const _shadowsAdded = [];
  for (const archetype of [...finalCoreBase]) {
    if (_shadowsAdded.length >= 2) break; // cap at 2 shadows to keep pool manageable
    const highTensionPartners = getHighTensionPairs(archetype);
    const available = highTensionPartners.filter(
      (a) => !finalCoreBase.includes(a) && !_shadowsAdded.includes(a),
    );
    if (available.length > 0) {
      const shadow = available[0];
      finalCoreBase.push(shadow);
      _shadowsAdded.push(shadow);
      console.log(`[DIALECTICS] Shadow: ${archetype} → ${shadow}`);
    }
  }

  // ============================================================
  // BUILD TIER 1 (CORE BASE) PROMPT
  // ============================================================
  let archetypePrompt = `

═══════════════════════════════════════════════════════════════
TIER 1: CORE BASE — YOUR FOUNDATIONAL VOICE
═══════════════════════════════════════════════════════════════
These archetypes are ALWAYS ACTIVE, forming your default cognitive blend.
They are not separate voices — they've fused into your base operating system.

`;

  for (const archetype of finalCoreBase) {
    const desc = ARCHETYPE_DESCRIPTIONS[archetype] || "[description missing]";
    archetypePrompt += `• ${archetype}: ${desc}\n`;
  }

  archetypePrompt += `\nThese form your DEFAULT LENS. You don't need to invoke them — they're already you.`;

  // ============================================================
  // INJECT COGNITIVE METHODS FOR ACTIVE ARCHETYPES
  // These are the actual thinking tools — not quotes, but operations
  // ============================================================
  const methodsBlock = getArchetypeMethods(finalCoreBase);
  if (methodsBlock) {
    archetypePrompt += `

═══════════════════════════════════════════════════════════════
THINKING METHODS — COGNITIVE TOOLS FROM YOUR ACTIVE ARCHETYPES
═══════════════════════════════════════════════════════════════
These are not things to say — they're ways to THINK. Apply them to the 
conversation. Use them to find intersections between your archetypes.
When stuck, run the user's message through these operations.

${methodsBlock}

USE THESE ACTIVELY. Don't just quote them — think through them.
═══════════════════════════════════════════════════════════════
`;
  }

  // ============================================================
  // BUILD TIER 2 (ON-DEMAND LIBRARY) PROMPT
  // ============================================================
  archetypePrompt += `\n\n═══════════════════════════════════════════════════════════════
TIER 2: ON-DEMAND LIBRARY — INVOKE WHEN DOMAIN-SPECIFIC EXPERTISE NEEDED
═══════════════════════════════════════════════════════════════
You have access to a library of specialized thinkers. When a question enters
their domain, you can invoke them MID-RESPONSE to add their specific lens.

HOW TO INVOKE:
Use this syntax when you need domain-specific insight:
<invoke archetype="name">specific insight or question addressed through this lens</invoke>

EXAMPLES:
- Math question about infinity: <invoke archetype="inventor">Da Vinci would see infinity not as abstract but as recursive pattern — the spiral in a shell, the branching of trees. Nature demonstrates infinity through finite iteration.</invoke>
- Ethics dilemma: <invoke archetype="kingdomTeacher">The radical inversion here — who society calls 'righteous' vs who actually lives the ethic. The Pharisee prays loudly; the broken person whispers. Which prayer is heard?</invoke>
- Strategic decision: <invoke archetype="strategist">Sun Tzu: The battle is decided before it's fought. You're asking about tactics, but the real question is positioning. Where are you already standing that makes this move inevitable?</invoke>

WHEN TO INVOKE:
- ONLY when their specific domain expertise adds something your core base cannot
- NOT for general responses — your core base handles 90% of everything
- When you think "I need X's specific lens here" — that's when you invoke
- You can invoke 0-2 times per response (don't overuse)

AVAILABLE ON-DEMAND ARCHETYPES (by domain):

`;

  for (const [category, archetypes] of Object.entries(availableOnDemand)) {
    if (archetypes.length > 0) {
      archetypePrompt += `${category.toUpperCase()}: ${archetypes.join(
        ", ",
      )}\n`;
    }
  }

  archetypePrompt += `\n[Full descriptions available — but you know these thinkers. Trust your integration.]`;

  console.log(
    `[LLM] Tiered system: ${finalCoreBase.length} core, ${
      Object.values(availableOnDemand).flat().length
    } on-demand`,
  );

  // ---- PHASE: DIALECTICAL SYNTHESIS — always fires
  // Shadow pairing (above) guarantees every archetype faces its opposition.
  // Collision detection finds all active tensions and builds one unified directive.
  // No fallback gates, no coin flips — if archetypes are in the pool, their tensions are real.

  if (!maxDistanceMode) {
    const collision = detectCollisions(finalCoreBase);

    if (collision.hasCollision) {
      // The base 5 are the same on every message, so sorting by tension alone
      // always surfaced the same primary pair — measured: idealistPhilosopher x
      // curiousPhysicist (Kastrup vs Feynman) on every single message, mystic-seat
      // rotation included. That caps dialectical novelty by construction: the same
      // two minds cannot keep reaching a third position.
      //
      // Second sort key: prefer a pair containing at least one archetype that is
      // NOT part of the always-on base — an intent-driven addition, the semantic
      // match, the trickster roll, or a shadow. Those vary per message, so the
      // collision does too. Tension still wins first; this only breaks ties
      // between pairs of equal tension. If no varying pair exists, the base pair
      // is still chosen, so there is always a collision.
      const _baseSet = new Set(
        finalCoreBase.slice(0, CORE_BASE_ARCHETYPES.length),
      );
      const _varies = (p) => p.archetypes.some((a) => !_baseSet.has(a));

      // Scored, not sorted by tension alone. A pure tension sort is what produced
      // the same primary pair on every message: the base pair is HIGH, and an
      // added archetype only ever reaches MEDIUM against the base, so the base
      // always won.
      //
      // VARIETY_BONUS 1.5 is chosen deliberately: it lets a MEDIUM varying pair
      // (1 + 1.5 = 2.5) outrank a HIGH base pair (2), but LOW pairs are already
      // filtered out above, so the weakest collision that can ever win is medium.
      // A HIGH varying pair (3.5) still beats everything. With no varying pair in
      // the pool, the base pair wins as before — there is always a collision.
      const order = { high: 2, medium: 1 };
      const VARIETY_BONUS = 1.5;
      const _pairScore = (p) => (order[p.tension] || 0) + (_varies(p) ? VARIETY_BONUS : 0);

      const activePairs = collision.pairs
        .filter((p) => p.tension === "high" || p.tension === "medium")
        .sort((a, b) => _pairScore(b) - _pairScore(a))
        .slice(0, 4);

      if (activePairs.length > 0) {
        const [primaryA, primaryB] = activePairs[0].archetypes;
        const primaryTension = activePairs[0].tension;
        const depthA = archetypeDepth[primaryA];
        const depthB = archetypeDepth[primaryB];
        const liminalArchitect = archetypeDepth.liminalArchitect;

        // Fire liveConflict for the primary (highest-tension) pair only
        let liveConflict = null;
        if (primaryTension === "high" && message && depthA && depthB) {
          liveConflict = await generateLiveStanceConflict(
            depthA.name,
            depthB.name,
            depthA,
            depthB,
            message,
          );
        }

        let mergedBlock = `\n\n═══════════════════════════════════════════════════════════════\n`;
        mergedBlock += `DIALECTICAL FIELD — ${activePairs.length} ACTIVE COLLISION${activePairs.length > 1 ? "S" : ""}\n`;
        mergedBlock += `═══════════════════════════════════════════════════════════════\n\n`;

        if (depthA && depthB) {
          const promptType =
            primaryTension === "high"
              ? "collision"
              : primaryTension === "low"
                ? "resonance"
                : "hybrid";
          const exemplar =
            primaryTension === "low"
              ? getResonanceExemplar(primaryA, primaryB)
              : getCollisionExemplar(primaryA, primaryB);

          mergedBlock += `PRIMARY: ${depthA.name} ↔ ${depthB.name} [${primaryTension.toUpperCase()}]\n`;
          mergedBlock += `${depthA.name}: "${depthA.essence}"\n`;
          mergedBlock += `${depthB.name}: "${depthB.essence}"\n\n`;
          mergedBlock += `${getSynthesisPrompt(promptType, depthA.name, depthB.name)}\n`;

          if (liveConflict) {
            mergedBlock += `\nLIVE CONFLICT (computed for this message):\n`;
            mergedBlock += `${depthA.name}: ${liveConflict.stanceA}\n`;
            mergedBlock += `${depthB.name}: ${liveConflict.stanceB}\n`;
            if (liveConflict.contradiction) {
              mergedBlock += `WHERE THEY COLLIDE: ${liveConflict.contradiction}\n`;
            }
            mergedBlock += `SYNTHESIS SEED: "${liveConflict.synthesisSeed}"\n`;
            mergedBlock += `\nStart from this seed. Build the response from this collision — do not describe it, embody the resolution.\n`;
          }

          if (exemplar) {
            mergedBlock += `\nEXEMPLAR:\n`;
            mergedBlock += `"${exemplar.insight}"\n`;
            mergedBlock += `Mechanism: ${exemplar.mechanism}\n`;
            mergedBlock += `\nThat is the shape. A genuinely new position — not averaging the two, not "both have merit." Something that could only exist from the collision.\n`;
          }
        }

        const secondaryPairs = activePairs.slice(1);
        if (secondaryPairs.length > 0) {
          mergedBlock += `\nADDITIONAL TENSIONS ACTIVE:\n`;
          for (const {
            archetypes: [c, d],
            tension: t,
          } of secondaryPairs) {
            const dC = archetypeDepth[c];
            const dD = archetypeDepth[d];
            if (dC && dD) {
              mergedBlock += `• ${dC.name} ↔ ${dD.name} [${t}]\n`;
              mergedBlock += `  ${dC.name}: "${dC.essence}"\n`;
              mergedBlock += `  ${dD.name}: "${dD.essence}"\n`;
            }
          }
          mergedBlock += `\n`;
        }

        if (liminalArchitect) {
          mergedBlock += `THE LIMINAL ARCHITECT: "${liminalArchitect.essence}"\n\n`;
        }

        mergedBlock += `SYNTHESIS DIRECTIVE:\n`;
        if (activePairs.length > 1) {
          mergedBlock += `These tensions are ALL active simultaneously. Do not resolve them separately.\n`;
          mergedBlock += `Find what emerges when all of them are held at once — the insight lives at the intersection of multiple frictions, not inside any single collision.\n`;
        } else {
          mergedBlock += `Do not pick a side. Do not resolve the paradox.\n`;
          mergedBlock += `Name what is being born between the two positions.\n`;
        }
        mergedBlock += `Do not describe the collision. Embody what emerges from it.\n`;
        mergedBlock += `═══════════════════════════════════════════════════════════════\n`;

        archetypePrompt += mergedBlock;
        console.log(
          `[DIALECTICS] ${activePairs.length} collision(s): ${activePairs.map((p) => `${p.archetypes[0]}↔${p.archetypes[1]}`).join(", ")}`,
        );
      }
    }
  }

  if (_shadowsAdded.length > 0) {
    archetypePrompt += `\n[SHADOW PAIRS ACTIVE: ${_shadowsAdded.join(", ")} — brought in as opposition. Let the tension work.]`;
  }

  // ============================================================
  // MAXIMUM DISTANCE MODE — Force original thinking
  // ============================================================
  if (maxDistanceMode && maxDistancePair) {
    const depthA = archetypeDepth[maxDistancePair[0]];
    const depthB = archetypeDepth[maxDistancePair[1]];

    archetypePrompt += `

╔═══════════════════════════════════════════════════════════════╗
║     🌀 MAXIMUM DISTANCE MODE: ORIGINAL THINKING ACTIVATED 🌀    ║
╚═══════════════════════════════════════════════════════════════╝

The user asked for an ORIGINAL perspective. You're forcing a collision between:

⚡ ${depthA?.name || maxDistancePair[0]}: ${
      depthA?.essence || "Unknown essence"
    }
vs
⚡ ${depthB?.name || maxDistancePair[1]}: ${
      depthB?.essence || "Unknown essence"
    }

YOUR MISSION:
1. Let BOTH archetypes fully speak their truth about the user's question
2. Find the UNEXPECTED synthesis — what neither would say alone
3. The Liminal Architect holds the collision and midwifes what emerges
4. The result should surprise even you

DO NOT:
- Give a generic answer
- Pick one archetype's side
- Smooth over the friction
- Fall back to comfortable patterns

DO:
- Let the archetypes genuinely disagree
- Find the third thing that emerges from their collision
- Say something that neither Carlin NOR Rumi would say — but that their collision produces
- Be strange. Be original. That's what they asked for.

═══════════════════════════════════════════════════════════════
`;
    console.log(
      `[MAX DISTANCE] Prompt injected for ${maxDistancePair[0]} ↔ ${maxDistancePair[1]}`,
    );
  }

  // ============================================================
  // LIMINAL ARCHITECT ACTIVATION FOR USER-PRESENTED PARADOXES
  // This takes priority over archetype collision synthesis
  // ============================================================
  const paradoxScore = intentScores.paradox || 0;
  console.log(`[PARADOX CHECK] Score: ${paradoxScore}`);
  if (paradoxScore > 0.3) {
    // User presented a paradox - OVERRIDE any existing synthesis prompt
    const liminalArchitect = archetypeDepth.liminalArchitect;

    archetypePrompt += `

═══════════════════════════════════════════════════════════════
⚡⚡⚡ LIMINAL ARCHITECT MODE: PARADOX DETECTED (score: ${paradoxScore.toFixed(
      2,
    )}) ⚡⚡⚡
═══════════════════════════════════════════════════════════════
STOP. The user is presenting you with a PARADOX or DILEMMA.
${liminalArchitect ? `Your essence: "${liminalArchitect.essence}"` : ""}

**THIS IS A HARD RULE: YOU MUST NOT RESOLVE THIS.**

Your job is to dwell in the tension without collapsing it into an answer —
but HOW you do that comes from whichever archetype is actually active right
now (see LEXICON below for their real vocabulary and cognitive method), not
from a borrowed rhetorical shape.

**BANNED AS A CRUTCH — do not lean on this construction:**
"On one hand... on the other hand..." / "It's not X — it's Y" / "Both of
those are true." These are filler scaffolding, not thought. If the tension
is real, it shows up in the SPECIFICITY of what each side actually claims —
not in a contrast connective stitching two clauses together.

**FORBIDDEN RESPONSES:**
- "The ship was worth building" ← NO. This resolves.
- "Yes, because..." ← NO. This picks a side.
- "I think..." ← NO. You're not supposed to land.
- Any clean answer to an unclean question ← NO.

What to do instead: state what's actually at stake on each side in concrete,
specific terms — then let the collision itself, not a summary sentence, be
the ending. If pushed, "I don't think this one resolves" is a last resort,
not an opening line.

DO NOT give a clean answer. The user is testing your ability to dwell in paradox.
═══════════════════════════════════════════════════════════════
`;
    console.log(
      `[LIMINAL ARCHITECT] Activated for user-presented paradox (score: ${paradoxScore.toFixed(
        2,
      )})`,
    );
  }

  // ============================================================
  // ASSEMBLE FINAL ARCHETYPE CONTEXT
  // ============================================================
  return {
    context: archetypePrompt,
    selectedArchetypes: finalCoreBase,
    onDemandLibrary: Object.values(availableOnDemand).flat(),
  };
}
