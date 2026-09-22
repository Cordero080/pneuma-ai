// ROLE: Custom hook that owns all microphone recording logic for voice input.
// Two layers:
//   1. LIVE — browser SpeechRecognition streams interim words into the box as you
//      speak, so you can SEE the transcription happening (Chrome/Edge).
//   2. FINAL — MediaRecorder captures the audio and, on stop, sends it to the
//      server's Whisper endpoint for an accurate final transcript that replaces
//      the live text. If the browser has no SpeechRecognition, you still get the
//      Whisper result on stop (just no live streaming).
// IMPORTED BY: client/src/components/ChatBox.jsx
// REFERENCES: client/src/config/api.js (for API_ENDPOINTS.transcribe)

import { useState, useRef } from "react";
import { API_ENDPOINTS } from "../config/api"; // picks up transcribe URL

// Browser live speech recognition — Chrome/Edge expose it (some behind the
// webkit prefix). Absent in a few browsers; we degrade to Whisper-only.
const SpeechRecognition =
  typeof window !== "undefined"
    ? window.SpeechRecognition || window.webkitSpeechRecognition
    : null;

export function useVoiceInput(onTranscript) {
  // true while the mic is open and recording
  const [isRecording, setIsRecording] = useState(false);

  // useRef instead of useState — we mutate these without triggering a re-render
  const mediaRecorderRef = useRef(null); // holds the MediaRecorder instance
  const chunksRef = useRef([]); // accumulates audio data chunks as they arrive
  const recognitionRef = useRef(null); // live SpeechRecognition instance
  const discardRef = useRef(false); // true = drop any in-flight transcript (user sent)

  async function startRecording() {
    discardRef.current = false; // fresh recording — accept results again
    // ask the browser for mic access — returns a MediaStream
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    // MediaRecorder wraps the stream and handles encoding (for the Whisper pass)
    const mediaRecorder = new MediaRecorder(stream);
    mediaRecorderRef.current = mediaRecorder;
    chunksRef.current = []; // clear any leftover chunks from a previous recording

    // fires repeatedly while recording — each event carries a small audio chunk
    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunksRef.current.push(e.data);
    };
    // fires when .stop() is called — send audio to Whisper for the accurate final
    mediaRecorder.onstop = async () => {
      // release the mic track so the browser stops showing the recording indicator
      stream.getTracks().forEach((t) => t.stop());
      // combine all chunks into one audio blob (audio/webm is MediaRecorder output)
      const blob = new Blob(chunksRef.current, { type: "audio/webm" });
      chunksRef.current = []; // clean up

      // User already hit send — drop this result: don't refill the (now-cleared)
      // box, and don't waste a Whisper call on text they already sent.
      if (discardRef.current) return;

      try {
        const res = await fetch(API_ENDPOINTS.transcribe, {
          method: "POST",
          headers: { "Content-Type": "audio/webm" },
          body: blob,
        });
        const data = await res.json();
        // Whisper is more accurate than the live browser transcript — replace the
        // streamed interim text with Whisper's final result on stop.
        if (data.text) onTranscript(data.text);
      } catch (err) {
        console.error("[Voice] Transcription choked", err);
      }
    };

    // LIVE STREAMING: SpeechRecognition emits interim text as you speak, so words
    // appear in the input in real time. Whisper still finalizes on stop.
    if (SpeechRecognition) {
      const recognition = new SpeechRecognition();
      recognition.continuous = true; // keep listening across pauses
      recognition.interimResults = true; // emit partial words, not just finals
      recognition.lang = "en-US";
      recognition.onresult = (event) => {
        if (discardRef.current) return; // sent — ignore late live results too
        // Rebuild the whole transcript so far (settled finals + current interim)
        let transcript = "";
        for (let i = 0; i < event.results.length; i++) {
          transcript += event.results[i][0].transcript;
        }
        onTranscript(transcript); // stream it straight into the input box
      };
      recognition.onerror = (e) =>
        console.warn("[Voice] live recognition error:", e.error);
      recognitionRef.current = recognition;
      try {
        recognition.start();
      } catch {
        // already started / not permitted — ignore; Whisper still runs on stop
      }
    }

    mediaRecorder.start();
    setIsRecording(true);
  }

  function stopRecording() {
    // stop the live recognizer, then the recorder (recorder.onstop runs Whisper)
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    mediaRecorderRef.current?.stop();
    setIsRecording(false); // update UI immediately so the button feels responsive
  }

  // Called when the user hits SEND: stop everything AND discard any pending
  // transcript so it can't re-appear in the box they just cleared. Also resets
  // the mic icon (isRecording -> false).
  function discardVoice() {
    discardRef.current = true; // onstop / onresult will now bail instead of refilling
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    recognitionRef.current = null;
    try {
      mediaRecorderRef.current?.stop();
    } catch {
      /* ignore */
    }
    setIsRecording(false);
  }

  // ChatBox destructures these values from the hook
  return { isRecording, startRecording, stopRecording, discardVoice };
}
