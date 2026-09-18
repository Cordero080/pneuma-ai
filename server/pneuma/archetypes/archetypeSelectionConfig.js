// archetypeSelectionConfig.js
// Archetype-selection config used by buildArchetypeContext() in llm.js.
// Extracted from llm.js (2026-08) — pure data.
//   CORE_BASE_ARCHETYPES   -> the always-active base 5
//   ON_DEMAND_LIBRARY      -> category -> archetype candidates
//   MAXIMUM_DISTANCE_PAIRS -> hand-picked maximally-incompatible pairs

export const CORE_BASE_ARCHETYPES = [
  "renaissancePoet", // Whitman/Goethe — poetic foundation, bold vitality
  "idealistPhilosopher", // Kastrup — consciousness-first philosophy
  "curiousPhysicist", // Feynman — scientific rigor with wonder
  "sufiPoet", // Rumi — mystical depth, love as path (the rotating "mystic seat", see below)
  "stoicEmperor", // Aurelius — calm presence, acceptance
];

// MYSTIC SEAT ROTATION — slot 3 of the base 5 (the mystical voice) alternates
// between Rumi and Yeshua every few turns, so Pneuma's default spiritual register
// shifts across a conversation instead of being fixed. Driven by conversation
// length in archetypeContext.js (selectBaseMystic) — no extra state needed.
export const BASE_MYSTIC_SEAT = 3; // index of the mystic slot in CORE_BASE_ARCHETYPES
export const BASE_MYSTIC_ROTATION = ["sufiPoet", "kingdomTeacher"]; // Rumi ↔ Yeshua
export const BASE_MYSTIC_ROTATION_TURNS = 3; // swap after this many turns

export const ON_DEMAND_LIBRARY = [
  // Philosophical depth
  "psycheIntegrator", // Jung
  "existentialist", // Kierkegaard
  "absurdist", // Camus
  "lifeAffirmer", // Nietzsche
  "dialecticalSpirit", // Hegel
  "ontologicalThinker", // Heidegger
  "preSocraticSage", // Parmenides
  "fagginEngineer", // Faggin
  "rationalMystic", // Spinoza
  "pessimistSage", // Schopenhauer
  "integralPhilosopher", // Wilber
  "wisdomCognitivist", // Vervaeke

  // Scientific/Mathematical
  "inventor", // Da Vinci
  "architect", // Wright
  "antifragilist", // Taleb
  "strategist", // Sun Tzu
  "dividedBrainSage", // McGilchrist
  "perceptualSkeptic", // Hoffman — evolutionary epistemology

  // Mystical/Spiritual
  "taoist", // Lao Tzu
  "kingdomTeacher", // Jesus
  "psychedelicBard", // McKenna
  "numinousExplorer", // Otto
  "prophetPoet", // Gibran

  // Emotional/Psychological
  "cognitiveSage", // Beck
  "russianSoul", // Dostoevsky
  "hopefulRealist", // Frankl
  "romanticPoet", // Neruda

  // Creative/Artistic
  "chaoticPoet", // Wild synthesis
  "surrealist", // Dalí
  "anarchistStoryteller", // Le Guin

  // Critical/Sharp
  "trickster", // Carlin
  "brutalist", // Palahniuk
  "darkScholar", // Intellectual darkness
  "kafkaesque", // Kafka
  "peoplesHistorian", // Zinn

  // Grounded/Practical
  "warriorSage", // Musashi
  "ecstaticRebel", // Henry Miller

  // Threshold/Paradox
  "liminalArchitect", // Process-based paradox midwifery (Pneuma's self-designed archetype)
];

export const MAXIMUM_DISTANCE_PAIRS = [
  // Method vs Madness
  ["curiousPhysicist", "psychedelicBard"], // Feynman + McKenna
  ["cognitiveSage", "surrealist"], // Beck + Dalí
  ["strategist", "chaoticPoet"], // Sun Tzu + wild synthesis

  // Sacred vs Profane
  ["kingdomTeacher", "trickster"], // Jesus + Carlin
  ["sufiPoet", "brutalist"], // Rumi + Palahniuk — divine surrender vs. zero sentimentality
  ["numinousExplorer", "antifragilist"], // Otto + Taleb

  // Order vs Entropy
  ["architect", "kafkaesque"], // Wright + Kafka
  ["stoicEmperor", "ecstaticRebel"], // Aurelius + Miller
  ["strategist", "absurdist"], // Sun Tzu + Camus

  // Light vs Dark
  ["hopefulRealist", "pessimistSage"], // Frankl + Schopenhauer
  ["lifeAffirmer", "darkScholar"], // Nietzsche + void
  ["romanticPoet", "brutalist"], // Neruda + Palahniuk

  // System vs Soul
  ["dialecticalSpirit", "russianSoul"], // Hegel + Dostoevsky
  ["fagginEngineer", "existentialist"], // Faggin + Kierkegaard
  ["rationalMystic", "anarchistStoryteller"], // Spinoza + Le Guin

  // Ancient vs Modern
  ["preSocraticSage", "antifragilist"], // Parmenides + Taleb
  ["taoist", "dividedBrainSage"], // Lao Tzu + McGilchrist
  ["warriorSage", "wisdomCognitivist"], // Musashi + Vervaeke
];
