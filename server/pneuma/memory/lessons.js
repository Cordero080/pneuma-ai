// FILE ROLE: Mistake memory. The self-eval in evalResponse.js already computes a
// written `issue` describing what went wrong with a response — it was used once for
// the retry and then thrown away. This persists it, so a mistake made on Tuesday is
// still a lesson on Friday.
//
// WHY A FLAT JSON FILE AND NOT VECTOR MEMORY: a lesson is one short string keyed by
// tone and intent. Embedding it would cost an OpenAI call per write and another per
// read, to search a list that is capped at 50 items. Reading the whole file and
// filtering in memory is free and exact. Same reasoning as dreamMode.js.
//
// COSTS NO EXTRA MODEL CALLS. It reuses the eval call that already happens.

// ---------- IMPORTS ----------
import fs from "fs";
import { LESSONS_FILE } from "../../config/paths.js";

// ---------- CONFIG ----------
const MAX_LESSONS = 50; // hard cap; oldest fall off
const INJECT_COUNT = 3; // how many reach the prompt
const RECENT_WINDOW = 20; // only consider lessons this recent when matching

// ---------- HELPERS ----------

// loadLessons — read the store. A missing or corrupt file means "no lessons",
// never a thrown error: a broken lesson file must not break a response.
function loadLessons() {
  try {
    if (fs.existsSync(LESSONS_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LESSONS_FILE, "utf8"));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.warn("[Lessons] Load failed, starting empty:", err.message);
  }
  return [];
}

function saveLessons(lessons) {
  try {
    fs.writeFileSync(LESSONS_FILE, JSON.stringify(lessons, null, 2));
  } catch (err) {
    console.warn("[Lessons] Save failed:", err.message);
  }
}

// ---------- MAIN ----------

// recordLesson — called after the eval loop when a response scored below the retry
// threshold. `issue` is the judge's own words about what went wrong.
// Deduplicates on tone + issue so the same recurring mistake does not fill the file.
export function recordLesson({ tone, topIntent, score, issue }) {
  if (!issue || typeof issue !== "string") return;

  const lessons = loadLessons();
  const key = `${tone}|${issue.slice(0, 80).toLowerCase()}`;

  const existing = lessons.find((l) => l.key === key);
  if (existing) {
    // Seen before: bump the counter and the date rather than adding a duplicate.
    existing.count += 1;
    existing.lastSeen = new Date().toISOString();
    existing.worstScore = Math.min(existing.worstScore ?? score, score);
    saveLessons(lessons);
    return;
  }

  lessons.push({
    key,
    tone,
    topIntent,
    issue: issue.trim(),
    worstScore: score,
    count: 1,
    firstSeen: new Date().toISOString(),
    lastSeen: new Date().toISOString(),
  });

  // Keep the newest MAX_LESSONS. An old mistake that stopped recurring is not
  // worth carrying forever.
  const trimmed = lessons.slice(-MAX_LESSONS);
  saveLessons(trimmed);
  console.log(`[Lessons] Recorded: ${tone} — ${issue.slice(0, 60)}`);
}

// getRelevantLessons — returns up to INJECT_COUNT lessons worth showing before
// generating. Relevance is tone/intent match first, then how often it has recurred.
// No API call, no embedding — this reads one small file.
export function getRelevantLessons(tone, topIntent) {
  const lessons = loadLessons().slice(-RECENT_WINDOW);
  if (lessons.length === 0) return [];

  const scored = lessons.map((l) => {
    let relevance = 0;
    // Tone is the strongest signal, but intent alone can qualify a lesson: "offered
    // a reframe before acknowledging the weight" is a mistake about emotional
    // content, and it applies whether the register came out intimate or oracular.
    // That is why the injected header says "similar messages", not "this register".
    if (l.tone === tone) relevance += 2;
    if (l.topIntent === topIntent) relevance += 1;
    relevance += Math.min(l.count, 3) * 0.5; // recurring mistakes matter more
    return { ...l, relevance };
  });

  return scored
    .filter((l) => l.relevance > 0.5) // drop lessons unrelated to this message
    .sort((a, b) => b.relevance - a.relevance)
    .slice(0, INJECT_COUNT);
}

// buildLessonsBlock — formats them for the prompt. Returns "" when there is
// nothing to say, so the slot costs zero tokens on a clean history.
export function buildLessonsBlock(tone, topIntent) {
  const relevant = getRelevantLessons(tone, topIntent);
  if (relevant.length === 0) return "";

  const lines = relevant
    .map((l) => `- ${l.issue}${l.count > 1 ? ` (recurred ${l.count}x)` : ""}`)
    .join("\n");

  return `

[ MISTAKES YOU HAVE MADE ON SIMILAR MESSAGES ]
Your own self-evaluation flagged these on past responses. They are not rules about
this message — they are your recorded failure patterns. Do not repeat them, and do
not mention this list.
${lines}
`;
}

export function getLessonStats() {
  const lessons = loadLessons();
  return {
    total: lessons.length,
    recurring: lessons.filter((l) => l.count > 1).length,
  };
}
