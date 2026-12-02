// FILE ROLE: Semantic long-term memory — embeds text interactions via OpenAI and stores or retrieves them from MongoDB Atlas using vector search, enabling Pneuma to surface thematically relevant past exchanges.

import { OpenAI } from "openai";
import fs from "fs";
import { VECTOR_MEMORY_FILE, ensureDataDirectory } from "../../config/paths.js";
import { getDB } from "../../db.js";

let openai = null;
function getOpenAI() {
  if (!openai) {
    if (!process.env.OPENAI_API_KEY) return null;
    openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openai;
}
const COLLECTION = "vectorMemory";

ensureDataDirectory();

// ROLE: One-time migration of legacy JSON vector memories into MongoDB
// INPUT FROM: module load (called once at startup)
// OUTPUT TO: MongoDB vectorMemory collection via insertMany()
async function migrateFromJSON() {
  try {
    const db = await getDB();
    const count = await db.collection(COLLECTION).countDocuments();
    if (count > 0) return; // Already migrated

    if (!fs.existsSync(VECTOR_MEMORY_FILE)) return;

    const existing = JSON.parse(fs.readFileSync(VECTOR_MEMORY_FILE, "utf8"));
    if (!existing.length) return;

    await db.collection(COLLECTION).insertMany(existing);
    console.log(
      `[VectorMemory] Migrated ${existing.length} memories from JSON to MongoDB`,
    );
  } catch (err) {
    console.warn("[VectorMemory] Migration skipped:", err.message);
  }
}

migrateFromJSON();

// ROLE: Converts text into an embedding vector for semantic search
// INPUT FROM: saveEmbedding(), retrieveMemories()
// OUTPUT TO: MongoDB insertOne() or $vectorSearch aggregation
export async function getEmbedding(text) {
  try {
    const client = getOpenAI();
    if (!client) return null;
    const response = await client.embeddings.create({
      model: "text-embedding-3-small",
      input: text,
    });
    return response.data[0].embedding;
  } catch (error) {
    console.error("Embedding error:", error.message);
    return null;
  }
}

// ROLE: Computes cosine similarity between two embedding vectors for brute-force fallback
// INPUT FROM: bruteForceRetrieve()
// OUTPUT TO: bruteForceRetrieve() as the similarity score for ranking
export function cosineSimilarity(vecA, vecB) {
  const dotProduct = vecA.reduce((sum, a, i) => sum + a * vecB[i], 0);
  const magnitudeA = Math.sqrt(vecA.reduce((sum, a) => sum + a * a, 0));
  const magnitudeB = Math.sqrt(vecB.reduce((sum, b) => sum + b * b, 0));
  return dotProduct / (magnitudeA * magnitudeB);
}

// ROLE: Embeds a text string and saves it with metadata to MongoDB, falling back to JSON
// INPUT FROM: getLLMContent() in llm.js (fire-and-forget after each response)
// OUTPUT TO: MongoDB vectorMemory collection via insertOne(), or vector_memory.json
export async function saveEmbedding(text, metadata = {}) {
  if (!text || text.length < 10) return;

  // Don't let test traffic into semantic memory. conversationHistory.js already
  // keeps "smoke-"/"eval_" sessions out of conversations.json via isTestSession(),
  // but saveEmbedding had no equivalent guard — so every end-to-end run quietly
  // seeded the vector store that those same runs later search, and the junk then
  // showed up in real recall. Caller passes metadata.sessionId.
  if (
    typeof metadata.sessionId === "string" &&
    /^(smoke-|eval_|conv-smoketest-)/.test(metadata.sessionId)
  ) {
    return;
  }

  const embedding = await getEmbedding(text);
  if (!embedding) return;

  const entry = {
    id: Date.now().toString(),
    text,
    embedding,
    metadata: { ...metadata, timestamp: Date.now() },
  };

  try {
    const db = await getDB();
    if (db) {
      await db.collection(COLLECTION).insertOne(entry);
      console.log(
        `[VectorMemory] Saved to MongoDB: "${text.substring(0, 30)}..."`,
      );
      return;
    }
  } catch (err) {
    console.error("[VectorMemory] MongoDB save failed:", err.message);
  }

  // JSON fallback — used when MongoDB is unavailable
  try {
    const existing = fs.existsSync(VECTOR_MEMORY_FILE)
      ? JSON.parse(fs.readFileSync(VECTOR_MEMORY_FILE, "utf8"))
      : [];
    existing.push(entry);
    fs.writeFileSync(VECTOR_MEMORY_FILE, JSON.stringify(existing));
    console.log(`[VectorMemory] Saved to JSON: "${text.substring(0, 30)}..."`);
  } catch (err) {
    console.error("[VectorMemory] JSON fallback save failed:", err.message);
  }
}

// ROLE: Retrieves the top semantically similar memories for a query
// INPUT FROM: getLLMContent() in llm.js for RAG context injection
// OUTPUT TO: getLLMContent() as context.relevantMemories; falls back to bruteForceRetrieve() or JSON
export async function retrieveMemories(query, limit = 5) {
  const queryEmbedding = await getEmbedding(query);
  if (!queryEmbedding) return [];

  const db = await getDB();
  if (!db) return bruteForceRetrieveFromJSON(queryEmbedding, limit);

  try {
    const results = await db
      .collection(COLLECTION)
      .aggregate([
        {
          $vectorSearch: {
            index: "vectorIndex",
            path: "embedding",
            queryVector: queryEmbedding,
            numCandidates: limit * 10,
            limit,
          },
        },
        {
          $project: {
            text: 1,
            metadata: 1,
            score: { $meta: "vectorSearchScore" },
          },
        },
      ])
      .toArray();

    const hits = results
      .filter((r) => r.score > 0.35)
      .map((r) => ({
        text: r.text,
        score: r.score,
        timestamp: r.metadata?.timestamp,
      }));

    // An Atlas index that is missing, still building, or misconfigured does NOT
    // throw — $vectorSearch just returns an empty array. The catch below only
    // fires on an exception, so for as long as that was the only fallback path,
    // retrieveMemories() returned [] on every call and brute force never ran.
    // Episodic recall was dead and nothing reported it. Treat empty-with-documents
    // as a failed index, not as "no matches".
    if (hits.length === 0) {
      const total = await db.collection(COLLECTION).countDocuments();
      if (total > 0) {
        console.warn(
          `[VectorMemory] $vectorSearch returned 0 of ${total} documents — index "vectorIndex" is not serving. Falling back to brute force.`,
        );
        return await bruteForceRetrieve(queryEmbedding, limit);
      }
    }
    return hits;
  } catch (err) {
    // Index not created yet in Atlas UI — brute-force fallback
    console.warn(
      "[VectorMemory] Vector index not ready, using brute-force fallback",
    );
    return await bruteForceRetrieve(queryEmbedding, limit);
  }
}

// ROLE: Brute-force fallback — fetches all MongoDB documents and ranks by cosine similarity
// INPUT FROM: retrieveMemories() when Atlas vector index is unavailable
// OUTPUT TO: retrieveMemories() as the fallback results array
async function bruteForceRetrieve(queryEmbedding, limit) {
  try {
    const db = await getDB();
    const docs = await db
      .collection(COLLECTION)
      .find({}, { projection: { text: 1, embedding: 1, metadata: 1 } })
      .toArray();

    return docs
      .map((doc) => ({
        text: doc.text,
        score: cosineSimilarity(queryEmbedding, doc.embedding),
        timestamp: doc.metadata?.timestamp,
      }))
      .filter((r) => r.score > 0.35)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  } catch (err) {
    console.error("[VectorMemory] Brute-force fallback failed:", err.message);
    return [];
  }
}

// ROLE: JSON fallback — reads vector_memory.json and ranks by cosine similarity
// INPUT FROM: retrieveMemories() when MongoDB is unavailable
// OUTPUT TO: retrieveMemories() as the fallback results array
function bruteForceRetrieveFromJSON(queryEmbedding, limit) {
  try {
    if (!fs.existsSync(VECTOR_MEMORY_FILE)) return [];
    const docs = JSON.parse(fs.readFileSync(VECTOR_MEMORY_FILE, "utf8"));
    return docs
      .map((doc) => ({
        text: doc.text,
        score: cosineSimilarity(queryEmbedding, doc.embedding),
        timestamp: doc.metadata?.timestamp,
      }))
      .filter((r) => r.score > 0.35)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit);
  } catch (err) {
    console.error("[VectorMemory] JSON retrieval failed:", err.message);
    return [];
  }
}

// ROLE: Returns the most RECENT memories, newest first — no query, no similarity.
// INPUT FROM: analyzeMemoryPatterns() in dreamMode.js
// OUTPUT TO: that caller, as [{ text, timestamp }]
//
// WHY THIS EXISTS: baseline evolution asks "which intents dominate this user's
// history?" It used to sample via retrieveMemories() with the hardcoded query
// "conversation themes meaning philosophy emotion curiosity depth" — which returns
// the memories most similar to THAT phrase. The sample was skewed toward
// philosophical and emotional exchanges before Haiku ever scored it, so casual
// conversation was under-counted by construction and the measurement biased
// toward the answer it then acted on. A time-ordered sample measures the
// distribution that actually exists.
export async function getRecentMemories(limit = 25) {
  try {
    const db = await getDB();
    if (db) {
      const docs = await db
        .collection(COLLECTION)
        .find({}, { projection: { text: 1, metadata: 1 } })
        .sort({ "metadata.timestamp": -1 })
        .limit(limit)
        .toArray();
      return docs.map((d) => ({ text: d.text, timestamp: d.metadata?.timestamp }));
    }
  } catch (err) {
    console.warn("[VectorMemory] Recent fetch failed:", err.message);
  }
  // JSON fallback — same shape, same ordering.
  try {
    if (!fs.existsSync(VECTOR_MEMORY_FILE)) return [];
    const docs = JSON.parse(fs.readFileSync(VECTOR_MEMORY_FILE, "utf8"));
    return docs
      .slice(-limit)
      .reverse()
      .map((d) => ({ text: d.text, timestamp: d.metadata?.timestamp }));
  } catch {
    return [];
  }
}

// ROLE: Returns the total document count and overload status from the vectorMemory collection
// INPUT FROM: getLLMContent() in llm.js for context-window planning
// OUTPUT TO: caller as { count, threshold, isOverloaded }
export async function getMemoryStats() {
  try {
    const db = await getDB();
    const count = await db.collection(COLLECTION).countDocuments();
    return { count, threshold: 500, isOverloaded: count > 500 };
  } catch {
    return { count: 0, threshold: 500, isOverloaded: false };
  }
}
