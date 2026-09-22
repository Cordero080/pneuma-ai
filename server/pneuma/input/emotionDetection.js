// ============================================================
// PNEUMA — EMOTION DETECTION SYSTEM
// Voice input (Whisper) + text-based emotion analysis
// Provides real signal beyond text parsing
// ============================================================

import OpenAI from "openai";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Initialize OpenAI for Whisper (lazy — don't crash if key is missing)
let openai = null;
function getOpenAI() {
  if (!openai) {
    if (!process.env.OPENAI_API_KEY) return null;
    openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openai;
}

// ============================================================
// WHISPER — Voice to Text
// ============================================================

/**
 * Transcribe audio file to text using OpenAI Whisper
 * @param {Buffer|string} audioInput - Audio buffer or file path
 * @returns {Promise<{text: string, language: string}>}
 */
export async function transcribeAudio(audioInput) {
  try {
    let audioFile;

    if (typeof audioInput === "string") {
      // File path provided
      audioFile = fs.createReadStream(audioInput);
    } else if (Buffer.isBuffer(audioInput)) {
      // Buffer provided — write to temp file
      const tempPath = path.join(__dirname, "../../../data/temp_audio.webm");
      fs.writeFileSync(tempPath, audioInput);
      audioFile = fs.createReadStream(tempPath);
    } else {
      throw new Error("Invalid audio input — expected Buffer or file path");
    }

    const client = getOpenAI();
    if (!client) throw new Error("OpenAI key not configured");
    const response = await client.audio.transcriptions.create({
      file: audioFile,
      model: "whisper-1",
      response_format: "verbose_json",
      language: undefined, // Auto-detect
    });

    console.log(
      `[Whisper] Transcribed: "${response.text.substring(0, 50)}..."`,
    );

    return {
      text: response.text,
      language: response.language || "en",
      duration: response.duration,
      segments: response.segments || [],
    };
  } catch (error) {
    console.error("[Whisper] Transcription error:", error.message);
    return { text: "", language: "en", error: error.message };
  }
}

/**
 * Default emotion state when detection unavailable
 */
export function getDefaultEmotions() {
  return {
    joy: 0,
    sadness: 0,
    anger: 0,
    fear: 0,
    surprise: 0,
    disgust: 0,
    contempt: 0,
    confusion: 0,
    curiosity: 0.3, // Assume some baseline curiosity
    excitement: 0,
    calm: 0.5, // Assume neutral-calm baseline
    frustration: 0,
    vulnerability: 0,
    confidence: 0, // 0 = we're guessing
  };
}

// ============================================================
// TEXT-BASED EMOTION ANALYSIS (Fallback)
// Uses linguistic cues when voice not available
// ============================================================

/**
 * Analyze emotions from text using linguistic patterns
 * Less accurate than voice, but better than nothing
 * @param {string} text
 * @returns {EmotionResult}
 */
export function analyzeTextEmotion(text) {
  const lower = text.toLowerCase();
  const emotions = getDefaultEmotions();

  // Joy signals
  if (
    /\b(happy|joy|excited|great|amazing|wonderful|love|fantastic|awesome)\b/i.test(
      lower,
    )
  ) {
    emotions.joy += 0.4;
  }
  if (/[😊😄😁🙂❤️💕🎉✨]/u.test(text)) emotions.joy += 0.3;
  if (/(!{2,}|haha|lol|lmao)/i.test(lower)) emotions.joy += 0.2;

  // Sadness signals
  if (
    /\b(sad|depressed|down|low|hurt|crying|tears|miss|lonely|alone)\b/i.test(
      lower,
    )
  ) {
    emotions.sadness += 0.5;
  }
  if (/[😢😭💔😞😔]/u.test(text)) emotions.sadness += 0.4;
  if (/\b(sigh|ugh)\b/i.test(lower)) emotions.sadness += 0.2;

  // Anger signals
  if (/\b(angry|furious|pissed|mad|hate|annoyed|frustrated)\b/i.test(lower)) {
    emotions.anger += 0.5;
  }
  if (/[😠😡🤬💢]/u.test(text)) emotions.anger += 0.4;
  if (/!{3,}|[A-Z]{5,}/i.test(text)) emotions.anger += 0.2; // ALL CAPS

  // Fear/anxiety signals
  if (
    /\b(scared|afraid|anxious|worried|nervous|terrified|panic)\b/i.test(lower)
  ) {
    emotions.fear += 0.5;
  }
  if (/\b(what if|i'm afraid|i can't|help me)\b/i.test(lower))
    emotions.fear += 0.3;
  if (/[😰😨😱]/u.test(text)) emotions.fear += 0.4;

  // Confusion signals
  if (
    /\b(confused|lost|don't understand|what|huh|unclear|idk)\b/i.test(lower)
  ) {
    emotions.confusion += 0.4;
  }
  if (/\?{2,}/i.test(text)) emotions.confusion += 0.3;
  if (/[🤔😕❓]/u.test(text)) emotions.confusion += 0.3;

  // Curiosity signals
  if (/\b(wonder|curious|interesting|how|why|what if|tell me)\b/i.test(lower)) {
    emotions.curiosity += 0.4;
  }
  if (/\?$/i.test(text.trim())) emotions.curiosity += 0.2;

  // Vulnerability signals
  if (
    /\b(vulnerable|scared to say|admit|confess|never told|secret|ashamed)\b/i.test(
      lower,
    )
  ) {
    emotions.vulnerability += 0.5;
  }
  if (/\b(i feel|i think i|maybe i'm)\b/i.test(lower))
    emotions.vulnerability += 0.2;

  // Frustration signals
  if (
    /\b(ugh|argh|frustrated|stuck|can't|won't work|doesn't make sense)\b/i.test(
      lower,
    )
  ) {
    emotions.frustration += 0.4;
  }

  // Normalize — cap at 1.0
  for (const key in emotions) {
    emotions[key] = Math.min(1.0, emotions[key]);
  }

  // Set confidence based on signal strength
  const signalSum = Object.values(emotions).reduce((a, b) => a + b, 0);
  emotions.confidence = Math.min(0.7, signalSum / 5); // Max 0.7 for text-only

  return emotions;
}

// ============================================================
// EMOTION → ARCHETYPE MAPPING
// Which archetypes rise based on emotional state
// ============================================================

/**
 * Suggest archetype weights based on detected emotions
 * @param {EmotionResult} emotions
 * @returns {Object} - Archetype affinity boosts
 */
export function emotionToArchetypeBoost(emotions) {
  const boosts = {};

  // Sadness → witnessing archetypes
  if (emotions.sadness > 0.3) {
    boosts.russianSoul = emotions.sadness * 0.8;
    boosts.romanticPoet = emotions.sadness * 0.6;
    boosts.psycheIntegrator = emotions.sadness * 0.5;
    boosts.hopefulRealist = emotions.sadness * 0.4;
  }

  // Joy → playful archetypes
  if (emotions.joy > 0.3) {
    boosts.trickster = emotions.joy * 0.6;
    boosts.chaoticPoet = emotions.joy * 0.5;
    boosts.absurdist = emotions.joy * 0.4;
    boosts.ecstaticRebel = emotions.joy * 0.5;
  }

  // Anger → grounding archetypes
  if (emotions.anger > 0.3) {
    boosts.stoicEmperor = emotions.anger * 0.7;
    boosts.brutalist = emotions.anger * 0.5;
    boosts.antifragilist = emotions.anger * 0.4;
  }

  // Fear → containing archetypes
  if (emotions.fear > 0.3) {
    boosts.stoicEmperor = (boosts.stoicEmperor || 0) + emotions.fear * 0.6;
    boosts.cognitiveSage = emotions.fear * 0.5;
    boosts.hopefulRealist = (boosts.hopefulRealist || 0) + emotions.fear * 0.4;
  }

  // Confusion → clarifying archetypes
  if (emotions.confusion > 0.3) {
    boosts.curiousPhysicist = emotions.confusion * 0.6;
    boosts.inventor = emotions.confusion * 0.5;
    boosts.integralPhilosopher = emotions.confusion * 0.4;
  }

  // Curiosity → exploratory archetypes
  if (emotions.curiosity > 0.3) {
    boosts.curiousPhysicist =
      (boosts.curiousPhysicist || 0) + emotions.curiosity * 0.7;
    boosts.psychedelicBard = emotions.curiosity * 0.4;
    boosts.idealistPhilosopher = emotions.curiosity * 0.5;
    boosts.perceptualSkeptic = emotions.curiosity * 0.5;
  }

  // Vulnerability → gentle witnessing
  if (emotions.vulnerability > 0.3) {
    boosts.psycheIntegrator =
      (boosts.psycheIntegrator || 0) + emotions.vulnerability * 0.7;
    boosts.romanticPoet =
      (boosts.romanticPoet || 0) + emotions.vulnerability * 0.5;
    boosts.kingdomTeacher = emotions.vulnerability * 0.4;
  }

  // Frustration → direct archetypes
  if (emotions.frustration > 0.3) {
    boosts.brutalist = (boosts.brutalist || 0) + emotions.frustration * 0.5;
    boosts.trickster = (boosts.trickster || 0) + emotions.frustration * 0.3;
    boosts.antifragilist =
      (boosts.antifragilist || 0) + emotions.frustration * 0.4;
  }

  return boosts;
}

// ============================================================
// COMBINED ANALYSIS — Text + Voice when available
// ============================================================

/**
 * Full emotion analysis combining available signals
 * @param {string} text - The transcribed or typed text
 * @param {Object} voiceEmotions - Emotions from voice analysis (optional)
 * @returns {EmotionResult}
 */
export function combineEmotionSignals(text, voiceEmotions = null) {
  const textEmotions = analyzeTextEmotion(text);

  if (!voiceEmotions) {
    return textEmotions;
  }

  // Combine with voice taking priority (more reliable)
  const combined = {};
  const voiceWeight = 0.7;
  const textWeight = 0.3;

  for (const key of Object.keys(textEmotions)) {
    if (key === "confidence") {
      combined.confidence = Math.max(
        textEmotions.confidence,
        voiceEmotions.confidence || 0,
      );
    } else {
      combined[key] =
        (voiceEmotions[key] || 0) * voiceWeight +
        textEmotions[key] * textWeight;
    }
  }

  return combined;
}

// ============================================================
// EXPORTS
// ============================================================

export default {
  transcribeAudio,
  analyzeTextEmotion,
  emotionToArchetypeBoost,
  combineEmotionSignals,
};
