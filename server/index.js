// FILE ROLE: HTTP front door. Receives every request, routes it to the right
// subsystem, and shapes the reply for the frontend. It dispatches; it doesn't think.
// The import that matters is pneumaRespond: send a message in, get a reply back.
// env vars load via the --env-file=.env flag in the start command (Node 20.6+).

// ------------------------- IMPORTS ---------------------------------
import { randomUUID } from "crypto";
import express from "express";
import multer from "multer";
import cors from "cors";
import { pneumaRespond } from "./pneuma/core/fusion.js";
import convRouter from "./routes/convRoutes.js"; // the 3 /conversations routes, extracted
import { sse } from "./lib/sse.js"; // SSE stream helper (used by /chat)
import mediaRouter from "./routes/mediaRoutes.js"; // /tts, /transcribe
import dreamRouter from "./routes/dreamRoutes.js"; // /dreams, /dreams/trigger, /momentum
import { connectDB } from "./db.js";
import { initializeArchetypeEmbeddings } from "#selection/archetypeSelector.js";
import { initializeArchetypeRAG } from "#retrieval/archetypeRAG.js";
import { runStartupChecks } from "./lib/startupChecks.js";
import {
  transcribeAudio,
  analyzeTextEmotion,
  emotionToArchetypeBoost,
} from "./pneuma/input/emotionDetection.js";
import {
  startSession,
  boostActiveArchetypes,
} from "./pneuma/archetypes/archetypeMomentum.js";
import {
  triggerDreaming,
  triggerDialecticDream,
  triggerBaselineEvolution,
} from "./pneuma/behavior/dreamMode.js";
// ^ Your Pneuma fusion engine + TTS + Voice + Emotion + Dreams

// ------------------------- APP CONFIG -------------------------------
const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors()); // allow frontend → backend communication
app.use(express.json({ limit: "10mb" })); // parse JSON request bodies with larger limit
app.use(express.raw({ type: "audio/*", limit: "25mb" })); // for audio uploads

// Start session (archetype momentum decay)
startSession();
app.use(convRouter); // mount the router — its handlers already carry the /conversations paths
app.use(mediaRouter);
app.use(dreamRouter);

// Throttle for regular dream generation — once per 2 hours of conversation activity.
// KNOWN LIMITATION: this is one global timer shared by everyone. Fine now (single user),
// but with multiple users it bleeds — one user's chat resets the dream clock for all.
// Fix when auth lands: make it per-user (a Map keyed by sessionId), not one global.
let lastRegularDreamTime = 0;
const REGULAR_DREAM_INTERVAL = 2 * 60 * 60 * 1000;

// Tone → which mood light (colored dot) the frontend leaves lit after a reply.
// One table, shared by both the /chat and /voice routes.
const MODE_TO_MOOD_LIGHT = {
  casual: null,
  oracular: "archetype",
  analytic: "reflection",
  intimate: "memory",
  shadow: "synthesis",
  diagnostic: "reflection",
  upgrade: "synthesis",
};

// -------------------------- TEST ROUTE ------------------------------
// Quick test to confirm the backend is alive
app.get("/", (req, res) => {
  res.send("🐲 Pneuma AI backend is running. 🐲");
});

// ═══════════════════════════════════════════════════════════════
// 🐉 NAV STOP 1 — index.js — THE FRONT DOOR
//
// "The front door. Any message hits the POST /chat endpoint. It opens a streaming
//  connection to the browser, so you watch Pneuma type the reply live, in chunks.
//  It packs the request into a backpack (requestMeta) and hands it to the brain,
//  pneumaRespond. No thinking here — catch the message, open the stream, pass the ball."
//
// THE BACKPACK (requestMeta) — one per request, so two users never mix. Holds:
//   • sessionId          — which conversation this message belongs to
//   • currentLanguage    — "en" by default; switches when the user writes another language
//   • currentUser        — filled in if the system recognizes who's talking
//   • diagnosticMode     — flag, flipped by "enter diagnostics"
//   • directMode         — flag, flipped by "drop the quotes"
//   • lastUsedArchetypes — so it doesn't reuse the same archetypes twice in a row
//   • imageData          — the attached photo, if there is one
//
// NEXT → pneumaRespond()  in  fusion.js  (STOP 2)
// ═══════════════════════════════════════════════════════════════
// -------------------------- CHAT ROUTE (SSE STREAMING) -------------
// ROLE: Primary text conversation handler — streams response word-by-word via SSE
// INPUT FROM: POST /chat request from frontend with { message } body
// OUTPUT TO: SSE stream with { type: "chunk"|"done"|"reset"|"error", ... } events
const imageUpload = multer({
  // a multer is used for handling multipart/form-data, primarily for uploading files
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => cb(null, file.mimetype.startsWith("image/")),
});

app.post("/chat", imageUpload.single("image"), async (req, res) => {
  const message = req.body?.message ?? "";
  const clientSessionId = req.body?.sessionId ?? undefined;
  // If the browser didn't send a sessionId, make one. The sessionId labels which
  // user and conversation this request belongs to, so requests stay separate.
  const sessionId = clientSessionId ?? randomUUID();
  const imageData = req.file
    ? {
        base64: req.file.buffer.toString("base64"),
        mediaType: req.file.mimetype,
      }
    : null;

  // requestMeta = the backpack — one object per request that carries all its
  // state down the pipeline. Each request gets its own, so two users' data never mix.
  const requestMeta = {
    sessionId,
    currentLanguage: "en", // default; processLanguage() updates this per message
    currentUser: null, // set by detectKnownUser() when a known user is identified
    diagnosticMode: false, // toggled by "enter diagnostics" / "exit diagnostics" commands
    directMode: false, // toggled by "drop the quotes" / "be yourself" commands
    lastUsedArchetypes: [], // prevents archetype repetition within one response
    imageData, // set when user attaches an image; consumed by llm.js for vision
    // currentLLMContent intentionally left out here — personality.js passes it a
    // different way. See personality.js.
  };

  // AbortController = a cancel switch. Passing ac.signal into the model call lets
  // ac.abort() stop that call partway through.
  const ac = new AbortController();
  // Flips to true once we finish sending. If the connection closes while it's still
  // false, the user actually left mid-answer.
  let responseComplete = false;
  // Fires when the connection drops (browser closed). If we weren't done yet,
  // ac.abort() stops generation so we don't pay for tokens no one will read.
  res.on("close", () => {
    if (!responseComplete) {
      console.log("[Abort] user left — stopping generation");
      ac.abort();
    }
  });
  // Put the abort signal on requestMeta so it rides the chain that already
  // flows (fusion → responseEngine → llm) down to the model call.
  requestMeta.abortSignal = ac.signal;

  // Open the SSE stream. sendEvent pushes one event to the browser.
  const { send: sendEvent } = sse(res);

  try {
    let chunked = false;
    const onChunk = (text) => {
      if (text === "\x00RESET") {
        sendEvent({ type: "reset" });
        chunked = false;
      } else if (text.startsWith("\x00THINK")) {
        // Extended-thinking delta — its own event, and does NOT flip `chunked`
        // (thinking isn't the answer; the single-chunk fallback below still fires
        // if no real answer text ever streams).
        sendEvent({ type: "thinking", text: text.slice("\x00THINK".length) });
      } else {
        chunked = true;
        sendEvent({ type: "chunk", text });
      }
    };

    const { reply, mode, archetypes } = await pneumaRespond(
      message,
      onChunk,
      requestMeta,
    );

    // Momentum: recently-used archetypes trend upward, decay if unused.
    // Was imported but never called — momentum never moved after a real exchange.
    if (archetypes && archetypes.length > 0) {
      boostActiveArchetypes(archetypes);
    }

    // If nothing was streamed (LLM down, guard response, fallback), send the reply as a single chunk using
    if (!chunked && reply) {
      sendEvent({ type: "chunk", text: reply });
    }

    // Send final metadata so frontend knows streaming is complete.
    // sessionId is included so the frontend can store it and send it back next request.
    // mode toggles the colored dot (mood light) that stays lit after the reply. the moodLight reflects the current emotional state.
    sendEvent({
      type: "done",
      moodLight: MODE_TO_MOOD_LIGHT[mode] || null,
      mode,
      sessionId,
    });

    responseComplete = true; // we finished — a later "close" is normal, not a leave
    res.end();

    // Fire-and-forget: run dialectic dream in background (throttled to 30min).
    // Anchored on this exchange so archetypes reckon with the actual answer given,
    // not a generic topic.
    triggerDialecticDream(message, reply).catch((err) =>
      console.error("[Dream] Background dialectic failed:", err.message),
    );

    // Fire-and-forget: regular creative dreams (throttled to 2h)
    if (Date.now() - lastRegularDreamTime > REGULAR_DREAM_INTERVAL) {
      lastRegularDreamTime = Date.now();
      triggerDreaming(1).catch((err) =>
        console.error("[Dream] Background dream failed:", err.message),
      );
    }

    // Fire-and-forget: weekly baseline evolution from vector memory patterns
    triggerBaselineEvolution().catch((err) =>
      console.error("[Dream] Baseline evolution failed:", err.message),
    );
  } catch (error) {
    console.error("[Pneuma] Error processing message:", error.message);
    sendEvent({
      type: "error",
      reply: "Something went sideways. Give me a moment.",
      moodLight: null,
      mode: "error",
    });
    responseComplete = true; // errored, but we did respond — don't treat close as a leave
    res.end();
  }
});

// -------------------------- VOICE INPUT ROUTE -----------------------
// NOTE: Voice route is fully implemented but not yet active in production.
// Requires an OpenAI key for Whisper transcription.
// Architecture is complete — enable when ready, no rewrite needed.
// ROLE: Transcribes audio, detects emotion, then routes to pneumaRespond like /chat
// INPUT FROM: POST /voice request from frontend with raw audio buffer
// OUTPUT TO: transcribeAudio(), analyzeTextEmotion(), pneumaRespond() in fusion.js; returns { reply, transcription, emotions, moodLight, mode, language } to frontend
app.post("/voice", async (req, res) => {
  // Voice body is a raw audio buffer — sessionId comes from a header instead.
  const sessionId = req.headers["x-session-id"] ?? randomUUID();
  const requestMeta = {
    sessionId,
    currentLanguage: "en",
    currentUser: null,
    diagnosticMode: false,
    directMode: false,
    lastUsedArchetypes: [],
    // voiceEmotions/archetypeBoosts get filled in below once transcription/emotion
    // analysis runs — not consumed downstream yet, but no longer silently discarded.
    voiceEmotions: null,
    archetypeBoosts: null,
  };
  try {
    const audioBuffer = req.body;

    if (!audioBuffer || audioBuffer.length === 0) {
      return res.status(400).json({ error: "No audio provided" });
    }

    console.log(`[Voice] Received ${audioBuffer.length} bytes of audio`);

    // 1. Transcribe audio with Whisper
    const transcription = await transcribeAudio(audioBuffer);

    if (!transcription.text) {
      return res.status(400).json({ error: "Could not transcribe audio" });
    }

    console.log(`[Voice] Transcribed: "${transcription.text}"`);

    // 2. Analyze emotion from the transcript (text signal).
    const combinedEmotions = analyzeTextEmotion(transcription.text);

    // 3. Get archetype boosts from emotion
    const archetypeBoosts = emotionToArchetypeBoost(combinedEmotions);

    console.log(
      `[Voice] Emotion detected:`,
      Object.entries(combinedEmotions)
        .filter(([k, v]) => v > 0.3 && k !== "confidence")
        .map(([k, v]) => `${k}: ${v.toFixed(2)}`)
        .join(", ") || "neutral",
    );

    // 4. Send to Pneuma. onChunk is null (this route returns one JSON response,
    // not a stream) — emotion data goes on requestMeta (requestMeta), not the onChunk
    // slot, which is what pneumaRespond's second parameter actually is.
    requestMeta.voiceEmotions = combinedEmotions;
    requestMeta.archetypeBoosts = archetypeBoosts;
    requestMeta.inputType = "voice";
    requestMeta.currentLanguage = transcription.language || "en";

    const { reply, mode, archetypes } = await pneumaRespond(
      transcription.text,
      null, // null because simply put there is no streaming destination for the voice route due to the nature of the HTTP response being a single JSON object, so no chunks can be sent incrementally.
      requestMeta,
    );

    if (archetypes && archetypes.length > 0) {
      boostActiveArchetypes(archetypes);
    }

    res.json({
      reply,
      transcription: transcription.text,
      emotions: combinedEmotions,
      moodLight: MODE_TO_MOOD_LIGHT[mode] || null,
      mode,
      language: transcription.language,
      sessionId,
    });
  } catch (error) {
    console.error("[Voice] Error:", error.message);
    res
      .status(500)
      .json({ error: "Voice processing failed", details: error.message });
  }
});

// -------------------------- DREAMS ROUTE ----------------------------
app.listen(PORT, async () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  // Connect to MongoDB (optional — system works on local JSON if unavailable)
  try {
    await connectDB();
  } catch (err) {
    console.warn(
      `[DB] MongoDB unavailable — falling back to local JSON. (${err.message})`,
    );
  }
  // Initialize Archetype Selector (load embeddings)
  await initializeArchetypeEmbeddings();
  // Initialize Archetype RAG (deep knowledge retrieval)
  await initializeArchetypeRAG();
  
  runStartupChecks();
});
