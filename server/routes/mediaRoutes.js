// mediaRoutes.js — audio endpoints: text-to-speech (/tts) and transcription (/transcribe).
import express from "express";
import { textToSpeech } from "../pneuma/services/tts.js";
import { transcribeAudio } from "../pneuma/input/emotionDetection.js";

const router = express.Router();

// POST /tts — { text } → audio/mpeg buffer
router.post("/tts", async (req, res) => {
  try {
    const { text } = req.body;
    if (!text) return res.status(400).json({ error: "No text provided" });
    const audio = await textToSpeech(text);
    if (!audio) return res.status(500).json({ error: "TTS generation failed" });
    res.set({ "Content-Type": "audio/mpeg", "Content-Length": audio.length });
    res.send(audio);
  } catch (error) {
    console.error("[TTS] Error:", error.message);
    res.status(500).json({ error: "TTS failed" });
  }
});

// POST /transcribe — raw audio buffer → { text, language }
router.post("/transcribe", async (req, res) => {
  try {
    const audioBuffer = req.body;
    if (!audioBuffer || audioBuffer.length === 0)
      return res.status(400).json({ error: "No audio provided" });
    const result = await transcribeAudio(audioBuffer);
    if (!result.text)
      return res.status(400).json({ error: "Could not transcribe audio" });
    res.json({ text: result.text, language: result.language });
  } catch (error) {
    console.error("[Transcribe] Error:", error.message);
    res.status(500).json({ error: "Transcription failed" });
  }
});

export default router;
