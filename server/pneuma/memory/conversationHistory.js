// ------------------------------------------------------------
// PNEUMA V2 — CONVERSATION HISTORY
// Persists full conversations for later review
// Now with advanced pattern recognition + memory distillation
// ------------------------------------------------------------

import fs from "fs";
import { HISTORY } from "../../config/models.js";
import {
  loadUserFacts,
  saveUserFacts,
  distillConversation,
} from "./longTermMemory.js";
import { CONVERSATIONS_FILE, ensureDataDirectory } from "../../config/paths.js";

// Ensure data directory exists at module load
ensureDataDirectory();

// Use centralized path config (no more relative path bugs!)
const historyPath = CONVERSATIONS_FILE;

// ============================================================
// DATA STRUCTURE
// ============================================================

const defaultHistory = {
  conversations: [],
  // Each conversation: {
  //   id: string (timestamp-based),
  //   startedAt: ISO string,
  //   endedAt: ISO string,
  //   messageCount: number,
  //   exchanges: [{ user, pneuma, timestamp }],
  //   summary: string (optional, for long convos),
  //   mood: string (overall mood of conversation),
  //   topics: string[] (detected topics),
  //   patterns: {
  //     repeatedPhrases: [{ phrase, count, firstSeen, lastSeen }],
  //     topicCircles: [{ topic, visits: [timestamps], gapBetweenVisits }],
  //     emotionalShifts: [{ from, to, atExchange, trigger }]
  //   }
  // }
};

// ============================================================
// IN-MEMORY STATE — keyed by sessionId
// ============================================================
// Each entry: { conversation: object|null, lastActivityTime: number|null }
// Callers without a sessionId resolve to DEFAULT_SESSION (backward-compat for
// process.on handlers and any module that doesn't yet carry requestMeta).
const sessions = new Map();
const DEFAULT_SESSION = "_default";
const SESSION_TIMEOUT = 30 * 60 * 1000; // 30 minutes of inactivity = new session

function getOrCreateSession(sessionId) {
  const key = sessionId ?? DEFAULT_SESSION;
  if (!sessions.has(key)) {
    sessions.set(key, hydrateFromDisk(key));
  }
  return sessions.get(key);
}

// A sessionId with no in-memory entry isn't necessarily new — it's often a
// real conversation id (the client now sends conversationId as sessionId) that
// this process just hasn't seen yet, e.g. after a restart or a resumed chat.
// Recover its exchanges from disk instead of starting the thread empty.
function hydrateFromDisk(conversationId) {
  if (conversationId === DEFAULT_SESSION) {
    return { conversation: null, lastActivityTime: null };
  }
  const history = loadHistory();
  const match = history.conversations?.find((c) => c.id === conversationId);
  if (!match) {
    return { conversation: null, lastActivityTime: null };
  }
  return {
    conversation: { ...match, endedAt: null },
    lastActivityTime: Date.now(),
  };
}

// ============================================================
// STARTUP: RESTORE RECENT SESSION
// If last conversation was recent, restore it so Pneuma remembers
// ============================================================

function restoreRecentSession() {
  const history = loadHistory();
  if (!history.conversations || history.conversations.length === 0) {
    return false;
  }

  // Get most recent conversation - ALWAYS restore it
  // User must explicitly create new chat to start fresh
  const mostRecent = history.conversations[history.conversations.length - 1];
  if (!mostRecent) {
    return false;
  }

  // Restore into the default session slot (no sessionId available at module load)
  const s = getOrCreateSession(DEFAULT_SESSION);
  s.conversation = { ...mostRecent, endedAt: null };
  s.lastActivityTime = mostRecent.endedAt
    ? new Date(mostRecent.endedAt).getTime()
    : Date.now();
  console.log(
    `[ConversationHistory] Restored session: ${mostRecent.id} (${mostRecent.messageCount} exchanges)`,
  );
  return true;
}

// Try to restore on module load
restoreRecentSession();

// ============================================================
// LOAD / SAVE
// ============================================================

export function loadHistory() {
  try {
    if (fs.existsSync(historyPath)) {
      const raw = fs.readFileSync(historyPath, "utf8");
      return JSON.parse(raw);
    }
  } catch (err) {
    console.warn(
      "[ConversationHistory] Failed to load, using default:",
      err.message,
    );
  }
  return { ...defaultHistory };
}

export function saveHistory(history) {
  try {
    // Data directory is ensured by paths.js on import
    fs.writeFileSync(historyPath, JSON.stringify(history, null, 2), "utf8");
  } catch (err) {
    // Graceful degradation: conversations work but don't persist
    console.warn("[ConversationHistory] Persistence disabled:", err.message);
    console.warn(
      "[ConversationHistory] Conversations will not be saved between sessions.",
    );
  }
}

// ============================================================
// SESSION MANAGEMENT
// ============================================================

function isNewSession(sessionId) {
  const s = getOrCreateSession(sessionId);
  if (!s.lastActivityTime) return true;
  return Date.now() - s.lastActivityTime > SESSION_TIMEOUT;
}

function generateConversationId() {
  return `conv-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function startOrContinueSession(sessionId = null) {
  const s = getOrCreateSession(sessionId);
  if (!s.conversation) {
    // Reuse the client's conversationId as the persisted id so the two never
    // diverge; only auto-generate one for callers that pass no sessionId at all.
    s.conversation = {
      id: sessionId ?? generateConversationId(),
      startedAt: new Date().toISOString(),
      endedAt: null,
      messageCount: 0,
      exchanges: [],
      mood: null,
      topics: [],
    };
    console.log(
      `[ConversationHistory] New session started: ${s.conversation.id}`,
    );
  }
  s.lastActivityTime = Date.now();
  return s.conversation;
}

// ============================================================
// RECORDING EXCHANGES
// ============================================================

// smoke-test.mjs uses "smoke-<ts>", eval/runner.js uses "eval_<id>_<ts>" —
// neither should pollute the real user's conversation history on disk.
function isTestSession(sessionId) {
  return typeof sessionId === "string" && /^(smoke-|eval_)/.test(sessionId);
}

export function recordExchange(
  userMessage,
  pneumaReply,
  metadata = {},
  sessionId = null,
) {
  const s = getOrCreateSession(sessionId);
  startOrContinueSession(sessionId);

  const exchange = {
    user: userMessage,
    pneuma: pneumaReply,
    timestamp: new Date().toISOString(),
    ...metadata, // Can include mood, mode, etc.
  };

  s.conversation.exchanges.push(exchange);
  s.conversation.messageCount++;
  s.lastActivityTime = Date.now();

  // Save after EVERY exchange — don't risk losing conversations
  saveCurrentConversation(sessionId);

  return exchange;
}

// ============================================================
// FINALIZING & SAVING
// ============================================================

// ⚠️ DEAD CODE (flagged in audit 2026-09-11): not called anywhere. It also holds
// the memory-DISTILLATION step (distillConversation → long-term memory), which
// therefore never runs. Decide: wire this in, or delete it. The live save path is
// saveCurrentConversation() below, which now carries the same union-merge guard.
function finalizeConversation(sessionId = null) {
  if (isTestSession(sessionId)) return;
  const s = getOrCreateSession(sessionId);
  if (!s.conversation || s.conversation.exchanges.length === 0) {
    return;
  }

  s.conversation.endedAt = new Date().toISOString();

  // Extract topics from conversation
  s.conversation.topics = extractTopics(s.conversation.exchanges);

  // Determine overall mood
  s.conversation.mood = determineMood(s.conversation.exchanges);

  // Analyze advanced patterns
  s.conversation.patterns = analyzeConversationPatterns(
    s.conversation.exchanges,
  );

  // DISTILLATION: Extract meaning into long-term memory
  // "The river is shaped by stones but doesn't remember each one"
  try {
    const memory = loadUserFacts();
    const updatedMemory = distillConversation(memory, s.conversation);
    saveUserFacts(updatedMemory);
  } catch (err) {
    console.error(
      "[ConversationHistory] Failed to distill to memory:",
      err.message,
    );
  }

  // Save to persistent storage
  const history = loadHistory();

  // Upsert: update existing entry if same ID already saved, otherwise push.
  const existingIdx = history.conversations.findIndex(
    (c) => c.id === s.conversation.id,
  );
  if (existingIdx >= 0) {
    // FAIL-SAFE: a save can only ADD exchanges, never lose them. We union the
    // on-disk exchanges with the in-memory ones (deduped by timestamp+text) so a
    // stale/short in-memory copy can never overwrite a fuller saved conversation.
    // This is what stops a server restart from wiping conversation history.
    const onDisk = history.conversations[existingIdx];
    const seen = new Set();
    const mergedExchanges = [
      ...(onDisk.exchanges || []),
      ...(s.conversation.exchanges || []),
    ]
      .filter((e) => {
        const key = `${e.timestamp || ""}|${(e.user || "").slice(0, 60)}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
    // Keep the EARLIEST start and the LATEST end so the date span stays true.
    const startedAt =
      new Date(onDisk.startedAt || 0) < new Date(s.conversation.startedAt || 0)
        ? onDisk.startedAt
        : s.conversation.startedAt || onDisk.startedAt;
    history.conversations[existingIdx] = {
      ...onDisk,
      ...s.conversation,
      startedAt,
      endedAt: s.conversation.endedAt || onDisk.endedAt,
      exchanges: mergedExchanges,
      messageCount: mergedExchanges.length,
    };
  } else {
    history.conversations.push(s.conversation);
  }

  // Keep last 1000 conversations (prevent unbounded growth)
  if (history.conversations.length > 1000) {
    history.conversations = history.conversations.slice(-1000);
  }

  saveHistory(history);
  console.log(
    `[ConversationHistory] Saved conversation ${s.conversation.id} (${s.conversation.messageCount} exchanges)`,
  );

  s.conversation = null;
}

export function saveCurrentConversation(sessionId = null) {
  if (isTestSession(sessionId)) return;
  const s = getOrCreateSession(sessionId);
  if (!s.conversation || s.conversation.exchanges.length === 0) {
    return;
  }

  // Update endedAt for partial save
  const toSave = {
    ...s.conversation,
    endedAt: new Date().toISOString(),
    topics: extractTopics(s.conversation.exchanges),
    mood: determineMood(s.conversation.exchanges),
    patterns: analyzeConversationPatterns(s.conversation.exchanges),
  };

  const history = loadHistory();

  const existingIndex = history.conversations.findIndex(
    (c) => c.id === toSave.id,
  );
  if (existingIndex >= 0) {
    // FAIL-SAFE union (was a blind overwrite): merge on-disk + in-memory
    // exchanges, deduped by timestamp+text, so a short/stale in-memory copy can
    // never shrink a fuller saved conversation. A save can only ADD, never lose.
    const onDisk = history.conversations[existingIndex];
    const seen = new Set();
    const mergedExchanges = [
      ...(onDisk.exchanges || []),
      ...(toSave.exchanges || []),
    ]
      .filter((e) => {
        const key = `${e.timestamp || ""}|${(e.user || "").slice(0, 60)}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
    const startedAt =
      new Date(onDisk.startedAt || 0) < new Date(toSave.startedAt || 0)
        ? onDisk.startedAt
        : toSave.startedAt || onDisk.startedAt;
    history.conversations[existingIndex] = {
      ...onDisk,
      ...toSave,
      startedAt,
      endedAt: toSave.endedAt || onDisk.endedAt,
      exchanges: mergedExchanges,
      messageCount: mergedExchanges.length,
    };
  } else {
    history.conversations.push(toSave);
  }

  // Keep last 1000 conversations
  if (history.conversations.length > 1000) {
    history.conversations = history.conversations.slice(-1000);
  }

  saveHistory(history);
}

// ============================================================
// TOPIC & MOOD EXTRACTION
// ============================================================

function extractTopics(exchanges) {
  const allTopics = new Set();

  for (const exchange of exchanges) {
    const text = `${exchange.user} ${
      exchange.pneuma || exchange.orpheus || ""
    }`;
    const topics = detectTopicsInText(text);
    topics.forEach((t) => allTopics.add(t));
  }

  return Array.from(allTopics);
}

function determineMood(exchanges) {
  if (exchanges.length === 0) return "neutral";

  const moodSignals = {
    heavy: /\b(sad|hurt|pain|grief|loss|struggle|hard|difficult|crying)\b/i,
    light: /\b(haha|lol|funny|laugh|joy|happy|excited|great)\b/i,
    processing: /\b(thinking|wondering|confused|unsure|maybe|perhaps|idk)\b/i,
    intense: /\b(fuck|shit|damn|angry|pissed|furious|hate)\b/i,
    curious: /\b(how|why|what if|curious|interesting|tell me|explain)\b/i,
  };

  const scores = { heavy: 0, light: 0, processing: 0, intense: 0, curious: 0 };

  for (const exchange of exchanges) {
    const text = exchange.user.toLowerCase();
    for (const [mood, pattern] of Object.entries(moodSignals)) {
      if (pattern.test(text)) {
        scores[mood]++;
      }
    }
  }

  const topMood = Object.entries(scores).reduce((a, b) =>
    a[1] > b[1] ? a : b,
  );
  return topMood[1] > 0 ? topMood[0] : "neutral";
}

// ============================================================
// ADVANCED PATTERN RECOGNITION
// ============================================================

/**
 * Detect emotional register of a single message
 */
function detectEmotionalRegister(text) {
  const registers = {
    vulnerable:
      /\b(scared|afraid|hurt|lonely|lost|broken|crying|help|don'?t know what to do)\b/i,
    angry: /\b(fuck|shit|damn|pissed|angry|furious|hate|sick of|tired of)\b/i,
    joyful:
      /\b(happy|excited|amazing|wonderful|love|great|awesome|fantastic)\b/i,
    analytical:
      /\b(think|analyze|consider|logically|reason|understand|figure out)\b/i,
    playful: /\b(haha|lol|lmao|joke|funny|kidding|😂|🤣)\b/i,
    reflective:
      /\b(wonder|maybe|perhaps|sometimes|feels like|used to|remember when)\b/i,
    defensive:
      /\b(not my fault|you don'?t understand|that'?s not what i|i never said|actually)\b/i,
    seeking: /\b(should i|what do you think|help me|advice|what would you)\b/i,
  };

  for (const [register, pattern] of Object.entries(registers)) {
    if (pattern.test(text)) {
      return register;
    }
  }
  return "neutral";
}

/**
 * Extract significant phrases (3-6 words) from a message
 */
function extractSignificantPhrases(text) {
  const phrases = [];
  const words = text
    .toLowerCase()
    .replace(/[^\w\s]/g, "")
    .split(/\s+/)
    .filter((w) => w.length > 2);

  // Extract 3-5 word sequences
  for (let len = 5; len >= 3; len--) {
    for (let i = 0; i <= words.length - len; i++) {
      const phrase = words.slice(i, i + len).join(" ");
      // Filter out common filler phrases
      if (!isFillerPhrase(phrase)) {
        phrases.push(phrase);
      }
    }
  }

  return phrases;
}

function isFillerPhrase(phrase) {
  const fillers = [
    /^i don'?t know/,
    /^i think that/,
    /^i want to/,
    /^i need to/,
    /^do you think/,
    /^what do you/,
    /^can you tell/,
    /^i was just/,
    /^it'?s just that/,
  ];
  return fillers.some((f) => f.test(phrase));
}

/**
 * Analyze patterns across all exchanges in a conversation
 */
function analyzeConversationPatterns(exchanges) {
  const patterns = {
    repeatedPhrases: [],
    topicCircles: [],
    emotionalShifts: [],
  };

  if (exchanges.length < 2) return patterns;

  // Track phrases across messages
  const phraseOccurrences = new Map();

  // Track topics by exchange index
  const topicByExchange = [];

  // Track emotional registers
  const emotionalRegisters = [];

  exchanges.forEach((exchange, index) => {
    const userText = exchange.user || "";

    // 1. Phrase tracking
    const phrases = extractSignificantPhrases(userText);
    phrases.forEach((phrase) => {
      if (!phraseOccurrences.has(phrase)) {
        phraseOccurrences.set(phrase, {
          phrase,
          count: 0,
          firstSeen: index,
          lastSeen: index,
          timestamps: [],
        });
      }
      const entry = phraseOccurrences.get(phrase);
      entry.count++;
      entry.lastSeen = index;
      entry.timestamps.push(exchange.timestamp);
    });

    // 2. Topic tracking per exchange
    const exchangeTopics = detectTopicsInText(userText);
    topicByExchange.push({
      index,
      topics: exchangeTopics,
      timestamp: exchange.timestamp,
    });

    // 3. Emotional register tracking
    const register = detectEmotionalRegister(userText);
    emotionalRegisters.push({ index, register, timestamp: exchange.timestamp });
  });

  // Process repeated phrases (appeared 2+ times)
  phraseOccurrences.forEach((data) => {
    if (data.count >= 2) {
      patterns.repeatedPhrases.push({
        phrase: data.phrase,
        count: data.count,
        firstSeen: data.firstSeen,
        lastSeen: data.lastSeen,
      });
    }
  });

  // Sort by count descending
  patterns.repeatedPhrases.sort((a, b) => b.count - a.count);
  // Keep top 10
  patterns.repeatedPhrases = patterns.repeatedPhrases.slice(0, 10);

  // Process topic circles (topics that appear, disappear, then reappear)
  const topicVisits = new Map();
  topicByExchange.forEach(({ index, topics, timestamp }) => {
    topics.forEach((topic) => {
      if (!topicVisits.has(topic)) {
        topicVisits.set(topic, []);
      }
      topicVisits.get(topic).push({ index, timestamp });
    });
  });

  topicVisits.forEach((visits, topic) => {
    if (visits.length >= 2) {
      // Check for gaps (circling back)
      for (let i = 1; i < visits.length; i++) {
        const gap = visits[i].index - visits[i - 1].index;
        if (gap >= 3) {
          // At least 3 exchanges between mentions = circling back
          patterns.topicCircles.push({
            topic,
            visits: visits.map((v) => v.timestamp),
            gapBetweenVisits: gap,
            circledBackAt: visits[i].index,
          });
          break; // Only record first circle per topic
        }
      }
    }
  });

  // Process emotional shifts
  for (let i = 1; i < emotionalRegisters.length; i++) {
    const prev = emotionalRegisters[i - 1];
    const curr = emotionalRegisters[i];

    if (
      prev.register !== curr.register &&
      prev.register !== "neutral" &&
      curr.register !== "neutral"
    ) {
      // Significant shift detected
      patterns.emotionalShifts.push({
        from: prev.register,
        to: curr.register,
        atExchange: curr.index,
        trigger: exchanges[curr.index]?.user?.slice(0, 100) || "", // First 100 chars as context
      });
    }
  }

  return patterns;
}

/**
 * Detect topics in a single text (used per-exchange)
 */
function detectTopicsInText(text) {
  const topicPatterns = {
    philosophy:
      /\b(meaning|purpose|existence|consciousness|reality|truth|wisdom|philosophy)\b/i,
    emotions:
      /\b(feel|feeling|sad|happy|anxious|scared|angry|love|hate|lonely)\b/i,
    relationships:
      /\b(relationship|friend|family|partner|mother|father|brother|sister)\b/i,
    work: /\b(work|job|career|project|boss|coworker|deadline)\b/i,
    creativity: /\b(create|art|music|write|design|build|make)\b/i,
    identity: /\b(who am i|identity|self|myself|person|becoming)\b/i,
    pneuma: /\b(pneuma|you|your|yourself|are you)\b/i,
    meta: /\b(how do you|what are you|explain yourself|your code|your memory)\b/i,
    past: /\b(used to|remember|when i was|back then|years ago|childhood)\b/i,
    future: /\b(will i|going to|someday|eventually|planning|hoping to)\b/i,
    death: /\b(death|dying|die|mortality|end|afterlife|gone)\b/i,
    meaning:
      /\b(point|worth|matter|meaningless|why bother|what'?s the point)\b/i,
  };

  const detected = [];
  for (const [topic, pattern] of Object.entries(topicPatterns)) {
    if (pattern.test(text)) {
      detected.push(topic);
    }
  }
  return detected;
}

// ============================================================
// GET CURRENT CONVERSATION EXCHANGES
// For populating thread memory after server restart
// ============================================================

/**
 * Get recent exchanges from current conversation for LLM context
 * @param {number} count - Number of exchanges to return
 * @returns {Array<{user: string, pneuma: string, timestamp: number}>}
 */
// maxLen caps each turn's characters. Default 200 keeps the lightweight
// dedup/summary callers cheap; the prompt's actual conversation turns pass a
// large value so history isn't gutted mid-sentence (which read as "truncated").
export function getCurrentExchanges(count = 5, sessionId = null, maxLen = 200) {
  const s = getOrCreateSession(sessionId);
  if (!s.conversation || !s.conversation.exchanges) {
    return [];
  }

  return s.conversation.exchanges.slice(-count).map((ex) => ({
    user: (ex.user || "").slice(0, maxLen),
    // orpheus = legacy field name for pneuma's reply (pre-rename). Kept as a
    // fallback so conversations saved under the old schema still read correctly.
    // (Same legacy fallback also appears in extractTopics + searchConversations.)
    pneuma: (ex.pneuma || ex.orpheus || "").slice(0, maxLen),
    timestamp: new Date(ex.timestamp).getTime(),
  }));
}

// getExchangesWithinBudget — the verbatim conversation turns that ride in the
// prompt, chosen by TOKEN BUDGET instead of a hardcoded count.
//
// WHY THIS REPLACED `getCurrentExchanges(6, ...)`: six was a guess that behaved
// badly at both ends. Six long exchanges could blow past 10k tokens; six one-word
// exchanges wasted a window that could have held twenty. A budget adapts to what
// the turns actually weigh.
//
// Walks newest-first and takes exchanges until the budget is spent, then returns
// them in chronological order. Storage is untouched — every exchange is still
// saved forever; this only decides what gets RESENT each message.
//
// INPUT:  sessionId; optional overrides for budget/caps
// OUTPUT: { exchanges: [{user, pneuma, timestamp}], usedTokens, count }
export function getExchangesWithinBudget(sessionId = null, opts = {}) {
  const budget = opts.tokenBudget ?? HISTORY.tokenBudget;
  const maxEx = opts.maxExchanges ?? HISTORY.maxExchanges;
  const minEx = opts.minExchanges ?? HISTORY.minExchanges;
  const maxChars = opts.maxCharsPerTurn ?? HISTORY.maxCharsPerTurn;

  const s = getOrCreateSession(sessionId);
  if (!s.conversation || !s.conversation.exchanges) {
    return { exchanges: [], usedTokens: 0, count: 0 };
  }

  const all = s.conversation.exchanges;
  const picked = [];
  let usedTokens = 0;

  // Newest first — recency is what the live thread needs.
  for (let i = all.length - 1; i >= 0 && picked.length < maxEx; i--) {
    const ex = all[i];
    const user = (ex.user || "").slice(0, maxChars);
    const pneuma = (ex.pneuma || ex.orpheus || "").slice(0, maxChars);
    if (!user || !pneuma) continue;

    // ~4 chars per token. An estimate, deliberately: an exact count would mean an
    // API call per message to save tokens, which defeats the purpose.
    const cost = Math.ceil((user.length + pneuma.length) / 4);

    // The floor wins over the budget. Better to overspend slightly than to hand
    // the model a conversation with no thread in it.
    if (usedTokens + cost > budget && picked.length >= minEx) break;

    picked.push({ user, pneuma, timestamp: new Date(ex.timestamp).getTime() });
    usedTokens += cost;
  }

  picked.reverse(); // back to chronological order for the API messages array
  return { exchanges: picked, usedTokens, count: picked.length };
}

/**
 * Check if we have a restored session with history
 * @returns {boolean}
 */
export function hasRestoredHistory(sessionId = null) {
  const s = getOrCreateSession(sessionId);
  return (
    s.conversation !== null &&
    s.conversation.exchanges !== undefined &&
    s.conversation.exchanges.length > 0
  );
}

// Drops a session's live in-memory copy so a deleted conversation can't get
// autosaved back into conversations.json by a later exchange in that session.
export function evictSession(sessionId) {
  sessions.delete(sessionId);
}

// ============================================================
// PATTERN-AWARE INSIGHTS (exportable for other modules)
// ============================================================

/**
 * Get pattern insights for the current conversation
 */
export function getCurrentPatterns(sessionId = null) {
  const s = getOrCreateSession(sessionId);
  if (!s.conversation || s.conversation.exchanges.length < 2) {
    return null;
  }
  return analyzeConversationPatterns(s.conversation.exchanges);
}

/**
 * Check if user is repeating a specific concern
 */
export function isRepeatingConcern(threshold = 2, sessionId = null) {
  const patterns = getCurrentPatterns(sessionId);
  if (!patterns) return { repeating: false };

  const repeated = patterns.repeatedPhrases.filter((p) => p.count >= threshold);
  if (repeated.length > 0) {
    return {
      repeating: true,
      phrases: repeated.map((p) => p.phrase),
      mostRepeated: repeated[0].phrase,
      count: repeated[0].count,
    };
  }
  return { repeating: false };
}

/**
 * Check if user is circling back to a topic
 */
export function isCirclingBack(sessionId = null) {
  const patterns = getCurrentPatterns(sessionId);
  if (!patterns) return { circling: false };

  if (patterns.topicCircles.length > 0) {
    return {
      circling: true,
      topics: patterns.topicCircles.map((c) => c.topic),
      details: patterns.topicCircles,
    };
  }
  return { circling: false };
}

/**
 * Check for recent emotional shifts
 */
export function getEmotionalShifts(sessionId = null) {
  const patterns = getCurrentPatterns(sessionId);
  if (!patterns) return { shifted: false };

  if (patterns.emotionalShifts.length > 0) {
    const latest =
      patterns.emotionalShifts[patterns.emotionalShifts.length - 1];
    return {
      shifted: true,
      latestShift: latest,
      allShifts: patterns.emotionalShifts,
    };
  }
  return { shifted: false };
}

// ============================================================
// RETRIEVAL
// ============================================================

export function getRecentConversations(count = 10) {
  const history = loadHistory();
  return history.conversations.slice(-count).reverse();
}

export function getConversationById(id) {
  const history = loadHistory();
  return history.conversations.find((c) => c.id === id);
}

export function searchConversations(query) {
  const history = loadHistory();
  const lower = query.toLowerCase();

  return history.conversations.filter((conv) => {
    return conv.exchanges.some(
      (ex) =>
        ex.user.toLowerCase().includes(lower) ||
        (ex.pneuma || ex.orpheus || "").toLowerCase().includes(lower),
    );
  });
}

export function getConversationsByTopic(topic) {
  const history = loadHistory();
  return history.conversations.filter(
    (conv) => conv.topics && conv.topics.includes(topic),
  );
}

// ============================================================
// STATS
// ============================================================

export function getHistoryStats() {
  const history = loadHistory();
  const convos = history.conversations;

  if (convos.length === 0) {
    return { totalConversations: 0, totalExchanges: 0, topics: [], moods: {} };
  }

  const totalExchanges = convos.reduce(
    (sum, c) => sum + (c.messageCount || 0),
    0,
  );
  const allTopics = convos.flatMap((c) => c.topics || []);
  const topicCounts = {};
  allTopics.forEach((t) => {
    topicCounts[t] = (topicCounts[t] || 0) + 1;
  });

  const moodCounts = {};
  convos.forEach((c) => {
    if (c.mood) moodCounts[c.mood] = (moodCounts[c.mood] || 0) + 1;
  });

  return {
    totalConversations: convos.length,
    totalExchanges,
    topics: Object.entries(topicCounts).sort((a, b) => b[1] - a[1]),
    moods: moodCounts,
    firstConversation: convos[0]?.startedAt,
    lastConversation: convos[convos.length - 1]?.startedAt,
  };
}

// ============================================================
// CLEANUP ON PROCESS EXIT
// ============================================================

process.on("beforeExit", () => {
  for (const sessionId of sessions.keys()) {
    saveCurrentConversation(sessionId);
  }
});

process.on("SIGINT", () => {
  for (const sessionId of sessions.keys()) {
    saveCurrentConversation(sessionId);
  }
  process.exit(0);
});

process.on("SIGTERM", () => {
  for (const sessionId of sessions.keys()) {
    saveCurrentConversation(sessionId);
  }
  process.exit(0);
});
