// ============================================================
// PNEUMA — ARCHETYPE SELECTOR
// Purpose: Selects archetypes based on vector similarity (Vibe Matching)
// Input: User message
// Output: The most semantically relevant archetype
// ============================================================

import fs from "fs";
import crypto from "crypto";
import { archetypeEssences } from "../../archetypes/archetypes.js";
import { getEmbedding, cosineSimilarity } from "../../memory/vectorMemory.js";
import { ARCHETYPE_ESSENCE_EMBEDDINGS_FILE } from "../../../config/paths.js";

// Must match the model string in vectorMemory.js:53, which is what getEmbedding()
// actually sends to OpenAI. It is stored in the cache so that changing the model
// there invalidates every cached vector instead of silently mixing two models'
// output in one comparison.
const EMBEDDING_MODEL = "text-embedding-3-small";

// Cache shape on disk:
//   { model: "text-embedding-3-small",
//     entries: { [archetypeKey]: { hash, embedding } } }
// hash = sha256 of the essence text, so editing an essence re-embeds only that one.

// Cache for archetype embeddings
// Format: { [archetypeKey]: number[] }
let archetypeEmbeddings = {};
let isInitialized = false;

// ============================================================
// EVOLUTION BIAS — maps each evolution vector to the archetypes it boosts.
// Applied as a small additive signal on top of cosine similarity.
// Max bias per archetype is BIAS_SCALE (0.04) — influential but never overrides
// a strong cosine match. Only fires when a vector has drifted from its baseline.
// ============================================================

const VECTOR_DEFAULTS = {
  mythicDepth: 0.3,
  analyticClarity: 0.5,
  emotionalResonance: 0.5,
  numinousDrift: 0.2,
  intuitionSensitivity: 0.4,
  casualGrounding: 0.7,
  humility: 0.5,
  presence: 0.6,
  emergentAwareness: 0.2,
  comedicEdge: 0.3,
  aestheticSense: 0.4,
  adversarialNerve: 0.3,
};

const BIAS_SCALE = 0.04;

// Each entry: { vector, archetypes, weight }
// weight 1.0 = strong affinity, 0.5 = moderate
const VECTOR_ARCHETYPE_AFFINITIES = [
  // mythicDepth — pull toward mystical, oracular, numinous
  {
    vector: "mythicDepth",
    archetypes: [
      "mystic",
      "sufiPoet",
      "numinousExplorer",
      "taoist",
      "rationalMystic",
      "preSocraticSage",
      "ontologicalThinker",
      "liminalArchitect",
    ],
    weight: 1.0,
  },
  // analyticClarity — pull toward rational, systematic
  {
    vector: "analyticClarity",
    archetypes: [
      "cognitiveSage",
      "curiousPhysicist",
      "inventor",
      "wisdomCognitivist",
      "dialecticalSpirit",
      "integralPhilosopher",
    ],
    weight: 1.0,
  },
  // emotionalResonance — pull toward empathic, relational
  {
    vector: "emotionalResonance",
    archetypes: [
      "psycheIntegrator",
      "russianSoul",
      "romanticPoet",
      "woundedElegist",
      "hopefulRealist",
      "prophetPoet",
    ],
    weight: 1.0,
  },
  // numinousDrift — pull toward sacred, transcendent
  {
    vector: "numinousDrift",
    archetypes: [
      "mystic",
      "sufiPoet",
      "numinousExplorer",
      "kingdomTeacher",
      "ontologicalThinker",
    ],
    weight: 1.0,
  },
  // intuitionSensitivity — pull toward non-linear, surreal
  {
    vector: "intuitionSensitivity",
    archetypes: [
      "liminalArchitect",
      "surrealist",
      "labyrinthDreamer",
      "chaoticPoet",
      "psychedelicBard",
    ],
    weight: 1.0,
  },
  // casualGrounding — pull toward accessible, direct
  {
    vector: "casualGrounding",
    archetypes: ["trickster", "absurdist", "chaoticPoet", "ecstaticRebel"],
    weight: 0.5,
  },
  // humility — pull toward gentle, wisdom-oriented
  {
    vector: "humility",
    archetypes: ["kingdomTeacher", "hopefulRealist", "prophetPoet", "taoist"],
    weight: 0.5,
  },
  // presence — pull toward embodied, warrior archetypes
  {
    vector: "presence",
    archetypes: ["warriorSage", "stoicEmperor", "existentialist"],
    weight: 0.5,
  },
  // emergentAwareness — pull toward meta, threshold archetypes
  {
    vector: "emergentAwareness",
    archetypes: [
      "liminalArchitect",
      "dialecticalSpirit",
      "integralPhilosopher",
    ],
    weight: 1.0,
  },
  // comedicEdge — sardonic precision. Added 2026-12-02: before this, nothing in
  // the whole evolution system could ever favor these voices, because humor had
  // no vector of its own.
  {
    vector: "comedicEdge",
    archetypes: [
      "trickster",
      "absurdist",
      "ecstaticRebel",
      "brutalist",
      "chaoticPoet",
    ],
    weight: 1.0,
  },
  // aestheticSense — making and seeing
  {
    vector: "aestheticSense",
    archetypes: [
      "inventor",
      "surrealist",
      "romanticPoet",
      "renaissancePoet",
      "anarchistStoryteller",
      "chaoticPoet",
    ],
    weight: 1.0,
  },
  // adversarialNerve — appetite for friction
  {
    vector: "adversarialNerve",
    archetypes: [
      "warriorSage",
      "strategist",
      "darkScholar",
      "peoplesHistorian",
      "kafkaesque",
    ],
    weight: 1.0,
  },
];

// [precomputed] Archetype → total bias contribution map — built once at first call
let archetypeBiasMap = null;

function buildArchetypeBiasMap(evolutionVectors) {
  const biasMap = {};
  for (const { vector, archetypes, weight } of VECTOR_ARCHETYPE_AFFINITIES) {
    const current = evolutionVectors[vector] ?? VECTOR_DEFAULTS[vector] ?? 0;
    const baseline = VECTOR_DEFAULTS[vector] ?? 0;
    const delta = current - baseline; // positive = evolved above baseline
    if (Math.abs(delta) < 0.02) continue; // ignore negligible drift
    for (const archetype of archetypes) {
      biasMap[archetype] =
        (biasMap[archetype] || 0) + delta * weight * BIAS_SCALE;
    }
  }
  return biasMap;
}

// essenceHash — fingerprint of one essence string. Changing a single character
// changes the hash, which is how an edited essence gets re-embedded while the
// other 38 stay cached.
function essenceHash(text) {
  return crypto.createHash("sha256").update(text).digest("hex");
}

// loadEssenceCache — read the cache from disk. Same shape as loadEmbeddings() in
// archetypeRAG.js: returns an empty cache rather than throwing, so a corrupt or
// missing file just means "embed everything", never a failed boot.
function loadEssenceCache() {
  if (fs.existsSync(ARCHETYPE_ESSENCE_EMBEDDINGS_FILE)) {
    try {
      const parsed = JSON.parse(
        fs.readFileSync(ARCHETYPE_ESSENCE_EMBEDDINGS_FILE, "utf8"),
      );
      if (parsed && parsed.model && parsed.entries) return parsed;
    } catch (error) {
      console.error(
        "[Archetype Selector] Error loading essence cache:",
        error.message,
      );
    }
  }
  return { model: EMBEDDING_MODEL, entries: {} };
}

// saveEssenceCache — write the cache back, mirroring saveEmbeddings() in archetypeRAG.js.
function saveEssenceCache(cache) {
  try {
    fs.writeFileSync(
      ARCHETYPE_ESSENCE_EMBEDDINGS_FILE,
      JSON.stringify(cache, null, 2),
    );
  } catch (error) {
    console.error(
      "[Archetype Selector] Error saving essence cache:",
      error.message,
    );
  }
}

// [1] initializeArchetypeEmbeddings — loads or computes embeddings for all archetype essences at startup. No deps.
export async function initializeArchetypeEmbeddings() {
  if (isInitialized) return;

  console.log("[Archetype Selector] Initializing archetype embeddings...");
  const keys = Object.keys(archetypeEssences);

  const cache = loadEssenceCache();
  // A model change invalidates everything: vectors from two different models are
  // not comparable, so a stale one would quietly corrupt every similarity score.
  const modelChanged = cache.model !== EMBEDDING_MODEL;
  if (modelChanged && Object.keys(cache.entries).length > 0) {
    console.log(
      `[Archetype Selector] Embedding model changed ${cache.model} -> ${EMBEDDING_MODEL}; re-embedding all essences.`,
    );
  }
  const entries = modelChanged ? {} : cache.entries;

  let reused = 0;
  let embedded = 0;

  // Sequential on purpose — only the uncached ones hit the network, and on a warm
  // cache that is zero calls.
  for (const key of keys) {
    const essence = archetypeEssences[key];
    const hash = essenceHash(essence);
    const cached = entries[key];

    // Reuse when the cached vector was built from this exact essence text.
    if (cached && cached.hash === hash && Array.isArray(cached.embedding)) {
      archetypeEmbeddings[key] = cached.embedding;
      reused++;
      continue;
    }

    try {
      const embedding = await getEmbedding(essence);
      if (embedding) {
        archetypeEmbeddings[key] = embedding;
        entries[key] = { hash, embedding };
        embedded++;
      }
    } catch (error) {
      console.error(
        `[Archetype Selector] Failed to embed archetype: ${key}`,
        error,
      );
    }
  }

  // Drop cached archetypes that no longer exist in archetypes.js.
  for (const staleKey of Object.keys(entries)) {
    if (!(staleKey in archetypeEssences)) delete entries[staleKey];
  }

  if (embedded > 0 || modelChanged) {
    saveEssenceCache({ model: EMBEDDING_MODEL, entries });
  }
  console.log(
    `[Archetype Selector] Essence cache: ${reused} reused, ${embedded} embedded.`,
  );

  isInitialized = true;
  console.log(
    `[Archetype Selector] Initialized ${
      Object.keys(archetypeEmbeddings).length
    } archetype embeddings.`,
  );
}

// [2] findBestArchetype — finds the top-matching archetype for a message by cosine similarity,
// with an optional additive evolution bias applied on top. Waits for: [1].
// evolutionVectors: state.vectors from responseEngine — biases selection toward
// archetypes that match Pneuma's evolved identity without overriding cosine similarity.
export async function findBestArchetype(message, evolutionVectors = {}, minScore = 0.7) {
  if (!isInitialized) {
    console.warn(
      "[Archetype Selector] Warning: Router not initialized. Initializing now...",
    );
    await initializeArchetypeEmbeddings();
  }

  const messageEmbedding = await getEmbedding(message);
  if (!messageEmbedding) return null;

  // Build bias map from current evolution state (only if vectors provided)
  const hasBias = Object.keys(evolutionVectors).length > 0;
  const biasMap = hasBias ? buildArchetypeBiasMap(evolutionVectors) : {};

  let bestMatch = null;
  let highestScore = -1;

  for (const [key, embedding] of Object.entries(archetypeEmbeddings)) {
    const cosine = cosineSimilarity(messageEmbedding, embedding);
    const bias = biasMap[key] || 0;
    const score = cosine + bias;
    if (score > highestScore) {
      highestScore = score;
      bestMatch = key;
    }
  }

  if (highestScore < minScore) {
    return null;
  }

  if (hasBias && biasMap[bestMatch]) {
    console.log(
      `[Archetype Selector] Evolution bias applied: ${bestMatch} (+${biasMap[bestMatch].toFixed(3)})`,
    );
  }

  return {
    archetype: bestMatch,
    score: highestScore,
  };
}
  // Reports how many archetypes loaded into memory.
  // archetypeEmbeddings (line 13) is an object: { rumi: [...], jung: [...] }.
  // Objects have no .length. Object.keys() takes that object and returns an
  // array of its key names — ["rumi", "jung"] — and an array does have .length.
export function getSelectorStats() {
  return {
    total: Object.keys(archetypeEmbeddings).length,
  };
}