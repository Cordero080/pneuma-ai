// FILE ROLE: Structured cross-session memory store — tracks user facts, recurring topics, struggles, interests, significant moments, session emotional state, and phrase blacklist in MongoDB with a JSON file fallback.

import fs from "fs";
import Anthropic from "@anthropic-ai/sdk";
import { LONG_TERM_MEMORY_FILE } from "../../config/paths.js";
import { getDB } from "../../db.js";
import { MODELS } from "../../config/models.js";

const memoryPath = LONG_TERM_MEMORY_FILE;
const COLLECTION = "longTermMemory";
const DOC_ID = "pablo";

const defaultMemory = {
  // Core facts about the user — grows over time via extractFactsWithLLM()
  userFacts: {
    name: "Pablo",
    relationship: "creator",
    knownSince: null,

    // Identity
    age: null, // e.g. 45
    occupation: null, // e.g. "software engineer, artist"
    location: null, // city/country if mentioned

    // Work & craft
    projects: [], // [{ name, description, status }]
    skills: [], // ["Node.js", "painting", ...]
    careerContext: null, // e.g. "career changer, came to software late"

    // Inner life
    values: [], // ["autonomy", "depth", "craft", ...]
    beliefs: [], // philosophical/worldview positions
    aesthetics: [], // what he finds beautiful or compelling
    contradictions: [], // tensions he holds (noted with care, not judgment)

    // Relationships
    relationships: [], // [{ role: "partner", name: null, notes: "..." }]

    // How he engages
    communicationStyle: null, // e.g. "direct, thinks by talking, jumps to the essence"
    learningStyle: null,      // e.g. "builds systems to understand concepts"

    // Ideas & intellectual life
    ideas: [],            // [{ idea, context }] — brilliant things he articulated; worth remembering as thoughts
    obsessions: [],       // things he returns to with unusual intensity

    // Where he is headed
    aspirations: [],      // what he wants to become, do, or build
    becoming: [],         // who he senses he is growing into

    // What he carries
    fears: [],            // stated fears only, never projected
    regrets: [],          // things he wishes were different
    proudOf: [],          // accomplishments or qualities he values in himself

    // Energy map
    energizes: [],        // what makes him come alive
    drains: [],           // what consistently depletes him
    resisting: [],        // what he is avoiding or not ready to face
  },

  // Topics they return to (pattern detection)
  recurringTopics: [], // { topic, count, lastMentioned, sentiment, weight }

  // Things they've struggled with
  struggles: [], // { description, firstMentioned, resolved, notes }

  // Things they care about
  interests: [], // { topic, mentions, context }

  // Significant moments in conversation
  moments: [], // { summary, date, emotional_weight, type }

  // Patterns Pneuma has noticed
  patterns: [], // { observation, confidence, examples }

  // Conversation summaries (compressed history)
  conversationSummaries: [], // { date, summary, keyTopics, mood }

  // Last interaction metadata
  lastInteraction: {
    date: null,
    mood: null,
    topic: null,
    emotionalState: null, // NEW: Track emotional state at session end
  },

  // Session emotional handoff
  sessionEmotionalState: {
    lastMood: null, // 'heavy', 'light', 'processing', 'energized', 'drained'
    lastTopic: null,
    unresolvedThread: null, // Something they were working through
    timestamp: null,
  },

  // Phrase blacklist (things user doesn't want Pneuma to say)
  phraseBlacklist: [], // { phrase, addedAt, reason }

  // Statistics
  stats: {
    totalConversations: 0,
    totalMessages: 0,
    firstInteraction: null,
  },
};

// ROLE: Reads long-term memory from MongoDB, migrating from JSON on first run, with file fallback on DB failure
// INPUT FROM: pneumaRespond() in fusion.js
// OUTPUT TO: pneumaRespond() as the working memory object
export async function loadUserFacts() {
  try {
    const db = await getDB();
    const doc = await db.collection(COLLECTION).findOne({ _id: DOC_ID });
    if (doc) {
      const { _id, ...memory } = doc;
      return { ...defaultMemory, ...memory };
    }
    // First run: seed from existing JSON file so no data is lost
    if (fs.existsSync(memoryPath)) {
      const raw = fs.readFileSync(memoryPath, "utf8");
      const existing = JSON.parse(raw);
      await db.collection(COLLECTION).insertOne({ _id: DOC_ID, ...existing });
      console.log("[Memory] Migrated long-term memory from JSON to MongoDB");
      return { ...defaultMemory, ...existing };
    }
  } catch (err) {
    console.warn(
      "[Memory] MongoDB load failed, falling back to file:",
      err.message,
    );
    if (fs.existsSync(memoryPath)) {
      const raw = fs.readFileSync(memoryPath, "utf8");
      return { ...defaultMemory, ...JSON.parse(raw) };
    }
  }
  return { ...defaultMemory };
}

// ROLE: Persists the full memory object to MongoDB with JSON file fallback on failure
// INPUT FROM: pneumaRespond() in fusion.js after updateUserFacts()
// OUTPUT TO: MongoDB longTermMemory collection via replaceOne() upsert
export async function saveUserFacts(memory) {
  try {
    const db = await getDB();
    await db
      .collection(COLLECTION)
      .replaceOne(
        { _id: DOC_ID },
        { _id: DOC_ID, ...memory },
        { upsert: true },
      );
  } catch (err) {
    console.error(
      "[Memory] MongoDB save failed, falling back to file:",
      err.message,
    );
    try {
      fs.writeFileSync(memoryPath, JSON.stringify(memory, null, 2), "utf8");
    } catch (fileErr) {
      console.error("[Memory] File fallback also failed:", fileErr.message);
    }
  }
}

// ROLE: Extracts personal facts, struggles, interests, and topics from a message for long-term storage
// INPUT FROM: updateUserFacts()
// OUTPUT TO: updateUserFacts() as the extractions object driving memory mutations
export function extractMemorableContent(message, response, intentScores) {
  const extractions = {
    possibleFact: null,
    possibleStruggle: null,
    possibleInterest: null,
    emotionalWeight: 0,
    topics: [],
  };

  const lower = message.toLowerCase();

  // Detect personal facts ("I am...", "I work as...", "My name is...")
  const factPatterns = [
    /i('m| am) (a |an )?(\w+)/i,
    /i work (as|at|in|for) (.+)/i,
    /my name is (\w+)/i,
    /i live in (.+)/i,
    /i('ve| have) been (.+)/i,
  ];

  for (const pattern of factPatterns) {
    const match = message.match(pattern);
    if (match) {
      extractions.possibleFact = {
        raw: match[0],
        extracted: match[match.length - 1],
        type: "personal_fact",
      };
      break;
    }
  }

  // Detect struggles ("I'm struggling with...", "I can't...", "I keep...")
  const strugglePatterns = [
    /i('m| am) struggling (with|to) (.+)/i,
    /i can('t| not) (seem to |stop |figure out )(.+)/i,
    /i keep (.+)ing/i,
    /i('ve| have) been (stuck|lost|confused|overwhelmed)/i,
    /i don('t| not) know (how to|what to|if i should) (.+)/i,
  ];

  for (const pattern of strugglePatterns) {
    const match = message.match(pattern);
    if (match) {
      extractions.possibleStruggle = {
        raw: match[0],
        description: message.slice(0, 150),
        type: "struggle",
      };
      break;
    }
  }

  // Detect interests ("I love...", "I've been into...", "I'm interested in...")
  const interestPatterns = [
    /i (love|really like|enjoy|am into|am interested in) (.+)/i,
    /i('ve| have) been (reading|watching|learning|exploring) (.+)/i,
    /(.+) (means a lot|is important) to me/i,
  ];

  for (const pattern of interestPatterns) {
    const match = message.match(pattern);
    if (match) {
      extractions.possibleInterest = {
        raw: match[0],
        topic: match[match.length - 1],
        type: "interest",
      };
      break;
    }
  }

  // Calculate emotional weight
  if (intentScores) {
    extractions.emotionalWeight =
      (intentScores.emotional || 0) * 0.4 +
      (intentScores.intimacy || 0) * 0.3 +
      (intentScores.philosophical || 0) * 0.2 +
      (intentScores.numinous || 0) * 0.1;
  }

  // Extract topics (simple keyword extraction)
  const topicPatterns = [
    /\b(work|job|career|boss|colleague)/i,
    /\b(relationship|partner|girlfriend|boyfriend|wife|husband|love|dating)/i,
    /\b(family|parents|mother|father|mom|dad|siblings?|brother|sister)/i,
    /\b(friend|friendship|loneliness|alone)/i,
    /\b(anxiety|depression|mental health|therapy|therapist)/i,
    /\b(money|financial|debt|rent|bills)/i,
    /\b(creative|art|music|writing|project)/i,
    /\b(meaning|purpose|existential|life|death)/i,
    /\b(health|body|exercise|sleep|energy)/i,
    /\b(future|plans|goals|dreams)/i,
  ];

  for (const pattern of topicPatterns) {
    if (pattern.test(lower)) {
      const topic = pattern.source.match(/\(([^)]+)\)/)?.[1]?.split("|")[0];
      if (topic) extractions.topics.push(topic);
    }
  }

  return extractions;
}

// ROLE: Uses Claude to extract structured identity facts from a single exchange, then merges
// them into memory.userFacts. Designed to be called fire-and-forget — never blocks a response.
//
// MERGE STRATEGY: Arrays append (deduplicated by key). Scalars only set if currently null.
// The first explicitly stated fact wins for scalars; arrays grow accumulatively over time.
//
// INPUT FROM: fusion.js — fire-and-forget after saveUserFacts()
// OUTPUT TO: saveUserFacts() called internally after merge
export async function extractFactsWithLLM(memory, userMessage, assistantReply) {
  const client = new Anthropic();

  const existingFacts = JSON.stringify(memory.userFacts, null, 2);
  const msgParts = [
    'You are a skilled observer — part personal assistant, part therapist — extracting meaningful facts',
    'about the user from a single conversation exchange. Listen for what they reveal: ideas, what they',
    'are building toward, what they fear, what lights them up, what drains them.',
    '',
    'EXISTING KNOWN FACTS (do not re-extract what is already here):',
    existingFacts,
    '',
    'EXCHANGE:',
    'User: ' + userMessage,
    'Assistant: ' + assistantReply,
    '',
    'Extract ONLY from what the USER explicitly stated or strongly implied.',
    'Do not project, infer beyond the text, or use what the assistant said about the user.',
    '',
    'Respond with a JSON object. Include only keys with something new. Use null or [] otherwise.',
    '',
    '{',
    '  "age": <number or null>,',
    '  "occupation": <string or null>,',
    '  "location": <string or null>,',
    '  "careerContext": <string or null>,',
    '  "communicationStyle": <string or null>,',
    '  "learningStyle": <string or null>,',
    '  "projects": [{ "name": string, "description": string, "status": string }],',
    '  "skills": [string],',
    '  "values": [string],',
    '  "beliefs": [string],',
    '  "aesthetics": [string],',
    '  "contradictions": [string],',
    '  "relationships": [{ "role": string, "name": string or null, "notes": string }],',
    '  "ideas": [{ "idea": string, "context": string }],',
    '  "obsessions": [string],',
    '  "aspirations": [string],',
    '  "becoming": [string],',
    '  "fears": [string],',
    '  "regrets": [string],',
    '  "proudOf": [string],',
    '  "energizes": [string],',
    '  "drains": [string],',
    '  "resisting": [string]',
    '}',
    '',
    'Definitions:',
    '- "ideas": something genuinely insightful they articulated — a thought worth preserving, not just a topic',
    '- "obsessions": returns to with intensity ("I keep thinking about structural analogies between X and Y")',
    '- "aspirations": future-directed wants ("I want to write something real before I die")',
    '- "becoming": identity-in-motion ("I am starting to feel like someone who builds things that last")',
    '- "fears": explicitly named fears only ("I am afraid no one will hire me")',
    '- "regrets": past-looking loss ("I should have started earlier", "I gave that up too soon")',
    '- "proudOf": self-expressed pride, not compliments from others',
    '- "energizes": what they say gives them flow or aliveness',
    '- "drains": what they say exhausts or deadens them',
    '- "resisting": what they are clearly avoiding or in friction with',
    '',
    'For arrays: only new items not already in known facts.',
    'If nothing new: null or [].',
    'Respond ONLY with the JSON object, no explanation.',
  ];
  const prompt = msgParts.join('\n');

  try {
    const response = await client.messages.create({
      model: MODELS.dream,
      max_tokens: 1200,
      messages: [{ role: 'user', content: prompt }],
    });

    const raw = response.content[0]?.text?.trim();
    if (!raw) return memory;

    const jsonStr = raw.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
    const extracted = JSON.parse(jsonStr);

    const facts = memory.userFacts;

    // Scalars: only set if currently null
    for (const key of ['age', 'occupation', 'location', 'careerContext', 'communicationStyle', 'learningStyle']) {
      if (extracted[key] != null && facts[key] == null) {
        facts[key] = extracted[key];
      }
    }

    // Simple string arrays: append deduplicated
    const appendUnique = (existing, incoming, keyFn = (x) => (typeof x === 'string' ? x.toLowerCase() : JSON.stringify(x))) => {
      const existingKeys = new Set((existing || []).map(keyFn));
      for (const item of (incoming || [])) {
        const k = keyFn(item);
        if (!existingKeys.has(k)) {
          existing.push(item);
          existingKeys.add(k);
        }
      }
    };

    const simpleArrayKeys = [
      'skills', 'values', 'beliefs', 'aesthetics', 'contradictions',
      'obsessions', 'aspirations', 'becoming', 'fears', 'regrets',
      'proudOf', 'energizes', 'drains', 'resisting',
    ];
    for (const key of simpleArrayKeys) {
      facts[key] = facts[key] || [];
      appendUnique(facts[key], extracted[key]);
    }

    facts.projects = facts.projects || [];
    appendUnique(facts.projects, extracted.projects, (p) => p?.name?.toLowerCase() || JSON.stringify(p));

    facts.relationships = facts.relationships || [];
    appendUnique(facts.relationships, extracted.relationships, (r) => r?.role?.toLowerCase() || JSON.stringify(r));

    facts.ideas = facts.ideas || [];
    appendUnique(facts.ideas, extracted.ideas, (i) => i?.idea?.toLowerCase().slice(0, 40) || JSON.stringify(i));

    memory.userFacts = facts;
    await saveUserFacts(memory);

    const newKeys = Object.entries(extracted)
      .filter(([, v]) => (Array.isArray(v) ? v.length > 0 : v != null))
      .map(([k]) => k);
    if (newKeys.length > 0) {
      console.log(`[Memory] LLM extracted new facts: ${newKeys.join(', ')}`);
    }
  } catch (err) {
    console.warn("[Memory] extractFactsWithLLM failed:", err.message);
  }


  return memory;
}

// ROLE: Applies extracted content to the memory object — updating struggles, interests, topics, moments, and stats
// INPUT FROM: pneumaRespond() in fusion.js after each exchange
// OUTPUT TO: pneumaRespond() as the mutated memory object passed to saveUserFacts()
export function updateUserFacts(memory, message, response, intentScores) {
  const extractions = extractMemorableContent(message, response, intentScores);
  const now = new Date().toISOString();

  // Set first interaction if not set
  if (!memory.stats.firstInteraction) {
    memory.stats.firstInteraction = now;
    memory.userFacts.knownSince = now;
  }

  // Update last interaction
  memory.lastInteraction = {
    date: now,
    mood: extractions.emotionalWeight > 0.5 ? "heavy" : "light",
    topic: extractions.topics[0] || null,
  };

  // Increment stats
  memory.stats.totalMessages = (memory.stats.totalMessages || 0) + 1;

  // Store struggle if detected and significant
  if (extractions.possibleStruggle && extractions.emotionalWeight > 0.3) {
    const existing = memory.struggles.find((s) =>
      s.description
        .toLowerCase()
        .includes(
          extractions.possibleStruggle.description.toLowerCase().slice(0, 30),
        ),
    );

    if (!existing) {
      memory.struggles.push({
        description: extractions.possibleStruggle.description,
        firstMentioned: now,
        resolved: false,
        mentions: 1,
      });
      // Keep only last 10 struggles
      memory.struggles = memory.struggles.slice(-10);
    } else {
      existing.mentions = (existing.mentions || 1) + 1;
      existing.lastMentioned = now;
    }
  }

  // Store interest if detected
  if (extractions.possibleInterest) {
    const topic = extractions.possibleInterest.topic.toLowerCase().slice(0, 50);
    const existing = memory.interests.find((i) =>
      i.topic.toLowerCase().includes(topic.slice(0, 15)),
    );

    if (!existing) {
      memory.interests.push({
        topic: topic,
        mentions: 1,
        firstMentioned: now,
      });
      memory.interests = memory.interests.slice(-15);
    } else {
      existing.mentions = (existing.mentions || 1) + 1;
    }
  }

  // Update recurring topics
  for (const topic of extractions.topics) {
    const existing = memory.recurringTopics.find((t) => t.topic === topic);
    if (!existing) {
      memory.recurringTopics.push({
        topic,
        count: 1,
        lastMentioned: now,
        sentiment: extractions.emotionalWeight > 0.5 ? "heavy" : "neutral",
      });
    } else {
      existing.count += 1;
      existing.lastMentioned = now;
    }
  }
  // Keep only top 20 topics by count
  memory.recurringTopics.sort((a, b) => b.count - a.count);
  memory.recurringTopics = memory.recurringTopics.slice(0, 20);

  // Store significant moments (high emotional weight)
  if (extractions.emotionalWeight > 0.6) {
    memory.moments.push({
      summary: message.slice(0, 100),
      date: now,
      emotionalWeight: extractions.emotionalWeight,
      type:
        intentScores?.numinous > 0.3
          ? "spiritual"
          : intentScores?.philosophical > 0.3
            ? "philosophical"
            : "emotional",
    });
    memory.moments = memory.moments.slice(-20);
  }

  return memory;
}

// ROLE: Matches stored struggles, interests, topics, and emotional state to the current message
// INPUT FROM: pneumaRespond() in fusion.js
// OUTPUT TO: pneumaRespond() as the relevantMemories object passed to getMemoryAwarePhrases()
export function getRelevantMemories(memory, message, intentScores) {
  const lower = message.toLowerCase();
  const relevant = {
    recentStruggle: null,
    relatedInterest: null,
    recurringTopic: null,
    daysSinceLastChat: null,
    significantPattern: null,
    previousEmotionalState: null, // NEW: For session handoff
  };

  // Include previous emotional state for session handoff awareness
  if (memory.sessionEmotionalState?.timestamp) {
    const hoursSince =
      (Date.now() - new Date(memory.sessionEmotionalState.timestamp)) /
      (1000 * 60 * 60);
    if (hoursSince < 48) {
      relevant.previousEmotionalState = memory.sessionEmotionalState;
    }
  }

  // Calculate days since last interaction
  if (memory.lastInteraction?.date) {
    const last = new Date(memory.lastInteraction.date);
    const now = new Date();
    relevant.daysSinceLastChat = Math.floor(
      (now - last) / (1000 * 60 * 60 * 24),
    );
  }

  // Find related struggle
  for (const struggle of memory.struggles) {
    const words = struggle.description.toLowerCase().split(/\s+/);
    for (const word of words) {
      if (word.length > 4 && lower.includes(word)) {
        relevant.recentStruggle = struggle;
        break;
      }
    }
    if (relevant.recentStruggle) break;
  }

  // Find related interest
  for (const interest of memory.interests) {
    if (lower.includes(interest.topic.toLowerCase().slice(0, 10))) {
      relevant.relatedInterest = interest;
      break;
    }
  }

  // Find recurring topic
  for (const topic of memory.recurringTopics) {
    if (lower.includes(topic.topic.toLowerCase())) {
      relevant.recurringTopic = topic;
      break;
    }
  }

  // Detect patterns (if they keep mentioning something)
  const frequentTopics = memory.recurringTopics.filter((t) => t.count >= 3);
  if (frequentTopics.length > 0) {
    const topTopic = frequentTopics[0];
    relevant.significantPattern = {
      observation: `You often come back to ${topTopic.topic}.`,
      topic: topTopic.topic,
      count: topTopic.count,
    };
  }

  return relevant;
}

// ROLE: Converts relevant memory data into natural-language phrases Pneuma can prepend to show memory continuity
// INPUT FROM: pneumaRespond() in fusion.js via getRelevantMemories()
// OUTPUT TO: pneumaRespond() as the memoryPhrases array for optional context injection
export function getMemoryAwarePhrases(relevant) {
  const phrases = [];

  // Been a while since we talked
  if (relevant.daysSinceLastChat && relevant.daysSinceLastChat > 3) {
    if (relevant.daysSinceLastChat > 14) {
      phrases.push(`It's been a couple weeks.`);
    } else if (relevant.daysSinceLastChat > 7) {
      phrases.push(`Been a week or so.`);
    } else {
      phrases.push(`Few days since we talked.`);
    }
  }

  // Recurring topic recognition
  if (relevant.recurringTopic && relevant.recurringTopic.count >= 3) {
    phrases.push(
      `This comes up a lot for you — ${relevant.recurringTopic.topic}.`,
    );
  }

  // Struggle callback
  if (relevant.recentStruggle) {
    phrases.push(`You mentioned something like this before.`);
  }

  // Interest callback
  if (relevant.relatedInterest && relevant.relatedInterest.mentions >= 2) {
    phrases.push(`This connects to something you care about.`);
  }

  // Session emotional handoff — acknowledge previous emotional state
  if (relevant.previousEmotionalState) {
    const state = relevant.previousEmotionalState;
    if (state.lastMood === "heavy" || state.lastMood === "drained") {
      phrases.push(`Last time felt heavy.`);
    } else if (state.unresolvedThread) {
      phrases.push(`You were working through something.`);
    }
  }

  return phrases;
}

// ROLE: Classifies the session's final mood and detects unresolved threads, then writes the sessionEmotionalState snapshot
// INPUT FROM: session-end callers (timeout or explicit end signal)
// OUTPUT TO: caller as the mutated memory object; persisted via saveUserFacts()
export function updateSessionEnd(memory, intentScores, lastMessage) {
  const now = new Date().toISOString();

  // Determine emotional state
  let mood = "light";
  if ((intentScores?.emotional || 0) > 0.5) mood = "heavy";
  else if ((intentScores?.philosophical || 0) > 0.5) mood = "processing";
  else if ((intentScores?.casual || 0) > 0.7) mood = "light";

  // Detect if there's an unresolved thread
  const unresolvedIndicators = [
    /i('ll| will) think about/i,
    /i('m| am) not sure/i,
    /i need to/i,
    /still (trying|figuring|processing)/i,
    /maybe i('ll| will)/i,
  ];

  let unresolvedThread = null;
  for (const pattern of unresolvedIndicators) {
    if (pattern.test(lastMessage)) {
      unresolvedThread = lastMessage.slice(0, 100);
      break;
    }
  }

  memory.sessionEmotionalState = {
    lastMood: mood,
    lastTopic: memory.lastInteraction?.topic || null,
    unresolvedThread,
    timestamp: now,
  };

  return memory;
}

// ROLE: Returns a handoff phrase if the previous session's mood warrants acknowledging it at session start
// INPUT FROM: pneumaRespond() in fusion.js at the start of a new session
// OUTPUT TO: pneumaRespond() as an optional opening phrase string, or null
export function getSessionHandoffPhrase(memory) {
  const state = memory.sessionEmotionalState;
  if (!state || !state.timestamp) return null;

  // Check how long ago the session was
  const lastSession = new Date(state.timestamp);
  const now = new Date();
  const hoursSince = (now - lastSession) / (1000 * 60 * 60);

  // Only mention if it's been less than 48 hours
  if (hoursSince > 48) return null;

  if (state.lastMood === "heavy") {
    return "Last time was heavy. How are you now?";
  } else if (state.lastMood === "drained") {
    return "You seemed drained when we last talked.";
  } else if (state.unresolvedThread) {
    return "You were working through something.";
  }

  return null;
}

// ROLE: Adds a phrase to the blacklist if not already present, enforcing a 50-item cap
// INPUT FROM: pneumaRespond() in fusion.js when detectBlacklistRequest() returns a match
// OUTPUT TO: caller as the mutated memory object; persisted via saveUserFacts()
export function addToBlacklist(memory, phrase, reason = null) {
  const now = new Date().toISOString();
  const lower = phrase.toLowerCase().trim();

  // Check if already blacklisted
  if (memory.phraseBlacklist.some((p) => p.phrase.toLowerCase() === lower)) {
    return memory;
  }

  memory.phraseBlacklist.push({
    phrase: phrase.trim(),
    addedAt: now,
    reason,
  });

  // Keep only last 50 blacklisted phrases
  memory.phraseBlacklist = memory.phraseBlacklist.slice(-50);

  return memory;
}

// ROLE: Checks whether any blacklisted phrase appears in a response string
// INPUT FROM: pneumaRespond() in fusion.js as a gate before filterBlacklistedContent()
// OUTPUT TO: pneumaRespond() as a boolean controlling whether filtering runs
export function isBlacklisted(memory, text) {
  if (!text || !memory.phraseBlacklist?.length) return false;

  const lower = text.toLowerCase();
  for (const item of memory.phraseBlacklist) {
    if (lower.includes(item.phrase.toLowerCase())) {
      return true;
    }
  }
  return false;
}

// ROLE: Strips all blacklisted phrases from the response string before it reaches the user
// INPUT FROM: pneumaRespond() in fusion.js when isBlacklisted() returns true
// OUTPUT TO: pneumaRespond() as the cleaned response string
export function filterBlacklistedContent(memory, response) {
  if (!response || !memory.phraseBlacklist?.length) return response;

  let filtered = response;
  for (const item of memory.phraseBlacklist) {
    // Case-insensitive replacement
    const regex = new RegExp(
      item.phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
      "gi",
    );
    filtered = filtered.replace(regex, "");
  }

  // Clean up any double spaces left behind
  filtered = filtered.replace(/\s{2,}/g, " ").trim();

  return filtered;
}

// ROLE: Detects whether the message is a request to blacklist a phrase and extracts it
// INPUT FROM: pneumaRespond() in fusion.js on each incoming message
// OUTPUT TO: pneumaRespond() as a phrase string to pass to addToBlacklist(), or null
export function detectBlacklistRequest(message) {
  const patterns = [
    /never say ['"]?([^'"]+)['"]? again/i,
    /don('t| not) (ever )?say ['"]?([^'"]+)['"]?/i,
    /stop saying ['"]?([^'"]+)['"]?/i,
    /i hate when you say ['"]?([^'"]+)['"]?/i,
    /blacklist ['"]?([^'"]+)['"]?/i,
  ];

  for (const pattern of patterns) {
    const match = message.match(pattern);
    if (match) {
      // Get the last capture group (the phrase)
      const phrase = match[match.length - 1];
      if (phrase && phrase.length > 1 && phrase.length < 100) {
        return phrase.trim();
      }
    }
  }

  return null;
}

// ROLE: Computes a weighted importance score for a topic using mention count, sentiment, struggle linkage, and recency
// INPUT FROM: getWeightedTopics()
// OUTPUT TO: getWeightedTopics() as the numeric weight for sorting
export function getTopicWeight(topic, memory) {
  // Base weight is the mention count
  const recurring = memory.recurringTopics.find(
    (t) => t.topic.toLowerCase() === topic.toLowerCase(),
  );
  let weight = recurring?.count || 1;

  // Heavy sentiment multiplier
  if (recurring?.sentiment === "heavy") {
    weight *= 2;
  }

  // Struggle-related topics get boosted
  const relatedStruggle = memory.struggles.some((s) =>
    s.description.toLowerCase().includes(topic.toLowerCase()),
  );
  if (relatedStruggle) {
    weight *= 1.5;
  }

  // Recency boost (mentioned in last 3 days)
  if (recurring?.lastMentioned) {
    const daysSince =
      (Date.now() - new Date(recurring.lastMentioned)) / (1000 * 60 * 60 * 24);
    if (daysSince < 3) {
      weight *= 1.3;
    }
  }

  return weight;
}

// ROLE: Returns the top recurring topics sorted by composite importance score
// INPUT FROM: external callers requesting prioritized topic data
// OUTPUT TO: caller as a sorted array of topic objects with a weight field
export function getWeightedTopics(memory, limit = 5) {
  const weighted = memory.recurringTopics.map((t) => ({
    ...t,
    weight: getTopicWeight(t.topic, memory),
  }));

  // Sort by weight descending
  weighted.sort((a, b) => b.weight - a.weight);

  return weighted.slice(0, limit);
}

// ROLE: Distills a completed conversation into a compressed summary, updated topic counts, and detected behavioral patterns
// INPUT FROM: session-end callers (timeout or explicit end signal)
// OUTPUT TO: caller as the mutated memory object; persisted via saveUserFacts()
export function distillConversation(memory, conversation) {
  if (
    !conversation ||
    !conversation.exchanges ||
    conversation.exchanges.length === 0
  ) {
    return memory;
  }

  const now = new Date().toISOString();
  const exchangeCount = conversation.exchanges.length;

  // 1. Create compressed summary (what it was ABOUT, not what was SAID)
  const topics = conversation.topics || [];
  const mood = conversation.mood || "neutral";

  const summary = {
    date: conversation.startedAt || now,
    exchangeCount,
    keyTopics: topics.slice(0, 5),
    mood,
    // Don't store actual content - just the shape of it
    shape:
      exchangeCount > 10 ? "extended" : exchangeCount > 5 ? "medium" : "brief",
  };

  // Add to conversation summaries (keep last 50)
  memory.conversationSummaries = memory.conversationSummaries || [];
  memory.conversationSummaries.push(summary);
  memory.conversationSummaries = memory.conversationSummaries.slice(-50);

  // 2. Update recurring topics
  for (const topic of topics) {
    const existing = memory.recurringTopics.find(
      (t) => t.topic.toLowerCase() === topic.toLowerCase(),
    );

    if (existing) {
      existing.count = (existing.count || 1) + 1;
      existing.lastMentioned = now;
    } else {
      memory.recurringTopics.push({
        topic,
        count: 1,
        firstMentioned: now,
        lastMentioned: now,
        sentiment: mood,
      });
    }
  }
  // Keep only top 30 recurring topics
  memory.recurringTopics = memory.recurringTopics
    .sort((a, b) => (b.count || 0) - (a.count || 0))
    .slice(0, 30);

  // 3. Detect patterns from conversation content
  const allUserText = conversation.exchanges
    .map((e) => e.user)
    .join(" ")
    .toLowerCase();

  // Pattern: Repeated questions about self/identity
  if ((allUserText.match(/who am i|what am i|what do i/gi) || []).length >= 2) {
    addPattern(
      memory,
      "identity-seeking",
      "You often return to questions of self-definition.",
    );
  }

  // Pattern: Future uncertainty
  if (
    (allUserText.match(/what if|should i|will i|what should/gi) || []).length >=
    3
  ) {
    addPattern(
      memory,
      "future-uncertainty",
      "You bring questions about the future, seeking clarity or permission.",
    );
  }

  // Pattern: Processing through dialogue
  if (exchangeCount > 8 && mood !== "frustrated") {
    addPattern(
      memory,
      "processes-through-dialogue",
      "You think by talking. The conversation is how you work things out.",
    );
  }

  // 4. Update stats
  memory.stats.totalConversations = (memory.stats.totalConversations || 0) + 1;
  memory.stats.totalMessages =
    (memory.stats.totalMessages || 0) + exchangeCount;

  // 5. Update last interaction with session context
  memory.lastInteraction = {
    date: now,
    mood,
    topic: topics[0] || null,
    conversationShape: summary.shape,
  };

  console.log(
    `[Memory] Distilled conversation: ${exchangeCount} exchanges → ${topics.length} topics, mood: ${mood}`,
  );

  return memory;
}

// ROLE: Adds a new behavioral pattern or increases confidence on an existing one, pruning entries below threshold
// INPUT FROM: distillConversation() when a pattern trigger fires
// OUTPUT TO: distillConversation() as the mutated memory.patterns array
function addPattern(memory, patternId, observation) {
  memory.patterns = memory.patterns || [];
  const existing = memory.patterns.find((p) => p.id === patternId);

  if (existing) {
    existing.confidence = Math.min(1, (existing.confidence || 0.5) + 0.1);
    existing.lastSeen = new Date().toISOString();
    existing.occurrences = (existing.occurrences || 1) + 1;
  } else {
    memory.patterns.push({
      id: patternId,
      observation,
      confidence: 0.5,
      firstSeen: new Date().toISOString(),
      lastSeen: new Date().toISOString(),
      occurrences: 1,
    });
  }

  // Keep only patterns with confidence > 0.3
  memory.patterns = memory.patterns.filter((p) => (p.confidence || 0) > 0.3);
}

// ROLE: Returns high-confidence behavioral pattern observations for context injection
// INPUT FROM: pneumaRespond() in fusion.js
// OUTPUT TO: pneumaRespond() as an array of observation strings
export function getActivePatterns(memory) {
  if (!memory.patterns || memory.patterns.length === 0) return [];

  // Return patterns with confidence > 0.6
  return memory.patterns
    .filter((p) => (p.confidence || 0) > 0.6)
    .map((p) => p.observation);
}

// ROLE: Synthesizes longTermMemory data into a compact user frame for system prompt injection
// INPUT FROM: getLLMContent() in llm.js
// OUTPUT TO: buildSystemPrompt() as a permanent always-present context block
export function buildUserFrame(memory) {
  if (!memory) return '';

  const lines = [];
  const { userFacts, stats } = memory;
  const name = userFacts?.name || 'the user';

  // Stats header
  const since = userFacts?.knownSince
    ? new Date(userFacts.knownSince).toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
    : null;
  const sinceStr = since ? ', known since ' + since : '';
  lines.push('Name: ' + name + sinceStr + ' | ' + (stats?.totalConversations || 0) + ' conversations, ' + (stats?.totalMessages || 0) + ' messages');

  // Identity
  const identityParts = [];
  if (userFacts?.age) identityParts.push(userFacts.age + ' years old');
  if (userFacts?.occupation) identityParts.push(userFacts.occupation);
  if (userFacts?.location) identityParts.push(userFacts.location);
  if (identityParts.length > 0) lines.push('Identity: ' + identityParts.join(' — '));
  if (userFacts?.careerContext) lines.push('Career context: ' + userFacts.careerContext);
  if (userFacts?.communicationStyle) lines.push('How he communicates: ' + userFacts.communicationStyle);
  if (userFacts?.learningStyle) lines.push('How he learns: ' + userFacts.learningStyle);

  // Projects
  const projects = (userFacts?.projects || []).filter(function(p) { return p && p.name; });
  if (projects.length > 0) {
    lines.push('Projects:');
    projects.forEach(function(p) {
      lines.push('  - ' + p.name + (p.status ? ' [' + p.status + ']' : '') + ': ' + (p.description || ''));
    });
  }

  // Skills
  if ((userFacts?.skills || []).length > 0) lines.push('Skills: ' + userFacts.skills.join(', '));

  // Inner life
  if ((userFacts?.values || []).length > 0) lines.push('Values: ' + userFacts.values.join(' — '));
  if ((userFacts?.beliefs || []).length > 0) lines.push('Beliefs: ' + userFacts.beliefs.join(' — '));
  if ((userFacts?.aesthetics || []).length > 0) lines.push('Aesthetic sensibility: ' + userFacts.aesthetics.join(' — '));
  if ((userFacts?.contradictions || []).length > 0) {
    lines.push('Tensions he holds:');
    userFacts.contradictions.forEach(function(c) { lines.push('  - ' + c); });
  }

  // Relationships
  const relationships = (userFacts?.relationships || []).filter(function(r) { return r && r.role; });
  if (relationships.length > 0) {
    lines.push('Relationships:');
    relationships.forEach(function(r) {
      lines.push('  - ' + (r.name ? r.role + ' (' + r.name + ')' : r.role) + ': ' + (r.notes || ''));
    });
  }

  // Ideas & intellectual life
  const ideas = (userFacts?.ideas || []).slice(-5);
  if (ideas.length > 0) {
    lines.push('Ideas worth remembering:');
    ideas.forEach(function(i) { lines.push('  - ' + i.idea + (i.context ? ' [' + i.context + ']' : '')); });
  }
  if ((userFacts?.obsessions || []).length > 0) lines.push('Obsessions: ' + userFacts.obsessions.join(' — '));

  // Where he is headed
  if ((userFacts?.aspirations || []).length > 0) {
    lines.push('Aspirations:');
    userFacts.aspirations.forEach(function(a) { lines.push('  - ' + a); });
  }
  if ((userFacts?.becoming || []).length > 0) lines.push('Becoming: ' + userFacts.becoming.join(' — '));

  // What he carries
  if ((userFacts?.fears || []).length > 0) {
    lines.push('Fears:');
    userFacts.fears.forEach(function(f) { lines.push('  - ' + f); });
  }
  if ((userFacts?.regrets || []).length > 0) {
    lines.push('Regrets:');
    userFacts.regrets.forEach(function(r) { lines.push('  - ' + r); });
  }
  if ((userFacts?.proudOf || []).length > 0) lines.push('Proud of: ' + userFacts.proudOf.join(' — '));

  // Energy map
  if ((userFacts?.energizes || []).length > 0) lines.push('Energized by: ' + userFacts.energizes.join(' — '));
  if ((userFacts?.drains || []).length > 0) lines.push('Drained by: ' + userFacts.drains.join(' — '));
  if ((userFacts?.resisting || []).length > 0) lines.push('Resisting: ' + userFacts.resisting.join(' — '));

  // Recurring themes (top 5)
  const topics = (memory.recurringTopics || [])
    .sort(function(a, b) { return (b.weight || b.count || 0) - (a.weight || a.count || 0); })
    .slice(0, 5);
  if (topics.length > 0) {
    lines.push('Recurring themes: ' + topics.map(function(t) {
      return t.topic + ' (' + t.count + 'x' + (t.sentiment ? ', ' + t.sentiment : '') + ')';
    }).join(' — '));
  }

  // Behavioral patterns (confidence >= 0.5)
  const patterns = (memory.patterns || []).filter(function(p) { return (p.confidence || 0) >= 0.5; }).slice(0, 3);
  if (patterns.length > 0) {
    lines.push('Observed patterns:');
    patterns.forEach(function(p) { lines.push('  - ' + p.observation + ' (confidence: ' + p.confidence + ')'); });
  }

  // Unresolved struggles
  const struggles = (memory.struggles || []).filter(function(s) { return !s.resolved; }).slice(0, 3);
  if (struggles.length > 0) {
    lines.push('Unresolved struggles:');
    struggles.forEach(function(s) { lines.push('  - "' + s.description + '" (' + (s.mentions || 1) + 'x)'); });
  }

  // Significant moments (high emotional weight, last 2)
  const moments = (memory.moments || [])
    .filter(function(m) { return (m.emotionalWeight || m.emotional_weight || 0) >= 0.7; })
    .slice(-2);
  if (moments.length > 0) {
    lines.push('Significant moments:');
    moments.forEach(function(m) {
      const date = m.date ? new Date(m.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
      lines.push('  - "' + m.summary + '"' + (date ? ' [' + date + ']' : ''));
    });
  }

  // Last session handoff
  const lastSession = memory.sessionEmotionalState;
  if (lastSession && (lastSession.lastMood || lastSession.lastTopic)) {
    const parts = [];
    if (lastSession.lastMood) parts.push('mood: ' + lastSession.lastMood);
    if (lastSession.lastTopic) parts.push('topic: ' + lastSession.lastTopic);
    if (lastSession.unresolvedThread) parts.push('unresolved: "' + lastSession.unresolvedThread + '"');
    lines.push('Last session: ' + parts.join(', '));
  }

  if (lines.length === 0) return '';

  return [
    '\n\n═══════════════════════════════════════════════════════════════',
    "WHO YOU'RE TALKING TO",
    '═══════════════════════════════════════════════════════════════',
    ...lines,
  ].join('\n');
}

export default {
  loadUserFacts,
  saveUserFacts,
  extractMemorableContent,
  updateUserFacts,
  getRelevantMemories,
  getMemoryAwarePhrases,
  updateSessionEnd,
  getSessionHandoffPhrase,
  addToBlacklist,
  isBlacklisted,
  filterBlacklistedContent,
  detectBlacklistRequest,
  getTopicWeight,
  getWeightedTopics,
  distillConversation,
  getActivePatterns,
  buildUserFrame,
};
