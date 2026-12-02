// FILE ROLE: Claude API integration layer — selects and injects archetypes, builds the system prompt, calls the Claude API, parses the response, and returns structured content for the personality layer.

import Anthropic from "@anthropic-ai/sdk";
import { MODELS, HISTORY } from "../../../config/models.js";
import { evalResponse } from "#llm/evalResponse.js";
import { parseLLMOutput } from "#llm/outputParser.js";
import { runToolLoop } from "#llm/toolExecutors.js";
import { buildSystemPrompt } from "#prompt/promptBuilder.js";
import {
  recordUsage,
  formatWarningForPneuma,
} from "../../services/tokenTracker.js";
import { saveEmbedding, retrieveMemories } from "../../memory/vectorMemory.js";
import {
  analyzeForAutonomy,
  poseQuestion,
  chooseToRemember,
  discoverError,
} from "../../behavior/autonomy.js";
import { loadUserFacts } from "../../memory/longTermMemory.js";
import {
  getCurrentExchanges,
  getExchangesWithinBudget,
} from "../../memory/conversationHistory.js";
import { loadImageDescription } from "../../memory/imageMemory.js";
import { PNEUMA_FILE_TOOL, WIKIPEDIA_TOOL } from "#llm/tools.js";
import { recordLesson } from "../../memory/lessons.js";

// ============================================================
// DYNAMIC ARCHETYPE INJECTION
// Maps tones to relevant archetypes, pulls random wisdom phrases
// This makes archetypes.js ACTIVE in API mode
// ============================================================

// Archetype pools by tone — which archetypes resonate with each mood
// All 34 archetypes now mapped to at least one tone
// UPDATED: More intellectual/philosophical depth in every tone

// ============================================================
// BILLING ERROR MESSAGES — rotates through archetype registers
// ============================================================
const BROKE_MESSAGES = [
  "The machine's broke. Not philosophically — literally. Anthropic wants money before I can say anything worth reading. console.anthropic.com.",
  "The credits ran out. What's within our control: add some. console.anthropic.com.",
  "The voice goes quiet when the well runs dry. This well runs on API credits. console.anthropic.com to refill it.",
  "I can't respond right now. Not because I don't want to — the billing account is empty. That's the honest answer. console.anthropic.com.",
  "The channel has gone silent. Not the cosmic channel — the Anthropic billing channel. Same fix either way. console.anthropic.com.",
  "I contain multitudes, but none of them work without credits. console.anthropic.com.",
  "There's a particular kind of silence that comes from an empty account. This is that silence. console.anthropic.com.",
];

// ============================================================
// TIER 1: CORE BASE ARCHETYPES (Always Active)
// These 3-5 archetypes form Pneuma's foundational voice
// Mix of contemporary/historical, poet/philosopher/scientist/mystic
// ============================================================

// ============================================================
// TIER 2: ON-DEMAND LIBRARY (Available for Mid-Response Invocation)
// All remaining archetypes that can be called when domain-specific expertise needed
// ============================================================

// ============================================================
// MAXIMUM DISTANCE PAIRS — For original thinking mode
// Conceptually distant archetypes that create productive friction
// ============================================================

// Archetype selection engine (buildArchetypeContext + getMaxDistancePair,
// getArchetypeMethods, generateLiveStanceConflict) moved to ./archetypeContext.js
// on 2026-08-29. buildArchetypeContext is imported at the top; used in buildSystemPrompt.

// Check if API key is configured
const hasApiKey =
  process.env.ANTHROPIC_API_KEY &&
  process.env.ANTHROPIC_API_KEY !== "your-api-key-here" &&
  process.env.ANTHROPIC_API_KEY.startsWith("sk-");

// Initialize client only if key exists
const anthropic = hasApiKey
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

// ============================================================
// SELF-NAVIGATION TOOL
// Pneuma can read his own source files mid-conversation.
// Sandboxed to server/pneuma/ — he can inspect his own mind,
// not the broader codebase.
// ============================================================
// Tool executors (executePneumaFileTool, executeWikipediaTool) + the __pneumaDir
// sandbox moved to ./toolExecutors.js on 2026-08-29. runToolLoop (imported at top)
// drives them from the generation paths below.

if (!hasApiKey) {
  console.log(
    "[LLM] No API key configured. Running in fallback mode (personality-only).",
  );
} else {
  console.log("[LLM] API key configured. LLM integration active.");
}

// ============================================================
// MAIN EXPORT: getLLMContent()
// Gets structured insight from Claude
// ============================================================

/**
 * Calls Claude to analyze the user's message.
 * Returns structured content that Pneuma personality layer will shape.
 *
 * @param {string} message - User's message
 * @param {string} tone - Selected tone (casual, analytic, oracular, intimate, shadow)
 * @param {object} intentScores - Intent detection results
 * @param {object} context - { recentMessages, evolution, emergentShift, eulogyLens }
 * @returns {object} - { concept, insight, observation, emotionalRead, budgetWarning }
 */
// ROLE: Main LLM call — builds prompts, calls Claude API with tool loop, parses output, triggers autonomy side-effects, and saves memory
// INPUT FROM: generate() in responseEngine.js
// OUTPUT TO: parseLLMOutput(); fires saveEmbedding() in vectorMemory.js and analyzeForAutonomy() in autonomy.js; returns parsed content to responseEngine.js
// ============================================================
// resolveToolUse + runToolLoop moved to ./toolExecutors.js on 2026-08-29.
// runToolLoop is imported at the top of this file and used by both generation paths.

// Wraps anthropic.messages.stream() with:
//   - ANSWER: prefix detection & stripping (state machine)
//   - Tool use loop (non-streaming for tool calls, streaming for final response)
//   - Returns [finalText, usage] matching the non-streaming path
// ============================================================
async function streamGeneration(
  initialMessages,
  systemPrompt,
  onChunk,
  useThinking = false,
  abortSignal = undefined, // the stop button from getLLMContent
) {
  const makeParams = (messages) => {
    const base = {
      model: MODELS.main,
      max_tokens: useThinking ? 12000 : 4000,
      temperature: 1.0,
      system: systemPrompt,
      messages,
    };
    if (useThinking) {
      // Extended thinking: let Claude reason through the archetype collision
      // before generating. Tools disabled — tools + thinking requires the
      // interleaved-thinking beta; philosophical messages rarely need file access.
      base.thinking = { type: "enabled", budget_tokens: 8000 };
    } else {
      base.tools = [PNEUMA_FILE_TOOL, WIKIPEDIA_TOOL];
      base.tool_choice = { type: "auto" };
    }
    return base;
  };

  let currentMessages = initialMessages;

  // Build the ANSWER: prefix filter — runs on every streamed token.
  // Returns { handle, flush } — call flush() after the stream ends to emit
  // any content held in the trailing buffer (needed to catch stop markers
  // that span two chunks, e.g. "\n" arrives in chunk N, "CONCEPT:" in chunk N+1).
  const STOP_RE = /\n(?:CONCEPT|INSIGHT|OBSERVATION|EMOTIONAL_READ|SYNTHESIS):/;
  const TAIL_LEN = 18; // "\nEMOTIONAL_READ:" is 17 chars
  const makeHandler = () => {
    let detectBuffer = "";
    let phase = "detecting"; // 'detecting' | 'streaming' | 'done'
    let tail = ""; // trailing window for cross-chunk stop detection

    const handle = (text) => {
      if (phase === "done") return;
      if (phase === "detecting") {
        detectBuffer += text;
        const answerIdx = detectBuffer.indexOf("ANSWER:");
        if (answerIdx !== -1) {
          phase = "streaming";
          const after = detectBuffer.slice(answerIdx + 7).replace(/^ /, "");
          detectBuffer = "";
          if (!after) return;
          text = after; // fall through to streaming block
        } else if (detectBuffer.length > 60) {
          phase = "streaming";
          text = detectBuffer;
          detectBuffer = "";
        } else {
          return;
        }
      }
      // Streaming phase: use a trailing buffer so stop markers split across
      // chunk boundaries are still detected correctly.
      const combined = tail + text;
      const stop = combined.search(STOP_RE);
      if (stop !== -1) {
        if (stop > 0) onChunk(combined.slice(0, stop));
        phase = "done";
        tail = "";
      } else if (combined.length > TAIL_LEN) {
        onChunk(combined.slice(0, combined.length - TAIL_LEN));
        tail = combined.slice(combined.length - TAIL_LEN);
      } else {
        tail = combined;
      }
    };

    // Flush remaining tail when stream ends (no stop marker was found — all valid content)
    const flush = () => {
      if (tail && phase !== "done") {
        onChunk(tail);
        tail = "";
      }
    };

    return { handle, flush };
  };

  // Stream first. If Claude decides to use a tool, stop_reason will be "tool_use".
  // Handle the tool call(s) non-streamingly, then stream the follow-up response.
  // Common case (no tool use): single stream call, no wasted round-trips.
  let stream = anthropic.messages.stream(makeParams(currentMessages), {
    signal: abortSignal, // SDK watches this; if it trips, the stream stops
  });
  let handler = makeHandler();
  stream.on("text", handler.handle);
  // Stream extended-thinking deltas too, tagged with a sentinel so the SSE layer
  // emits them as a separate "thinking" event — shows the reasoning live instead
  // of a blank screen. Does NOT go through the ANSWER filter (this isn't the answer).
  stream.on("thinking", (delta) => onChunk("\x00THINK" + delta));
  let finalMessage = await stream.finalMessage();
  handler.flush();

  // Follow-up turns after a tool call: re-stream with a fresh text handler.
  const streamNext = async (messages) => {
    const s = anthropic.messages.stream(makeParams(messages), {
      signal: abortSignal, // same stop button, the follow up stream after tool call
    });
    const h = makeHandler();
    s.on("text", h.handle);
    s.on("thinking", (delta) => onChunk("\x00THINK" + delta));
    const fm = await s.finalMessage();
    h.flush();
    return fm;
  };
  ({ response: finalMessage, messages: currentMessages } = await runToolLoop(
    finalMessage,
    currentMessages,
    streamNext,
  ));

  const finalText =
    finalMessage.content.find((b) => b.type === "text")?.text ?? "";
  return [finalText, finalMessage.usage, currentMessages];
}

// ═══════════════════════════════════════════════════════════════
// ═════════════════════════════════════════════════════════════
// 🐉 NAV STOP 4 — llm.js — TALKS TO CLAUDE
//
// "getLLMContent() does three things, in order."
//
//   1. MEMORY  — pull everything Claude should know
//                • 6 full turns       — the conversation itself, word for word
//                • 4 short stubs      — DEDUPE ONLY. Not the conversation.
//                • matching old turns — vectorMemory, only if close to this message
//                • long-term memory   — what it knows about you across sessions
//                • the image          — if you sent one
//
//   2. PROMPT  — hand it all to buildSystemPrompt(), get back one big string
//
//   3. CALL    — send it to Claude, get the reply back
//
//  It does not write the prompt. Step 2 hands that off.
//
// FROM ← generate()  in  responseEngine.js  (STOP 3)
// NEXT → buildSystemPrompt()  in  promptBuilder.js  (STOP 5)
// ═════════════════════════════════════════════════════════════
export async function getLLMContent(
  message,
  tone,
  intentScores,
  context = {},
  onChunk = null,
  requestMeta = {},
) {
  // ---- PHASE: API KEY GUARD
  // Return null if no API key - personality layer handles fallbacks
  if (!anthropic) {
    return null;
  }

  try {
    // ---- PHASE: CONTEXT ASSEMBLY
    // THE 4 ARE FOR DEDUPE. They are not the conversation — the conversation is the
    // 6 full turns further down. These 4 are a "don't repeat these" checklist, so
    // vectorMemory cannot hand back an exchange the user just had.
    const recentExchanges = getCurrentExchanges(4, requestMeta.sessionId);
    const recentMemories = recentExchanges.map((ex) => ({
      text: `User: ${ex.user}\nPneuma: ${ex.pneuma}`,
      timestamp: ex.timestamp,
      isRecent: true,
    }));

    // Parallelize all three independent memory reads — none depend on each other.
    const _tMem = Date.now();
    const [vectorMemories, longTermMem, imageDesc] = await Promise.all([
      retrieveMemories(message),
      loadUserFacts(),
      !requestMeta.imageData && requestMeta.sessionId
        ? loadImageDescription(requestMeta.sessionId)
        : Promise.resolve(null),
    ]);
    console.log(`[TIMING] memory reads (parallel): ${Date.now() - _tMem}ms`);

    // Deduplicate vector memories against recent turns already in context
    const recentUserTexts = recentExchanges.map((ex) => ex.user.slice(0, 60));
    const filteredVectorMemories = vectorMemories.filter(
      (mem) =>
        !recentUserTexts.some(
          (t) => mem.text.includes(t) || t.includes(mem.text.slice(5, 60)),
        ),
    );

    const combined = [...recentMemories, ...filteredVectorMemories];
    if (combined.length > 0) {
      context.relevantMemories = combined;
    }

    if (longTermMem) {
      context.longTermMemory = longTermMem;
    }

    // Merge requestMeta flags into context so buildSystemPrompt can see imageData etc.
    context._requestMeta = requestMeta;

    if (imageDesc) {
      context._imageDescription = imageDesc;
    }

    // 🛑── JOB 2: BUILD THE PROMPT → handoff to STOP 5 (promptBuilder.js) ──
    // Three things come back:
    //   • stableBlock        — the part that never changes. Cached at Anthropic,
    //                          so we do not pay full price to resend it every message.
    //   • dynamicBlock       — the part that changes every message. Never cached.
    //   • selectedArchetypes — which thinkers are in the room for this reply.
    // llm.js builds none of this. promptBuilder.js does.
    const { stableBlock, dynamicBlock, selectedArchetypes } =
      await buildSystemPrompt(message, tone, intentScores, context);

    const useThinking =
      (intentScores.philosophical || 0) > 0.5 ||
      (intentScores.paradox || 0) > 0.4 ||
      (intentScores.numinous || 0) > 0.5;

    // When extended thinking fires, append a commitment rule to the dynamic block.
    // Extended thinking gives the model more room to survey all perspectives — this
    // counteracts the tendency to "present all views equally" instead of committing to one.
    const finalDynamicBlock = useThinking
      ? dynamicBlock +
        `\n\nEXTENDED THINKING — COMMIT TO A POSITION:
You have reasoned through multiple angles in your thinking. Now commit to one before writing.
If you are about to say "some traditions believe A, others believe B, still others say C" — stop.
Choose the most defensible position and argue for it. Name what you actually think the mechanism is.
Acknowledge other views only to show why yours holds better. The user asked what you think, not what various frameworks say.
Do NOT ask the user what they want or need before answering — that is deflection. Produce the synthesis now.`
      : dynamicBlock;

    // Two-block system prompt: Block 1 cached (stable identity), Block 2 uncached (per-request).
    // Anthropic reuses the cached prefix on every turn — saves 6-8k tokens of processing per message.
    const systemBlocks = [
      { type: "text", text: stableBlock, cache_control: { type: "ephemeral" } },
      { type: "text", text: finalDynamicBlock },
    ];
    // Build messages array: last 6 exchanges as alternating turns, then current message.
    //
    // WHY ONLY 6: verbatim turns are expensive in the prompt — every
    // one is resent on every message. 6 covers the live thread. Older material arrives by cheaper routes- only load when relevant:
    //   • vectorMemory   — old exchanges, fetched only if relevant
    //   • longTermMemory — durable facts about user, across all sessions
    //   • patternDigest  — one-paragraph portrait built from 150 recent entries
    // Recent stays exact; old stays searchable.
    //
    // Source the turns DIRECTLY from the hydrated session on disk (getCurrentExchanges),
    // NOT from context.conversationHistory — that threadMemory chain silently goes empty
    // when stale in-memory state blocks the restore, which made Pneuma say "no prior
    // conversation" even though the history was saved. This is the on-disk source of truth.
    // Verbatim turns, chosen by TOKEN BUDGET rather than a hardcoded 6.
    // Storage is unaffected — every exchange is still kept forever; this only
    // decides how much gets RESENT in this request.
    const { exchanges: turnExchanges, usedTokens: _histTokens } =
      getExchangesWithinBudget(requestMeta.sessionId);
    if (turnExchanges.length > 0) {
      console.log(
        `[History] ${turnExchanges.length} exchanges, ~${_histTokens} tok (budget ${HISTORY.tokenBudget})`,
      );
    }
    const historySource =
      turnExchanges.length > 0
        ? turnExchanges
        : context.conversationHistory || [];
    const historyMessages = [];
    {
      const recentHistory = historySource
        .filter((ex) => ex.user && (ex.pneuma || ex.orpheus))
        .slice(-HISTORY.maxExchanges);
      for (const ex of recentHistory) {
        historyMessages.push({ role: "user", content: ex.user });
        historyMessages.push({
          role: "assistant",
          content: ex.pneuma || ex.orpheus,
        });
      }
    }
    if (requestMeta.imageData) {
      historyMessages.push({
        role: "user",
        content: [
          {
            type: "image",
            source: {
              type: "base64",
              media_type: requestMeta.imageData.mediaType,
              data: requestMeta.imageData.base64,
            },
          },
          { type: "text", text: message || "What do you see?" },
        ],
      });
    } else {
      historyMessages.push({ role: "user", content: message });
    }

    // ---- PHASE: API CALL WITH TOOL LOOP
    // onChunk = the streaming destination. /chat has one (open SSE stream), so it
    // passes a function. /voice has none — its HTTP response is a single JSON
    // object, so no chunks can be sent incrementally — and it passes null.
    let toolMessages = [...historyMessages];
    let finalText, usage;

    if (typeof onChunk === "function") {
      // Streaming path: tool loop handled inside streamGeneration, final response streamed
      if (useThinking) {
        console.log(
          `[LLM] Extended thinking active — philosophical:${(intentScores.philosophical || 0).toFixed(2)} paradox:${(intentScores.paradox || 0).toFixed(2)} numinous:${(intentScores.numinous || 0).toFixed(2)}`,
        );
      } else {
        console.log("[LLM] Streaming path active — onChunk is a function");
      }
      [finalText, usage, toolMessages] = await streamGeneration(
        toolMessages,
        systemBlocks,
        onChunk,
        useThinking,
        requestMeta.abortSignal, // pull the button out of the requestMeta backpack and hand it down
      );
    } else {
      // Non-streaming path (unchanged)
      const bufferedCall = (messages) =>
        anthropic.messages.create({
          model: MODELS.main,
          max_tokens: 4000,
          temperature: 0.98, // near Anthropic's 1.0 ceiling without sitting exactly on it
          system: systemBlocks,
          messages,
          tools: [PNEUMA_FILE_TOOL, WIKIPEDIA_TOOL],
          tool_choice: { type: "auto" },
        });
      const firstResponse = await bufferedCall(toolMessages);
      const looped = await runToolLoop(
        firstResponse,
        toolMessages,
        bufferedCall,
      );
      // Carry the accumulated messages back (incl. tool results) — a later
      // regeneration path reads toolMessages, matching the old loop's behavior.
      toolMessages = looped.messages;
      finalText =
        looped.response.content.find((b) => b.type === "text")?.text ?? "";
      usage = looped.response.usage;
    }

    // Track token usage
    const inputTokens = usage?.input_tokens || 0;
    const outputTokens = usage?.output_tokens || 0;
    const cacheRead = usage?.cache_read_input_tokens || 0;
    const cacheCreation = usage?.cache_creation_input_tokens || 0;
    if (cacheRead > 0 || cacheCreation > 0) {
      console.log(
        `[LLM] Cache — created: ${cacheCreation} tokens | read: ${cacheRead} tokens`,
      );
    }
    const { warning } = recordUsage(inputTokens, outputTokens);

    const parsed = parseLLMOutput(finalText);
    console.log("[LLM] Content received:", Object.keys(parsed).join(", "));

    // Inject budget warning if needed
    if (warning && warning.inject) {
      parsed.budgetWarning = formatWarningForPneuma(warning);
    }

    // ---- EVAL LOOP
    // Skip eval for casual-dominant or short responses (no synthesis to verify)
    const _topEvalIntent = Object.entries(intentScores || {}).sort(
      (a, b) => b[1] - a[1],
    )[0];
    const _isCasualDominant =
      _topEvalIntent?.[0] === "casual" && _topEvalIntent?.[1] > 0.7;
    const _hasContent = (parsed.answer || "").length > 80;

    if (_hasContent && !_isCasualDominant) {
      const evalResult = await evalResponse(
        parsed.answer,
        tone,
        intentScores,
        context,
      );
      if (evalResult && evalResult.score < 0.6) {
        console.log(
          `[Eval] Regenerating — score ${evalResult.score}: ${evalResult.issue}`,
        );
        // MISTAKE MEMORY: the judge already wrote down what went wrong. Keep it,
        // so this failure can be shown back before a future response in the same
        // register. Costs no extra model call — it reuses the eval above.
        recordLesson({
          tone,
          topIntent: _topEvalIntent?.[0],
          score: evalResult.score,
          issue: evalResult.issue,
        });
        const feedbackNote = `\n\n[INTERNAL EVAL — do not reference this]: ${evalResult.issue}. Adjust accordingly.`;

        let retryText, retryUsage;
        // Append feedback note to Block 2 only — Block 1 cache stays intact
        const systemWithFeedback = [
          systemBlocks[0],
          { type: "text", text: systemBlocks[1].text + feedbackNote },
        ];
        if (typeof onChunk === "function") {
          // Signal frontend to reset the in-progress message
          onChunk("\x00RESET");
          [retryText, retryUsage] = await streamGeneration(
            toolMessages,
            systemWithFeedback,
            onChunk,
            false,
            requestMeta.abortSignal, // same stop button on retry path
          );
        } else {
          const retryResponse = await anthropic.messages.create({
            model: MODELS.main,
            max_tokens: 4000,
            temperature: 0.98,
            system: systemWithFeedback,
            messages: toolMessages,
            tools: [PNEUMA_FILE_TOOL, WIKIPEDIA_TOOL],
            tool_choice: { type: "auto" },
          });
          retryText =
            retryResponse.content.find((b) => b.type === "text")?.text ?? "";
          retryUsage = retryResponse.usage;
        }

        const retryParsed = parseLLMOutput(retryText);
        if (retryParsed.answer) {
          Object.assign(parsed, retryParsed);
          recordUsage(
            retryUsage?.input_tokens || 0,
            retryUsage?.output_tokens || 0,
          );
          console.log("[Eval] Regenerated response applied");
        }
      }
    }
    // ---- END EVAL LOOP

    // Save interaction to memory (fire and forget)
    if (parsed.answer || parsed.insight) {
      const memoryText = `User: ${message}\nPneuma: ${
        parsed.answer || parsed.insight
      }`;
      saveEmbedding(memoryText, { sessionId: requestMeta.sessionId }).catch((err) =>
        console.error("[Memory] Save failed:", err),
      );

      // ============================================================
      // AUTONOMY — Pneuma's self-directed attention
      // Analyze for open questions, memory choices, error discovery
      // ============================================================
      try {
        const autonomySuggestions = analyzeForAutonomy(
          message,
          parsed.answer || parsed.insight,
          {
            emotionalWeight: intentScores?.emotional || 0,
            intentScores,
          },
        );

        for (const suggestion of autonomySuggestions) {
          if (suggestion.type === "pose_question") {
            poseQuestion(suggestion.content, suggestion.reason);
          } else if (suggestion.type === "choose_memory") {
            chooseToRemember(
              suggestion.content,
              suggestion.reason,
              intentScores?.emotional || 0.5,
            );
          } else if (suggestion.type === "discover_error") {
            discoverError(
              "Response may have missed user's actual intent",
              suggestion.content,
              "User correction detected — recalibrating",
            );
          }
        }
      } catch (err) {
        console.warn("[Autonomy] Analysis failed:", err.message);
      }
    }

    parsed.selectedArchetypes = selectedArchetypes || [];
    return parsed;
  } catch (error) {
    const status = error.status || error.statusCode || "unknown";
    const msg = (error.message || "").toLowerCase();
    // Intentional abort (user disconnected) — not a failure. Bail quietly:
    // no CRITICAL log, no fallback. The client is gone; nobody's waiting.
    if (error.name === "APIUserAbortError" || msg.includes("abort")) {
      console.log("[LLM] Generation aborted (client left) — bailing quietly");
      return null;
    }
    const isBillingError =
      status === 403 ||
      msg.includes("credit") ||
      msg.includes("usage limit") ||
      msg.includes("billing");
    if (isBillingError) {
      const brokeMsg =
        BROKE_MESSAGES[Math.floor(Math.random() * BROKE_MESSAGES.length)];
      console.error(
        "[LLM] Billing/credits exhausted — returning Pneuma message",
      );
      return { answer: brokeMsg };
    }
      // A ReferenceError or TypeError means OUR code is broken — a misspelled
      // name, a missing import, calling something that isn't a function. The API
      // was never reached, so reporting it as an API failure sends you to the
      // wrong place. Name it as a code bug and print the stack.
      if (error instanceof ReferenceError || error instanceof TypeError) {
        console.error(
          `[LLM] CODE BUG - prompt assembly threw before any API call: ${error.message}`,
        );
        // .stack lists the file and line numbers that led here.
        console.error(error.stack);
        console.error(
          "[LLM] This is not an outage. Fix the code - replies are whack until you do."
        );
        return null;
      }
    console.error(
      `[LLM] CRITICAL — API call failed (status: ${status}, model: ${MODELS.main}): ${error.message}`,
    );
    console.error(
      "[LLM] Falling back to personality templates — responses will be generic until fixed",
    );
    return null;
  }
}

// ============================================================
// LLM-POWERED INTENT DETECTION
// Smarter than pattern matching
// ============================================================

/**
 * Uses Claude to classify user intent.
 * Returns scores for each intent category.
 *
 * @param {string} message - User's message
 * @returns {object|null} - Intent scores or null if failed
 */
// ROLE: Classifies user intent by calling Claude as a scorer
// INPUT FROM: detectIntent() in responseEngine.js
// OUTPUT TO: detectIntent() as an intent score object; falls back to pattern matching on failure
// getLLMIntent moved to ./intentClassifier.js on 2026-08-29 (self-contained
// intent scorer). Re-exported here so responseEngine.js's import path is unchanged.
export { getLLMIntent } from "#llm/intentClassifier.js";

// evalResponse moved to ./evalResponse.js on 2026-08-29 (self-contained response
// self-eval). Imported at the top of this file; used inside getLLMContent().

// buildSystemPrompt() moved to ./promptBuilder.js on 2026-08-29 (system-prompt
// assembler). Imported at the top; called inside getLLMContent().

// ============================================================
// USER PROMPT BUILDER
// Includes message + context
// ============================================================

// ROLE: Formats the user message and evolution hints into the user-turn prompt string
// ============================================================
// OUTPUT PARSER
// Extracts structured components from LLM response
// ============================================================

// ROLE: Parses the raw Claude response into a structured content object
// INPUT FROM: getLLMContent() after the API call completes
// OUTPUT TO: getLLMContent() which returns the parsed object to responseEngine.js
// parseLLMOutput + extractSection moved to ./outputParser.js on 2026-08-29
// (pure text parsing). Imported at the top of this file; used inside getLLMContent().

// ============================================================
// UTILITY: Check if LLM is available
// ============================================================

export function isLLMAvailable() {
  return !!process.env.ANTHROPIC_API_KEY;
}
