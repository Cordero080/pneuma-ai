import "./ConsciousnessIndicator.css";

// MOOD LIGHTS — the 4 colored dots above the chat.
// After a reply, the server's modeToMoodLight table picks ONE to leave lit, based on tone.
// `tones` mirrors that table (server/index.js) — if you change one, change the other.
const MOOD_LIGHTS = [
  { id: "memory", color: "#00f0ff", tones: "intimate" },
  { id: "archetype", color: "#c084fc", tones: "oracular" },
  { id: "reflection", color: "#ff44dd", tones: "analytic / diagnostic" },
  { id: "synthesis", color: "#22ffaa", tones: "shadow / upgrade" },
];

function ConsciousnessIndicator({
  activeMoodLight = null,
  isProcessing = false,
}) {
  return (
    <div
      className={`consciousness-indicator ${isProcessing ? "processing" : ""}`}
    >
      <div className="mood-lights-row">
        {MOOD_LIGHTS.map((moodLight) => (
          // slot = bigger hover area + holds the hover label (data-label is read by CSS)
          <div
            key={moodLight.id}
            className="mood-light-slot"
            data-label={`${moodLight.id} · ${moodLight.tones} tone`}
            aria-label={`${moodLight.id} mood light: ${moodLight.tones} tone`}
            style={{ "--mood-light-color": moodLight.color }}
          >
            <div
              className={`mood-light ${activeMoodLight === moodLight.id ? "active" : ""}`}
            />
          </div>
        ))}
      </div>
      {isProcessing && (
        <div className="processing-bar">
          <div className="processing-fill"></div>
        </div>
      )}
    </div>
  );
}

export default ConsciousnessIndicator;
