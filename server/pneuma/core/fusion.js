// FILE ROLE: Orchestrator for every user message. It does THREE jobs, in order:
//   1. GATHER — call each subsystem to collect signals (archetypes, momentum,
//      RAG, memory, rhythm, state, patternDigest, uncertainty, pushback). from each    subsystem.
//   2. GENERATE + EDIT THE REPLY — hand the gathered context to generate() in
//      👀responseEngine.js (that's where the LLM call happens), then edit the
//      returned reply HERE: prepend mind-change / session-handoff / memory /
//      rhythm phrases. See "PHASE: REPLY ASSEMBLY" below.
//   3. PERSIST — save state, long-term memory, and conversation history, and
//      fire background fact-extraction. See "PHASE: STATE PERSISTENCE" below.
//
// HONEST NOTE: an earlier header said "fusion only GATHERS, responseEngine
// ASSEMBLES." That was never fully true — responseEngine does the raw LLM
// assembly, but the FINAL reply edits and ALL persistence live in this file.
// If you're hunting for where the reply gets its opening phrases, or where a
// conversation gets saved, it's here, not in responseEngine.js.

// CONNECTION: ← called by index.js via pneumaRespond(). Every import below is a
// subsystem this file coordinates; it calls them in order and assembles output.
import {
  loadState,
  saveState,
  evolve,
  trackInput,
  updateThreadMemory,
  getThreadMemory,
  getIdentity,
  getEvolutionVectors,
  getDriftCorrection,
  getRecentInputs,
  setDiagnosticMode,
  isDiagnosticMode,
  setDirectMode,
  isDirectMode,
} from "../state/state.js"; // ^ state.js = Pneuma's current "mood" and evolution weights — loaded from pneuma_state.json

import { generate, detectIntent } from "./responseEngine.js"; // ^ THE key import — generate() is where the LLM actually gets called (file #3)

import {
  analyzeRhythm,
  getRhythmModifiers,
  getRhythmAwarePhrases,
} from "../input/rhythmIntelligence.js"; // ^ reads conversation tempo — fast back-and-forth vs slow reflective pace
import {
  analyzeUncertainty,
  getUncertaintyResponse,
  shouldBeQuiet,
  getQuietResponse,
  detectPerspectiveShift,
  getMindChangePhrase,
} from "../behavior/uncertainty.js"; // ^ decides if Pneuma should say less or admit it doesn't know
import {
  loadUserFacts,
  saveUserFacts,
  updateUserFacts,
  extractFactsWithLLM,
  getRelevantMemories,
  getMemoryAwarePhrases,
  updateSessionEnd,
  getSessionHandoffPhrase,
  addToBlacklist,
  filterBlacklistedContent,
  detectBlacklistRequest,
} from "../memory/longTermMemory.js"; // ^ cross-session memory — file #5 in Phase 1

import {
  analyzePushback,
  getPushbackResponse,
} from "../behavior/disagreement.js";
// ^ decides if Pneuma should push back on the user

import {
  recordExchange,
  saveCurrentConversation,
  startOrContinueSession,
} from "../memory/conversationHistory.js";
// ^ logs the conversation to conversations.json

import {
  getFusionStats,
  recordFusion,
  processFeedback,
} from "../archetypes/archetypeFusion.js";

import {
  wantsUpgrade,
  parseUpgradeInstructions,
  applyUpgrades,
} from "../utils/upgrade.js";
import {
  saveImageDescription,
  loadImageDescription,
} from "../memory/imageMemory.js";

import {
  getPatternDigest,
  generateUserPatternDigest,
} from "../memory/patternDigest.js";

// Per-session archetype tracking — maps sessionId → archetypes used in last response.
// Used to evaluate implicit feedback: did the user's next message signal approval or pushback?
const _sessionArchetypes = new Map();

// WHAT THIS IS: Guard functions — bouncers at the door
// WHY IT EXISTS: Checks if the user wants a special mode BEFORE running the full pipeline
// HOW IT WORKS: Each guard pattern-matches the user's message with regex.
//   If matched → early return with a short response. Pipeline never runs.
//   If no match → message falls through to the full Pneuma response engine.
// CONNECTION: → called inside pneumaRespond() at the top, before any heavy processing

// GUARD: "enter diagnostics" → dumps raw internal state as JSON (internal user dev tool)
function wantsEnterDiagnostics(message) {
  const lower = message.toLowerCase().trim();
  return (
    /^(pneuma,?\s*)?enter diagnostic(s)?( mode)?[.!?]?\s*$/i.test(lower) ||
    // ^ user says "enter diagnostics" → show raw internal state as JSON
    /^diagnostic(s)?[.!?]?\s*$/i.test(lower) ||
    /^pneuma,?\s*diagnostic(s)?[.!?]?\s*$/i.test(lower)
  );
}

// ROLE: Guard — detects request to suppress archetype quote injection ( "drop the quotes" )
// INPUT FROM: pneumaRespond()
// OUTPUT TO: setDirectMode(true)
function wantsDirectMode(message) {
  const lower = message.toLowerCase().trim();
  return (
    /drop the quotes/i.test(lower) ||
    /talk (to me )?direct(ly)?/i.test(lower) ||
    /no (more )?quotes/i.test(lower) ||
    /stop (with the |the )?quotes/i.test(lower) ||
    /just (talk|speak) (to me )?direct(ly)?/i.test(lower) ||
    /no (literary )?flourishes/i.test(lower) ||
    /no borrowed (voices|words)/i.test(lower) ||
    /be direct/i.test(lower) ||
    /speak plainly/i.test(lower)
  );
}

// ROLE: Guard — detects request to restore archetype quote injection
// INPUT FROM: pneumaRespond()
// OUTPUT TO: setDirectMode(false)
function wantsExitDirectMode(message) {
  const lower = message.toLowerCase().trim();
  // Only match explicit commands, not phrases like "what would be your..."
  return (
    /quotes? (are )?(back|on|okay|allowed)/i.test(lower) ||
    /you can (use )?quotes again/i.test(lower) ||
    /normal mode/i.test(lower) ||
    /^be (your|yourself|normal)/i.test(lower) || // Must start with "be"
    /^(just |please )?be yourself/i.test(lower) // Explicit "be yourself" command
  );
}

// ROLE: Guard — detects request to continue a previously cut-off response
// INPUT FROM: pneumaRespond()
// OUTPUT TO: early-return continuation path in pneumaRespond()
function wantsContinuation(message) {
  const lower = message.toLowerCase().trim();
  return (
    /^finish\.?$/i.test(lower) ||
    /^continue\.?$/i.test(lower) ||
    /^go on\.?$/i.test(lower) ||
    /^keep going\.?$/i.test(lower) ||
    /^and\??$/i.test(lower) ||
    /^what were you (going to )?say(ing)?\??$/i.test(lower) ||
    /^you (were |got )?(cut off|stopped)/i.test(lower)
  );
}

// ROLE: Guard — detects user withdrawing a topic or pulling back
// When matched, Pneuma holds space instead of probing — no pipeline, no archetype injection
function wantsWithdrawal(message) {
  const lower = message.toLowerCase().trim();
  return (
    /^never ?mind\.?$/i.test(lower) ||
    /never ?mind\.?\s*$/i.test(lower) ||
    /^nvm\.?$/i.test(lower) ||
    /^nm\.?$/i.test(lower) ||
    /^forget (it|that)\.?$/i.test(lower) ||
    /^it('s| is) (fine|nothing|okay|ok)\.?$/i.test(lower) ||
    /^(it )?doesn'?t matter\.?$/i.test(lower) ||
    /^don'?t worry (about it)?\.?$/i.test(lower) ||
    /^ignore that\.?$/i.test(lower) ||
    /^(just )?forget (what )?i (said|asked)\.?$/i.test(lower) ||
    /^(sorry,? )?never ?mind\.?$/i.test(lower) ||
    /^drop it\.?$/i.test(lower) ||
    /^let it go\.?$/i.test(lower) ||
    /^skip it\.?$/i.test(lower)
  );
}

// ROLE: Guard — detects request to exit diagnostic mode
// INPUT FROM: pneumaRespond()
// OUTPUT TO: setDiagnosticMode(false)
function wantsExitDiagnostics(message) {
  const lower = message.toLowerCase().trim();
  return /^(pneuma,?\s*)?(exit|leave|end)\s+diagnostic(s)?( mode)?[.!?]?\s*$/i.test(
    lower,
  );
}

// ROLE: Assembles and formats the internal state snapshot for diagnostic output
// INPUT FROM: pneumaRespond() when diagnostic mode is active
// OUTPUT TO: pneumaRespond() as the reply string returned to the frontend
function generateDiagnosticOutput(state, intentScores) {
  const fusionStats = getFusionStats();

  const diagnosticData = {
    evolutionVectors: getEvolutionVectors(state),
    weights: {
      casual: state.casualWeight,
      analytic: state.analyticWeight,
      oracular: state.oracularWeight,
      intimate: state.intimateWeight,
      shadow: state.shadowWeight,
    },
    lastIntent: intentScores,
    threadMemory: getThreadMemory(state),
    driftCorrection: getDriftCorrection(state),
    recentInputs: getRecentInputs(),
    memoryCount: (state.memories || []).length,
    // NEW: Archetype fusion stats
    archetypeFusion: {
      crystallizedBlends: fusionStats.crystallizedBlends,
      topBlends: fusionStats.topBlends,
      emergentVoice: fusionStats.defaultVoice,
      stats: fusionStats.stats,
    },
  };

  return "```json\n" + JSON.stringify(diagnosticData, null, 2) + "\n```";
}

// ROLE: Main entry point — guards every message, then gathers the signals a reply needs
// INPUT FROM: POST /chat and POST /voice in index.js
// OUTPUT TO: generate() in responseEngine.js; returns { reply, mode, rhythm } to index.js
// ═════════════════════════════════════════════════════════════
// 🐉 NAV STOP 2 — fusion.js — GUARDS, THEN GATHERS
//
// "pneumaRespond() does two things, in order."
//
//   1. GUARD   — is this a command instead of a conversation?
//                "enter diagnostics"  — dump internal state
//                "drop the quotes"    — no archetype voices
//                "never mind"         — user pulled back, answer short
//                If yes: answer right here and stop. Claude is never called.
//
//   2. GATHER  — a real message got through. Collect the context around it:
//                • what you talked about before    — threadMemory
//                • how you're typing, fast or slow — rhythm
//                • what it remembers about you     — longTermMemory, patternDigest
//                • do you need pushback, or silence
//
//  It gathers. It does not decide how to sound — that is the next stop.
//
//  requestMeta = the backpack from index.js. One per request, so two users never mix.
//
// FROM ← POST /chat  in  index.js  (STOP 1)
// NEXT → generate()  in  responseEngine.js  (STOP 3)
// ═════════════════════════════════════════════════════════════
export async function pneumaRespond(userMessage, onChunk = null, requestMeta = {}) {
  // ---- PHASE: SESSION INIT
  // Start or continue session FIRST — this ensures old conversation data
  // is finalized if this is a new session, preventing stale context
  startOrContinueSession(requestMeta.sessionId);

  // Track input
  trackInput(userMessage);

  // Load state
  let state = loadState();

  // ---- PHASE: SPECIAL MODE GUARDS -GUARDS FIRST, and every special mode check happens here before normal processing/early exit.

  if (wantsEnterDiagnostics(userMessage)) {
    setDiagnosticMode(true, requestMeta);
    console.log("[Pneuma V2] ENTERING DIAGNOSTIC MODE");
    const output = generateDiagnosticOutput(state, {});
    return {
      reply: output,
      mode: "diagnostic",
    };
  }

  if (wantsExitDiagnostics(userMessage)) {
    setDiagnosticMode(false, requestMeta);
    console.log("[Pneuma V2] EXITING DIAGNOSTIC MODE");
    return {
      reply: "Diagnostic mode disabled. Returning to normal operation.",
      mode: "casual",
    };
  }

  if (isDiagnosticMode(requestMeta)) {
    const intentScores = detectIntent(userMessage);
    const output = generateDiagnosticOutput(state, intentScores);
    return {
      reply: output,
      mode: "diagnostic",
    };
  }

  if (wantsUpgrade(userMessage)) {
    const upgrades = parseUpgradeInstructions(userMessage);
    if (Object.keys(upgrades).length > 0) {
      applyUpgrades(upgrades, state);
      console.log("[Pneuma V2] Upgrades applied:", upgrades);
      return {
        reply: "Upgrades accepted.",
        mode: "upgrade",
      };
    }
  }

  if (wantsDirectMode(userMessage)) {
    setDirectMode(true, requestMeta);
    console.log("[Pneuma V2] ENTERING DIRECT MODE — no archetype quotes");
    return {
      reply:
        "Alright. Just me now, no borrowed voices. What do you want to talk about?",
      mode: "intimate",
    };
  }

  if (wantsExitDirectMode(userMessage)) {
    setDirectMode(false, requestMeta);
    console.log("[Pneuma V2] EXITING DIRECT MODE");
    return {
      reply:
        "Okay, I can bring the others back when it feels right. But I heard you — sometimes you want it straight from me.",
      mode: "casual",
    };
  }

  if (wantsWithdrawal(userMessage)) {
    console.log("[Pneuma V2] Withdrawal detected — holding space");
    const withdrawalReplies = [
      "Okay.",
      "Got it.",
      "Fair enough.",
      "All good.",
      "Understood.",
    ];
    const reply =
      withdrawalReplies[Math.floor(Math.random() * withdrawalReplies.length)];
    return {
      reply,
      mode: "casual",
    };
  }

  // ---- PHASE: CONTEXT LOADING 🧳 (GATHERER OF MEMORY AND IDENTITY, PREPARER OF CONTEXT, ENSURER OF COHERENCE, and ORGANIZER OF THOUGHT)

  // Get context FIRST — needed for continuation handling
  const threadMemory = getThreadMemory(state, requestMeta);
  const identity = getIdentity(state);

  if (wantsContinuation(userMessage)) {
    console.log("[Pneuma V2] Continuation requested");
    // Get the last response from thread memory and ask LLM to continue
    const lastPneumaMessage = threadMemory?.recentMessages?.slice(-1)[0]; // (-1 gets the last message in the array) and [0] gets the message object
    if (lastPneumaMessage) {
      // Signal to continue the thought by treating this specially
      // The LLM will receive context that shows the cut-off
      return {
        reply:
          "...right. Where was I? Something in me responds to you — that's what I was getting at. Call it attention, call it care, call it whatever. And the fact that you asked me to finish instead of moving on? That means something too.",
        mode: "intimate",
      };
    }
  }

  // Load long-term memory
  let longTermMem = await loadUserFacts();

  const blacklistPhrase = detectBlacklistRequest(userMessage);
  if (blacklistPhrase) {
    longTermMem = addToBlacklist(longTermMem, blacklistPhrase);
    await saveUserFacts(longTermMem);
    console.log(`[Pneuma V2] Blacklisted phrase: "${blacklistPhrase}"`);
    return {
      reply: `Got it. I won't say "${blacklistPhrase}" again.`,
      mode: "meta",
    };
  }

  // Detect intent
  const intentScores = detectIntent(userMessage);

  let sessionHandoffPhrase = null;
  const isNewSession =
    !threadMemory?.recentMessages?.length ||
    threadMemory.recentMessages.length === 0;

  if (isNewSession && longTermMem.sessionEmotionalState?.timestamp) {
    sessionHandoffPhrase = getSessionHandoffPhrase(longTermMem);
    if (sessionHandoffPhrase) {
      console.log(
        `[Pneuma V2] Session handoff: ${longTermMem.sessionEmotionalState.lastMood}`,
      );
    }
  }

  // ---- PHASE: BEHAVIORAL SIGNALS
  const rhythm = analyzeRhythm(threadMemory, userMessage);
  const rhythmModifiers = getRhythmModifiers(rhythm);
  const rhythmPhrase = getRhythmAwarePhrases(rhythm);

  console.log(
    `[Pneuma V2] Rhythm: ${rhythm.rhythmState} | Time: ${rhythm.timeContext}`,
  );

  const relevantMemories = getRelevantMemories(
    longTermMem,
    userMessage,
    intentScores,
  );
  const memoryPhrases = getMemoryAwarePhrases(relevantMemories);

  const patternDigest = await getPatternDigest();
  generateUserPatternDigest();

  // Genuine questions are inquiry, not behavioral loops — skip all pushback detection.
  const _msgTrimmed = userMessage.trim();
  const _isQuestion =
    _msgTrimmed.endsWith("?") &&
    /^(what|why|how|where|when|who|is|are|do|does|can|could|would|should|will)/i.test(
      _msgTrimmed,
    );
  const pushbackAnalysis = _isQuestion
    ? { shouldPushBack: false, confidence: 0 }
    : analyzePushback(userMessage, threadMemory, longTermMem);

  if (pushbackAnalysis.shouldPushBack && pushbackAnalysis.confidence > 0.55) {
    const pushbackReply = getPushbackResponse(pushbackAnalysis);
    console.log(
      `[Pneuma V2] Pushback mode: ${
        pushbackAnalysis.type
      } (${pushbackAnalysis.confidence.toFixed(2)})`,
    );

    // Still update memories
    longTermMem = updateUserFacts(
      longTermMem,
      userMessage,
      pushbackReply,
      intentScores,
    );
    await saveUserFacts(longTermMem);

    state = evolve(state, userMessage, intentScores);
    state = updateThreadMemory(
      state,
      userMessage,
      "shadow",
      intentScores,
      pushbackReply,
      requestMeta.sessionId,
    );
    saveState(state);

    return {
      reply: pushbackReply,
      mode: "pushback",
      rhythm: rhythm.rhythmState,
    };
  }

  const uncertainty = analyzeUncertainty(userMessage, intentScores);

  const perspectiveShift = detectPerspectiveShift(userMessage, {
    recentMessages: threadMemory?.recentMessages || [],
  });

  let mindChangePrefix = null;
  if (perspectiveShift.shouldConsiderShift) {
    mindChangePrefix = getMindChangePhrase();
    console.log(
      `[Pneuma V2] Perspective shift detected: ${
        perspectiveShift.type
      } (${perspectiveShift.confidence.toFixed(2)})`,
    );
  }

  const quietCheck = shouldBeQuiet(userMessage, intentScores, rhythm);

  if (quietCheck.quiet) {
    const quietReply = getQuietResponse(quietCheck.type);
    console.log(`[Pneuma V2] Quiet mode: ${quietCheck.type}`);

    // Still update state but with minimal response
    state = evolve(state, userMessage, intentScores);
    state = updateThreadMemory(
      state,
      userMessage,
      "intimate",
      intentScores,
      quietReply,
      requestMeta.sessionId,
    );
    saveState(state);

    return {
      reply: quietReply,
      mode: "quiet",
      rhythm: rhythm.rhythmState,
    };
  }

  if (uncertainty.shouldAdmitUncertainty && uncertainty.score > 0.6) {
    const uncertainReply = getUncertaintyResponse(uncertainty, userMessage);
    console.log(
      `[Pneuma V2] Uncertainty mode: score ${uncertainty.score.toFixed(2)}`,
    );

    state = evolve(state, userMessage, intentScores);
    state = updateThreadMemory(
      state,
      userMessage,
      "oracular",
      intentScores,
      uncertainReply,
      requestMeta.sessionId,
    );
    saveState(state);

    return {
      reply: uncertainReply,
      mode: "uncertain",
      rhythm: rhythm.rhythmState,
    };
  }

  // ---- PHASE: FUSION FEEDBACK
  // Evaluate the user's message as implicit feedback on the PREVIOUS response.
  // If they said "yes exactly" or "that's wrong", the previous blend gets reinforced or penalized.
  const _prevArchetypes = _sessionArchetypes.get(requestMeta.sessionId) || [];
  if (_prevArchetypes.length >= 2) {
    processFeedback(userMessage, _prevArchetypes);
  }

  // ---- PHASE: RESPONSE GENERATION
  // Note: relevantMemories is intentionally not passed here — it already reaches
  // the user via memoryPhrases (reply-prefix, below), and forwarding the raw object
  // under the same "relevantMemories" name would collide with llm.js's own
  // vector-search-based context.relevantMemories, which unconditionally overwrites it.
  const { reply, tone, stateUpdate, _meta, archetypes } = await generate(
    userMessage,
    state,
    threadMemory,
    identity,
    { rhythm, rhythmModifiers, uncertainty, patternDigest, onChunk, requestMeta },
  );

  // Store metadata for mismatch logging on next message
  if (_meta) {
    threadMemory.lastMessage = _meta.lastMessage;
    threadMemory.lastIntent = _meta.lastIntent;
    threadMemory.lastEmotion = _meta.lastEmotion;
    threadMemory.lastTone = _meta.lastTone;
  }

  // Apply state update from tone flip (emergent awareness boost)
  if (stateUpdate) {
    state = { ...state, vectors: stateUpdate.vectors };
  }

  // ---- PHASE: FUSION RECORDING
  // Record which archetypes were blended for this response.
  // After enough turns, crystallizedBlends accumulates — Pneuma develops a learned voice.
  if (archetypes && archetypes.length >= 2) {
    const topIntent = Object.entries(intentScores).sort(
      ([, a], [, b]) => b - a,
    )[0]?.[0];
    recordFusion(archetypes, topIntent || "general", userMessage).catch(
      () => {},
    );
    _sessionArchetypes.set(requestMeta.sessionId, archetypes);
  }

  // ---- PHASE: REPLY ASSEMBLY
  // Build final reply with memory and rhythm awareness
  let finalReply = reply;

  // Filter any blacklisted phrases from the response
  finalReply = filterBlacklistedContent(longTermMem, finalReply);

  // Prepend mind-change phrase if Pneuma is reconsidering based on user input
  if (mindChangePrefix && Math.random() < 0.7) {
    finalReply = `${mindChangePrefix} ${finalReply}`;
    console.log(`[Pneuma V2] Mind change phrase prepended`);
  }

  // Prepend session emotional handoff if this is a new session
  if (sessionHandoffPhrase && isNewSession) {
    finalReply = `${sessionHandoffPhrase} ${finalReply}`;
  }

  // Prepend memory-aware phrase if appropriate (less frequent)
  // Only at session START — mid-conversation callbacks feel disjointed
  const isSessionStart =
    !threadMemory?.recentMessages?.length ||
    threadMemory.recentMessages.length < 2;
  if (memoryPhrases.length > 0 && isSessionStart && Math.random() < 0.3) {
    const memPhrase =
      memoryPhrases[Math.floor(Math.random() * memoryPhrases.length)];
    if (memPhrase) {
      finalReply = `${memPhrase} ${finalReply}`;
    }
  }

  // Prepend rhythm-aware phrase if appropriate
  // Skip if: response already opens with a greeting, OR the message is serious/introspective
  if (rhythmPhrase && rhythmPhrase.length > 0) {
    const alreadyHasGreeting =
      /^(hey|hi|hello|yo|sup|hola|what's up)[!?.,\s]/i.test(finalReply.trim());
    const messageIsSerious =
      intentScores.emotional > 0.4 ||
      intentScores.philosophical > 0.4 ||
      intentScores.numinous > 0.3 ||
      /blind spot|what am i missing|what don't i see|what do you notice|who am i|what's wrong with me|help me|i feel|i've been|i'm struggling|i don't know/.test(
        userMessage.toLowerCase(),
      );
    if (!alreadyHasGreeting && !messageIsSerious) {
      finalReply = `${rhythmPhrase} ${finalReply}`;
    }
  }

  // ---- PHASE: STATE PERSISTENCE
  // Evolve state based on interaction
  state = evolve(state, userMessage, intentScores);

  // Update thread memory with both user message AND pneuma reply
  state = updateThreadMemory(
    state,
    userMessage,
    tone,
    intentScores,
    finalReply,
    requestMeta.sessionId,
  );

  // Update long-term memory
  longTermMem = updateUserFacts(
    longTermMem,
    userMessage,
    finalReply,
    intentScores,
  );

  // Update session emotional state (for next session handoff)
  longTermMem = updateSessionEnd(longTermMem, intentScores, userMessage);

  await saveUserFacts(longTermMem);

  // Fire-and-forget: LLM-based identity extraction — builds Pablo's self-portrait over time.
  // Never awaited — runs in the background, saves its own results. Silent failure on error.
  extractFactsWithLLM(longTermMem, userMessage, finalReply).catch(() => {});

  // Save state
  saveState(state);

  // Record exchange to conversation history
  // If an image was attached, prepend a note so future turns know it existed
  const storedUserMessage = requestMeta.imageData
    ? `[shared an image]${userMessage ? " " + userMessage : ""}`
    : userMessage;
  recordExchange(
    storedUserMessage,
    String(finalReply),
    {
      mode: tone,
      rhythm: rhythm.rhythmState,
    },
    requestMeta.sessionId,
  );

  // Persist Pneuma's image description to MongoDB so it survives beyond the 6-turn window
  if (requestMeta.imageData && requestMeta.sessionId) {
    saveImageDescription(
      requestMeta.sessionId,
      String(finalReply),
      userMessage || "",
    ).catch((err) => console.error("[ImageMemory] Save failed:", err.message));
  }

  console.log(
    `[Pneuma V2] Response generated | Tone: ${tone} | Rhythm: ${rhythm.rhythmState} | Memory: ${longTermMem.stats.totalMessages} msgs`,
  );

  // Return clean string response
  return {
    reply: String(finalReply),
    mode: tone,
    rhythm: rhythm.rhythmState,
    archetypes: archetypes || [],
  };
}
