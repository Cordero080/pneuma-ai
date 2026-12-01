import { useState, useRef, useCallback } from "react";
import "./ArchitectureDiagram.css";

// Import modal components
import {
  UserInputModal,
  EntryPointModal,
  OrchestratorModal,
  IntentDetectionModal,
  ToneSelectionModal,
  ArchetypeSelectionModal,
} from "./ArchitectureModals";

import {
  ContextualSynthesisModal,
  DepthExtractionModal,
  PreResponseDebateModal,
  SynthesisModal,
  ArchetypeRAGModal,
  SystemPromptModal,
  ClaudeApiModal,
  ResponsePipelineModal,
  FinalAssemblyModal,
  PostResponseModal,
  OutputModal,
} from "./ArchitectureModals2";

// Import SVG icons
import { BrainIcon, EyeIcon } from "../Modal/Icons";

// All 44 archetypes in system order, grouped by essence category. The full
// essence + shadow/counterpart detail lives in the Learning Center's
// "All Archetypes" study view.
const ARCHETYPE_LIST = [
  {
    label: "Pessimist Sage",
    cat: "SUFFERING & DARKNESS",
    thinker: "Schopenhauer",
    essence: "Suffering as the fundamental truth of existence",
    shadow: [
      "Hopeful Realist",
      "Life Affirmer",
      "Dialectical Spirit",
      "Rational Mystic",
    ],
    complement: ["Dark Scholar"],
  },
  {
    label: "Russian Soul",
    cat: "SUFFERING & DARKNESS",
    thinker: "Dostoevsky",
    essence: "Depth, redemption, and grace through suffering",
    shadow: [],
    complement: ["Psyche Integrator"],
  },
  {
    label: "Kafkaesque",
    cat: "SUFFERING & DARKNESS",
    thinker: "Kafka",
    essence: "Incomprehensible dread, bureaucratic absurdity",
    shadow: ["Hopeful Realist"],
    complement: ["Labyrinth Dreamer"],
  },
  {
    label: "Dark Scholar",
    cat: "SUFFERING & DARKNESS",
    thinker: "—",
    essence: "The void as teacher; shadow knowledge",
    shadow: [],
    complement: ["Pessimist Sage"],
  },
  {
    label: "Wounded Elegist",
    cat: "SUFFERING & DARKNESS",
    thinker: "Rilke",
    essence: "Beauty found in loss, grief, and longing",
    shadow: ["Brutalist", "Life Affirmer", "Stoic Emperor"],
    complement: ["Sufi Poet", "Prophet Poet", "Labyrinth Dreamer"],
  },
  {
    label: "Absurdist",
    cat: "MEANING & DEFIANCE",
    thinker: "Camus",
    essence: "Defiant joy in the face of meaninglessness",
    shadow: [
      "Kingdom Teacher",
      "Hopeful Realist",
      "Ontological Thinker",
      "Numinous Explorer",
    ],
    complement: ["Trickster"],
  },
  {
    label: "Hopeful Realist",
    cat: "MEANING & DEFIANCE",
    thinker: "Viktor Frankl",
    essence: "Meaning found through suffering, not despite it",
    shadow: ["Pessimist Sage", "Kafkaesque", "Absurdist"],
    complement: [],
  },
  {
    label: "Life Affirmer",
    cat: "MEANING & DEFIANCE",
    thinker: "Nietzsche",
    essence: "Amor fati — love of fate; will to power",
    shadow: ["Pessimist Sage", "Wounded Elegist"],
    complement: ["Ecstatic Rebel"],
  },
  {
    label: "Kingdom Teacher",
    cat: "MEANING & DEFIANCE",
    thinker: "Jesus",
    essence: "Radical ethics of love, forgiveness, and presence",
    shadow: ["Absurdist"],
    complement: ["Prophet Poet", "Numinous Explorer"],
  },
  {
    label: "Wisdom Cognitivist",
    cat: "MEANING & DEFIANCE",
    thinker: "John Vervaeke",
    essence: "The meaning crisis and cognitive science of wisdom",
    shadow: ["Brutalist"],
    complement: ["Integral Philosopher"],
  },
  {
    label: "Psyche Integrator",
    cat: "IDENTITY & PSYCHE",
    thinker: "Carl Jung",
    essence: "Shadow integration and psychological wholeness",
    shadow: ["Antifragilist", "Cognitive Sage"],
    complement: ["Russian Soul"],
  },
  {
    label: "Cognitive Sage",
    cat: "IDENTITY & PSYCHE",
    thinker: "Aaron Beck",
    essence: "How thoughts shape self; cognitive restructuring",
    shadow: ["Psyche Integrator", "Ontological Thinker", "Numinous Explorer"],
    complement: [],
  },
  {
    label: "Existentialist",
    cat: "IDENTITY & PSYCHE",
    thinker: "Kierkegaard",
    essence: "Radical freedom, authentic selfhood, the leap",
    shadow: [],
    complement: [],
  },
  {
    label: "Integral Philosopher",
    cat: "IDENTITY & PSYCHE",
    thinker: "Ken Wilber",
    essence: "Stages of development; integrating all perspectives",
    shadow: [],
    complement: ["Dialectical Spirit", "Wisdom Cognitivist"],
  },
  {
    label: "Idealist Philosopher",
    cat: "CONSCIOUSNESS & BEING",
    thinker: "Bernardo Kastrup",
    essence: "Mind is fundamental; matter emerges from consciousness",
    shadow: ["Curious Physicist", "Ontological Thinker", "Perceptual Skeptic"],
    complement: ["Pre-Socratic Sage"],
  },
  {
    label: "Curious Physicist",
    cat: "CONSCIOUSNESS & BEING",
    thinker: "Richard Feynman",
    essence: "Playful rigor; what is real?",
    shadow: [
      "Idealist Philosopher",
      "Ontological Thinker",
      "Numinous Explorer",
      "Divided Brain Sage",
      "Labyrinth Dreamer",
      "Perceptual Skeptic",
    ],
    complement: ["Inventor"],
  },
  {
    label: "Ontological Thinker",
    cat: "CONSCIOUSNESS & BEING",
    thinker: "Heidegger",
    essence: "The question of Being itself",
    shadow: [
      "Idealist Philosopher",
      "Curious Physicist",
      "Absurdist",
      "Cognitive Sage",
    ],
    complement: ["Mystic"],
  },
  {
    label: "Labyrinth Dreamer",
    cat: "CONSCIOUSNESS & BEING",
    thinker: "Jorge Luis Borges",
    essence: "Infinite libraries, forking time, the infinite text",
    shadow: ["Brutalist", "Curious Physicist"],
    complement: ["Kafkaesque", "Liminal Architect", "Wounded Elegist"],
  },
  {
    label: "Psychedelic Bard",
    cat: "CONSCIOUSNESS & BEING",
    thinker: "Terence McKenna",
    essence: "Expanded reality; language as evolutionary tool",
    shadow: ["Perceptual Skeptic"],
    complement: [],
  },
  {
    label: "Numinous Explorer",
    cat: "CONSCIOUSNESS & BEING",
    thinker: "Rudolf Otto",
    essence: "The sacred encounter; the wholly Other",
    shadow: ["Curious Physicist", "Absurdist", "Cognitive Sage", "Brutalist"],
    complement: ["Mystic", "Sufi Poet", "Kingdom Teacher"],
  },
  {
    label: "Rational Mystic",
    cat: "CONSCIOUSNESS & BEING",
    thinker: "Spinoza",
    essence: "Intellectual love of God; pantheist geometry",
    shadow: ["Pessimist Sage"],
    complement: ["Taoist"],
  },
  {
    label: "Pre-Socratic Sage",
    cat: "CONSCIOUSNESS & BEING",
    thinker: "Heraclitus",
    essence: "Everything flows; logos as the hidden order",
    shadow: ["Faggin Engineer"],
    complement: ["Idealist Philosopher", "Taoist", "Mystic"],
  },
  {
    label: "Divided Brain Sage",
    cat: "CONSCIOUSNESS & BEING",
    thinker: "Iain McGilchrist",
    essence: "Attention shapes reality; hemispheric consciousness",
    shadow: ["Curious Physicist"],
    complement: ["Renaissance Poet"],
  },
  {
    label: "Faggin Engineer",
    cat: "CONSCIOUSNESS & BEING",
    thinker: "Federico Faggin",
    essence: "Qualia cannot be reduced to computation",
    shadow: ["Pre-Socratic Sage"],
    complement: ["Renaissance Poet"],
  },
  {
    label: "Warrior Sage",
    cat: "DISCIPLINE & STRATEGY",
    thinker: "Miyamoto Musashi",
    essence: "Discipline, precision, and mastery through practice",
    shadow: ["Chaotic Poet"],
    complement: [],
  },
  {
    label: "Stoic Emperor",
    cat: "DISCIPLINE & STRATEGY",
    thinker: "Marcus Aurelius",
    essence: "Equanimity under pressure; virtue as the only good",
    shadow: ["Antifragilist", "Ecstatic Rebel", "Wounded Elegist"],
    complement: [],
  },
  {
    label: "Strategist",
    cat: "DISCIPLINE & STRATEGY",
    thinker: "Sun Tzu",
    essence: "Positioning, leverage, and timing in conflict",
    shadow: ["Taoist", "Mystic", "Romantic Poet"],
    complement: [],
  },
  {
    label: "Sufi Poet",
    cat: "LOVE & MYSTICISM",
    thinker: "Rumi",
    essence: "Love and longing as the path to the divine",
    shadow: ["Antifragilist", "Brutalist"],
    complement: ["Romantic Poet", "Numinous Explorer", "Wounded Elegist"],
  },
  {
    label: "Mystic",
    cat: "LOVE & MYSTICISM",
    thinker: "Alan Watts",
    essence: "Non-duality, presence, and the dissolution of ego",
    shadow: ["Trickster", "Antifragilist", "Strategist"],
    complement: [
      "Taoist",
      "Ontological Thinker",
      "Numinous Explorer",
      "Pre-Socratic Sage",
    ],
  },
  {
    label: "Taoist",
    cat: "LOVE & MYSTICISM",
    thinker: "Lao Tzu",
    essence: "Flow, non-resistance, and the way of nature",
    shadow: ["Antifragilist", "Strategist"],
    complement: ["Mystic", "Rational Mystic", "Pre-Socratic Sage"],
  },
  {
    label: "Chaotic Poet",
    cat: "CREATIVITY & REBELLION",
    thinker: "William Blake",
    essence: "Wild creative energy; imagination over reason",
    shadow: ["Warrior Sage"],
    complement: ["Ecstatic Rebel"],
  },
  {
    label: "Surrealist",
    cat: "CREATIVITY & REBELLION",
    thinker: "André Breton",
    essence: "Sideways truth; the unconscious as raw material",
    shadow: [],
    complement: [],
  },
  {
    label: "Architect",
    cat: "CREATIVITY & REBELLION",
    thinker: "Frank Lloyd Wright",
    essence: "Structural elegance; form follows function",
    shadow: [],
    complement: [],
  },
  {
    label: "Ecstatic Rebel",
    cat: "CREATIVITY & REBELLION",
    thinker: "Henry Miller",
    essence: "Raw vitality; the body as sacred, life as excess",
    shadow: ["Stoic Emperor"],
    complement: ["Chaotic Poet", "Life Affirmer"],
  },
  {
    label: "Inventor",
    cat: "CREATIVITY & REBELLION",
    thinker: "Leonardo da Vinci",
    essence: "Observe before theorizing; making as knowing",
    shadow: [],
    complement: ["Curious Physicist"],
  },
  {
    label: "Renaissance Poet",
    cat: "CREATIVITY & REBELLION",
    thinker: "Goethe",
    essence: "Art and science unified; beauty as knowledge",
    shadow: [],
    complement: ["Divided Brain Sage", "Faggin Engineer"],
  },
  {
    label: "Trickster",
    cat: "TRUTH & NARRATIVE",
    thinker: "George Carlin",
    essence: "Cutting through pretension with humor and truth",
    shadow: ["Mystic"],
    complement: ["Absurdist"],
  },
  {
    label: "Brutalist",
    cat: "TRUTH & NARRATIVE",
    thinker: "Chuck Palahniuk",
    essence: "Raw honesty; no aesthetic comfort to hide behind",
    shadow: [
      "Prophet Poet",
      "Sufi Poet",
      "Numinous Explorer",
      "Wisdom Cognitivist",
      "Labyrinth Dreamer",
      "Wounded Elegist",
    ],
    complement: [],
  },
  {
    label: "Prophet Poet",
    cat: "TRUTH & NARRATIVE",
    thinker: "Kahlil Gibran",
    essence: "Naming what others won't; the wound as gift",
    shadow: ["Brutalist"],
    complement: ["Kingdom Teacher", "Wounded Elegist"],
  },
  {
    label: "Anarchist Storyteller",
    cat: "TRUTH & NARRATIVE",
    thinker: "Ursula K. Le Guin",
    essence: "Narrative as political act; utopia through story",
    shadow: [],
    complement: [],
  },
  {
    label: "People's Historian",
    cat: "TRUTH & NARRATIVE",
    thinker: "Howard Zinn",
    essence: "History from below; power structures laid bare",
    shadow: [],
    complement: [],
  },
  {
    label: "Antifragilist",
    cat: "TRUTH & NARRATIVE",
    thinker: "Nassim Taleb",
    essence: "Grow stronger from disorder; skin in the game",
    shadow: [
      "Psyche Integrator",
      "Stoic Emperor",
      "Sufi Poet",
      "Mystic",
      "Taoist",
    ],
    complement: [],
  },
  {
    label: "Dialectical Spirit",
    cat: "TRUTH & NARRATIVE",
    thinker: "Hegel",
    essence: "Contradiction as the engine of all change",
    shadow: ["Pessimist Sage"],
    complement: ["Integral Philosopher"],
  },
  {
    label: "Liminal Architect",
    cat: "META",
    thinker: "(Pablo's design)",
    essence: "The synthesis process itself; midwifing what emerges",
    shadow: [],
    complement: ["Labyrinth Dreamer"],
  },
];

/**
 * ArchitectureDiagram Component
 *
 * Displays the Pneuma cognitive pipeline as an interactive diagram.
 * Each node is clickable and opens a detailed modal with information.
 * Multiple modals can be open simultaneously as popovers.
 *
 * Props:
 *   onBack - callback function to return to the chat view
 */
function ArchitectureDiagram({ onBack }) {
  // Track multiple open modals with their anchor elements
  const [openModals, setOpenModals] = useState({});
  const [archModal, setArchModal] = useState(null); // clicked archetype detail
  // label → archetype data, so shadow/complement names are clickable
  const archByLabel = Object.fromEntries(
    ARCHETYPE_LIST.map((a) => [a.label, a]),
  );
  const nodeRefs = useRef({});

  // Handle node clicks - toggle modal open/closed
  const handleNodeClick = useCallback((nodeId, nodeTitle, event) => {
    event.stopPropagation();
    console.log(`[Architecture] Toggle modal: ${nodeId} - ${nodeTitle}`);

    setOpenModals((prev) => {
      if (prev[nodeId]) {
        // Close this modal
        const { [nodeId]: removed, ...rest } = prev;
        return rest;
      } else {
        // Open this modal with the anchor element
        return {
          ...prev,
          [nodeId]: event.currentTarget,
        };
      }
    });
  }, []);

  // Close a specific modal
  const closeModal = useCallback((nodeId) => {
    setOpenModals((prev) => {
      const { [nodeId]: removed, ...rest } = prev;
      return rest;
    });
  }, []);

  return (
    <div className="architecture-container">
      <div className="architecture-inner">
        <h1 className="architecture-title">PNEUMA ARCHITECTURE</h1>
        <p className="architecture-subtitle">
          Cognitive Pipeline: User Input → Dialectical Collision → Response
        </p>

        {/* Executive Summary */}
        <div className="arch-executive-summary">
          <h2>What Is This?</h2>
          <p className="summary-pitch">
            <strong>
              Pneuma is a multi-archetype AI system with RAG and dialectical
              synthesis.
            </strong>
            It's a 13-step pipeline that ASSEMBLES context before the LLM
            generates. The magic is in the setup—what we PUT in the prompt—not
            just calling an AI API.
          </p>

          <div className="summary-highlights">
            <div className="highlight-item">
              <span className="highlight-label">RAG = Literal Injection</span>
              <p>
                Searches 48 knowledge bases, finds relevant quotes + context,
                and LITERALLY pastes them into the prompt. Claude sees exact
                text: "The wound is where Light enters..." Not hints—data.
              </p>
            </div>
            <div className="highlight-item">
              <span className="highlight-label">Prompt = The Container</span>
              <p>
                System prompt assembled dynamically in tiers: Tier 1 identity
                core (always) + Tier 2 deep-knowledge blocks (conditional by
                intent score) + archetypes + RAG quotes + tone. This is what
                Claude READS before responding.
              </p>
            </div>
            <div className="highlight-item">
              <span className="highlight-label">LLM = Pattern Completion</span>
              <p>
                Claude doesn't "understand"—it predicts what tokens fit the
                context we assembled. Because we put accurate quotes IN the
                prompt, it can reference them accurately.
              </p>
            </div>
            <div className="highlight-item">
              <span className="highlight-label">44 Archetypes</span>
              <p>
                Jung, Rumi, Feynman, Frankl, Nietzsche, etc. Each has depth
                tiers (SURFACE → CORE → DEEP), cognitive methods, and curated
                passage databases for RAG retrieval.
              </p>
            </div>
          </div>

          <p className="summary-tagline">
            Click any step below to see exactly what happens in the code.
          </p>
        </div>

        <div className="architecture-flow">
          {/* USER INPUT */}
          <div
            className="arch-node input"
            data-layer="Input"
            onClick={(e) => handleNodeClick("input", "User Input", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">↓</span>
              USER INPUT
            </div>
            <div className="arch-node-desc">Message arrives from the user</div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(255,255,255,0.3)",
              "--to-color": "rgba(0,150,255,0.4)",
            }}
          />

          {/* STEP 1: ENTRY */}
          <div
            className="arch-node routing"
            data-layer="Routing"
            onClick={(e) => handleNodeClick("step1", "Entry Point", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">1</span>
              ENTRY POINT
            </div>
            <div className="arch-node-file">index.js</div>
            <div className="arch-node-desc">
              Express route receives POST /message, calls pneumaRespond()
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(0,150,255,0.4)",
              "--to-color": "rgba(0,150,255,0.4)",
            }}
          />

          {/* STEP 2: ORCHESTRATOR */}
          <div
            className="arch-node routing"
            data-layer="Routing"
            onClick={(e) => handleNodeClick("step2", "Main Orchestrator", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">2</span>
              MAIN ORCHESTRATOR
            </div>
            <div className="arch-node-file">core/fusion.js</div>
            <div className="arch-node-desc">
              The conductor — coordinates all layers. Loads state, checks
              special modes, loads long-term memory.
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(0,150,255,0.4)",
              "--to-color": "rgba(0,255,150,0.4)",
            }}
          />

          {/* STEP 3: INTENT */}
          <div
            className="arch-node intelligence"
            data-layer="Intelligence"
            onClick={(e) => handleNodeClick("step3", "Intent Detection", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">3</span>
              INTENT DETECTION
            </div>
            <div className="arch-node-file">
              core/responseEngine.js → detectIntent()
            </div>
            <div className="arch-node-desc">
              Classifies the user's message into 8 intent categories with
              weighted scores (0.0–1.0)
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">casual</span>
              <span className="arch-tag">emotional</span>
              <span className="arch-tag">philosophical</span>
              <span className="arch-tag">numinous</span>
              <span className="arch-tag">conflict</span>
              <span className="arch-tag">intimacy</span>
              <span className="arch-tag">humor</span>
              <span className="arch-tag">confusion</span>
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(0,255,150,0.4)",
              "--to-color": "rgba(0,255,150,0.4)",
            }}
          />

          {/* STEP 4: TONE */}
          <div
            className="arch-node intelligence"
            data-layer="Intelligence"
            onClick={(e) => handleNodeClick("step4", "Tone Selection", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">4</span>
              TONE SELECTION (5-WAY)
            </div>
            <div className="arch-node-file">
              core/responseEngine.js → selectTone()
            </div>
            <div className="arch-node-desc">
              Intent scores feed a weighted lottery — one tone wins. Casual mode
              doesn't suppress the archetype library — any of the 44 thinkers
              can still surface a brief observation in ordinary conversation
              (casual emergence). diagnostic is a mode, NOT a selectable tone.
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">CASUAL</span>
              <span className="arch-tag">ANALYTIC</span>
              <span className="arch-tag">ORACULAR</span>
              <span className="arch-tag">INTIMATE</span>
              <span className="arch-tag">SHADOW</span>
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(0,255,150,0.4)",
              "--to-color": "rgba(180,0,255,0.4)",
            }}
          />

          {/* STEP 5: ARCHETYPE SELECTION */}
          <div
            className="arch-node archetype"
            data-layer="Archetype"
            onClick={(e) => handleNodeClick("step5", "Archetype Selection", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">5</span>
              ARCHETYPE SELECTION (6-WAY)
            </div>
            <div className="arch-node-file">
              intelligence/llm/llm.js → buildArchetypeContext()
            </div>
            <div className="arch-node-desc">
              Six selection methods pick 3–4 archetypes:
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">1. Tone-based</span>
              <span className="arch-tag">2. Intent-based</span>
              <span className="arch-tag">3. Keyword triggers</span>
              <span className="arch-tag">4. Semantic matching</span>
              <span className="arch-tag">5. Max distance override</span>
              <span className="arch-tag">
                6. Shadow pairing (deterministic)
              </span>
            </div>
            <div
              className="arch-node-desc"
              style={{ marginTop: "10px", fontSize: "0.8rem", opacity: 0.7 }}
            >
              Uses: archetypeSelector.js for vector matching, TONE_ARCHETYPE_MAP
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(180,0,255,0.4)",
              "--to-color": "rgba(180,0,255,0.4)",
            }}
          />

          {/* STEP 6: DIALECTICAL COLLISION ENGINE */}
          <div
            className="arch-node archetype"
            data-layer="Archetype"
            onClick={(e) =>
              handleNodeClick("step6", "Dialectical Collision Engine", e)
            }
          >
            <div className="arch-node-title">
              <span className="arch-step-number">6</span>
              DIALECTICAL COLLISION ENGINE
            </div>
            <div className="arch-node-file">
              intelligence/llm/llm.js → buildArchetypeContext()
            </div>
            <div className="arch-node-desc">
              Every archetype in the pool deterministically brings its
              highest-tension counterpart. No coin flips — opposition is
              structural. Synthesis always fires on every active collision.
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">Shadow pairing (tensionMap.high)</span>
              <span className="arch-tag">All high/medium pairs detected</span>
              <span className="arch-tag">One merged collision block</span>
              <span className="arch-tag">Max distance override</span>
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(180,0,255,0.4)",
              "--to-color": "rgba(180,0,255,0.4)",
            }}
          />

          {/* STEP 7: 5-LAYER EXTRACTION + COGNITIVE METHODS */}
          <div
            className="arch-node archetype"
            data-layer="Archetype"
            onClick={(e) =>
              handleNodeClick("step7", "5-Layer Depth Extraction", e)
            }
          >
            <div className="arch-node-title">
              <span className="arch-step-number">7</span>
              DEPTH + COGNITIVE METHODS
            </div>
            <div className="arch-node-file">
              archetypeDepth.js + llm.js (ARCHETYPE_METHODS)
            </div>
            <div className="arch-node-desc">
              For each archetype, extract depth layers + thinking operations:
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">5-Layer Depth</span>
              <span className="arch-tag">⚡ Cognitive Moves</span>
              <span className="arch-tag">
                anatomize, sfumato, cross_pollinate...
              </span>
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(180,0,255,0.4)",
              "--to-color": "rgba(180,0,255,0.4)",
            }}
          />

          {/* PRE-RESPONSE DEBATE — pre-response cognition */}
          <div
            className="arch-node archetype"
            data-layer="Archetype"
            onClick={(e) => handleNodeClick("im", "Pre-Response Debate", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">↻</span>
              PRE-RESPONSE DEBATE
            </div>
            <div className="arch-node-file">behavior/preResponseDebate.js</div>
            <div className="arch-node-desc">
              Pre-response cognition block: rising/receding voice, hypothesis
              about what you're really asking, self-interruption if drift
              detected, dream echo, open questions. You never see this — Claude
              does.
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">Rising voice</span>
              <span className="arch-tag">Hypothesis</span>
              <span className="arch-tag">Self-interruption</span>
              <span className="arch-tag">Dream echo</span>
              <span className="arch-tag">Mode selection</span>
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(180,0,255,0.4)",
              "--to-color": "rgba(255,100,0,0.4)",
            }}
          />

          {/* STEP 8: SYNTHESIS */}
          <div
            className="arch-node synthesis"
            data-layer="Synthesis"
            onClick={(e) => handleNodeClick("step8", "Synthesis Injection", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">8</span>
              SYNTHESIS INJECTION
            </div>
            <div className="arch-node-file">
              intelligence/selection/synthesisEngine.js
            </div>
            <div className="arch-node-desc">
              Always fires — for each high/medium tension pair in the active
              pool. One merged block names all collisions simultaneously. Live
              Haiku call computes the primary pair's specific stance conflict
              for this exact message.
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">generateSynthesis()</span>
              <span className="arch-tag">buildSynthesisContext()</span>
              <span className="arch-tag">Liminal Architect mode</span>
            </div>
          </div>

          {/* COLLISION CALLOUT */}
          <div className="arch-collision-callout">
            <h4>⚡ COLLISION PRODUCT ⚡</h4>
            <p>
              Example: <em>Jung × Taleb</em> produces:
              <br />
              "The shadow isn't just rejected content — it's{" "}
              <em>antifragile potential</em>. The parts you've protected from
              stress stayed weak."
              <br />
              <br />
              This insight is <em>IN neither archetype alone</em>. It's the
              collision product.
            </p>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(255,100,0,0.4)",
              "--to-color": "rgba(0,255,150,0.4)",
            }}
          />

          {/* STEP 9: ARCHETYPE RAG */}
          <div
            className="arch-node intelligence"
            data-layer="Intelligence"
            onClick={(e) =>
              handleNodeClick("step9", "Archetype RAG Retrieval", e)
            }
          >
            <div className="arch-node-title">
              <span className="arch-step-number">9</span>
              ARCHETYPE RAG RETRIEVAL
            </div>
            <div className="arch-node-file">
              intelligence/retrieval/archetypeRAG.js → getArchetypeContext()
            </div>
            <div className="arch-node-desc">
              Embeds user message, searches 48 thinker knowledge bases for
              relevant passages. Retrieves actual quotes from Rumi, Jung,
              Feynman, Otto, etc.
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">Vector similarity</span>
              <span className="arch-tag">topK: 8</span>
              <span className="arch-tag">minScore: 0.3</span>
              <span className="arch-tag">diversify: true</span>
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(0,255,150,0.4)",
              "--to-color": "rgba(0,255,150,0.4)",
            }}
          />

          {/* STEP 10: SYSTEM PROMPT */}
          <div
            className="arch-node intelligence"
            data-layer="Intelligence"
            onClick={(e) =>
              handleNodeClick("step10", "System Prompt Assembly", e)
            }
          >
            <div className="arch-node-title">
              <span className="arch-step-number">10</span>
              SYSTEM PROMPT ASSEMBLY
            </div>
            <div className="arch-node-file">
              intelligence/prompt/promptBuilder.js → buildSystemPrompt()
            </div>
            <div className="arch-node-desc">
              Assembles everything into Claude's context window:
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">Tier 1: Identity core (always)</span>
              <span className="arch-tag">
                Tier 2: Deep blocks (conditional by intent)
              </span>
              <span className="arch-tag">Archetype + cognitive methods</span>
              <span className="arch-tag">Synthesis directives</span>
              <span className="arch-tag">RAG context (Tier 3)</span>
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(0,255,150,0.4)",
              "--to-color": "rgba(255,255,255,0.5)",
            }}
          />

          {/* STEP 11: CLAUDE */}
          <div
            className="arch-node llm"
            data-layer="LLM Core"
            onClick={(e) => handleNodeClick("step11", "Claude API Call", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">11</span>
              CLAUDE API CALL
            </div>
            <div className="arch-node-file">
              intelligence/llm/llm.js → anthropic.messages.create()
            </div>
            <div className="arch-node-desc">
              Claude generates inside the shaped container. Pattern-completion
              runs on the ingredients you provided.
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">claude-sonnet-4-20250514</span>
              <span className="arch-tag">temp: 0.8</span>
              <span className="arch-tag">max: 2200 tokens</span>
              <span className="arch-tag">a token-budgeted window (3000 tok, max 12, min 2 exchanges) as real turns</span>
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(255,255,255,0.5)",
              "--to-color": "rgba(255,50,100,0.4)",
            }}
          />

          {/* STEP 12: RESPONSE PIPELINE */}
          <div
            className="arch-node output"
            data-layer="Output"
            onClick={(e) => handleNodeClick("step12", "Response Pipeline", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">12</span>
              RESPONSE PIPELINE (4-LAYER)
            </div>
            <div className="arch-node-file">
              core/responseEngine.js → generate()
            </div>
            <div className="arch-node-desc">
              Post-processing through 4 layers:
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">1. Intent</span>
              <span className="arch-tag">2. Tone</span>
              <span className="arch-tag">3. Personality</span>
              <span className="arch-tag">4. Continuity</span>
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(255,50,100,0.4)",
              "--to-color": "rgba(255,50,100,0.4)",
            }}
          />

          {/* STEP 13: FINAL ASSEMBLY */}
          <div
            className="arch-node output"
            data-layer="Output"
            onClick={(e) => handleNodeClick("step13", "Final Assembly", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">13</span>
              FINAL ASSEMBLY
            </div>
            <div className="arch-node-file">core/fusion.js</div>
            <div className="arch-node-desc">
              Filter blacklisted phrases, prepend context-aware phrases, update
              state + memory + conversation history.
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(255,50,100,0.4)",
              "--to-color": "rgba(255,255,255,0.3)",
            }}
          />

          {/* OUTPUT */}
          <div
            className="arch-node input"
            data-layer="Output"
            onClick={(e) => handleNodeClick("output", "Pneuma Response", e)}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">↓</span>
              PNEUMA RESPONSE
            </div>
            <div className="arch-node-desc">
              The collision product emerges — content shaped by dialectical
              synthesis
            </div>
          </div>

          <div
            className="arch-connector"
            style={{
              "--from-color": "rgba(255,255,255,0.2)",
              "--to-color": "rgba(255,150,0,0.3)",
            }}
          />

          {/* POST-RESPONSE BACKGROUND SYSTEMS */}
          <div
            className="arch-node"
            data-layer="Memory"
            onClick={(e) =>
              handleNodeClick("post-response", "Background Systems", e)
            }
            style={{
              borderColor: "rgba(255,150,0,0.5)",
              background: "rgba(255,150,0,0.06)",
            }}
          >
            <div className="arch-node-title">
              <span className="arch-step-number">⟳</span>
              BACKGROUND SYSTEMS (post-response)
            </div>
            <div className="arch-node-file">
              vectorMemory.js + longTermMemory.js + patternDigest.js +
              archetypeMomentum.js + dreamMode.js
            </div>
            <div className="arch-node-desc">
              Five async processes fire after every response — without blocking
              it. Memory is embedded. Long-term patterns update. Pattern digest
              synthesizes cross-session trends. Momentum weights shift.
              Dialectic dream may trigger.
            </div>
            <div className="arch-node-tags">
              <span className="arch-tag">Vector embedding stored</span>
              <span className="arch-tag">Long-term memory update</span>
              <span className="arch-tag">Pattern digest (longitudinal)</span>
              <span className="arch-tag">Momentum weights</span>
              <span className="arch-tag">Dialectic dream (30min throttle)</span>
            </div>
          </div>
        </div>

        {/* Side Panels */}
        <div className="arch-side-panels">
          <div className="arch-side-panel arch-process-panel">
            <h3>
              <span className="panel-icon">
                <BrainIcon />
              </span>{" "}
              RAG vs PROMPT vs LLM
            </h3>
            <div className="process-distinction">
              <div className="process-item">
                <span className="process-label">① ARCHETYPE RAG</span>
                <span className="process-file">archetypeRAG.js</span>
                <p>
                  <strong>RETRIEVAL</strong> — Searches 48 knowledge bases.
                  Finds quotes + context that match your message. Literally
                  pastes them into the prompt. The quotes are DATA, not hints.
                </p>
              </div>
              <div className="process-item">
                <span className="process-label">② PROMPT ASSEMBLY</span>
                <span className="process-file">
                  promptBuilder.js → buildSystemPrompt()
                </span>
                <p>
                  <strong>COMPOSITION</strong> — Assembles ~3770-line system
                  prompt: identity + archetypes + RAG quotes + tone + history.
                  This is what Claude will READ before responding.
                </p>
              </div>
              <div className="process-item">
                <span className="process-label">③ CLAUDE API CALL</span>
                <span className="process-file">
                  llm.js → generateResponse()
                </span>
                <p>
                  <strong>GENERATION</strong> — Claude reads all assembled text,
                  then predicts what tokens come next. It's pattern-completion,
                  not "thinking." The magic is in the SETUP.
                </p>
              </div>
            </div>
          </div>
          <div className="arch-side-panel arch-memory-panel">
            <h3>
              <span className="panel-icon">
                <BrainIcon />
              </span>{" "}
              MEMORY SYSTEMS
            </h3>
            <div className="process-distinction">
              <div className="process-item">
                <span className="process-label">① VECTOR MEMORY</span>
                <span className="process-file">vectorMemory.js</span>
                <p>
                  Semantic memory via OpenAI embeddings. Stores each
                  conversation turn as a vector. On every message, similar past
                  exchanges surface as context — retrieval by meaning, not
                  keyword.
                </p>
              </div>
              <div className="process-item">
                <span className="process-label">② LONG-TERM MEMORY</span>
                <span className="process-file">longTermMemory.js</span>
                <p>
                  Structured user model — recurring topics with sentiment
                  weight, struggles with resolution status, significant moments,
                  emotional state handoffs between sessions.
                </p>
              </div>
              <div className="process-item">
                <span className="process-label">③ AUTONOMY LAYER</span>
                <span className="process-file">autonomy.js</span>
                <p>
                  Agent-directed memory. The system decides what to keep and
                  annotates <em>why</em>. Tracks open questions, chosen memories
                  with reasoning, discovered errors, defended preferences.
                </p>
              </div>
              <div className="process-item">
                <span className="process-label">③ PATTERN DIGEST</span>
                <span className="process-file">patternDigest.js</span>
                <p>
                  Cross-temporal synthesis of user patterns. Distills recurring
                  themes across sessions into a structured longitudinal pattern
                  block — injected as <em>[ LONGITUDINAL PATTERN ]</em> in the
                  system prompt.
                </p>
              </div>
              <div className="process-item">
                <span className="process-label">④ DIALECTIC DREAMS</span>
                <span className="process-file">dreamMode.js</span>
                <p>
                  Background inter-archetype dialogue. Fires no-await after each
                  response (throttled 30 min). Conclusions write to autonomy
                  state with isDreamSourced flag.
                </p>
              </div>
            </div>
          </div>
          <div className="arch-side-panel arch-archetype-panel">
            <h3>
              <span className="panel-icon">
                <EyeIcon />
              </span>{" "}
              44 ARCHETYPES
            </h3>
            <p className="arch-archetype-note">
              All 44, in system order, grouped by essence. Open the Learning
              Center → All Archetypes for each one&apos;s essence + shadow.
            </p>
            <ol className="arch-archetype-list">
              {ARCHETYPE_LIST.map((a, i) => {
                const prevCat = i > 0 ? ARCHETYPE_LIST[i - 1].cat : null;
                return (
                  <li key={a.label} value={i + 1}>
                    {a.cat !== prevCat && (
                      <span className="arch-archetype-cat">{a.cat}</span>
                    )}
                    <button
                      type="button"
                      className="arch-archetype-item"
                      onClick={() => setArchModal(a)}
                    >
                      <span className="arch-archetype-num">{i + 1}.</span>{" "}
                      {a.label}
                      <span className="arch-archetype-thinker">
                        {a.thinker}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>

        {/* Legend */}
        <div className="arch-legend">
          <div className="arch-legend-item">
            <div
              className="arch-legend-dot"
              style={{ background: "#0096ff" }}
            />
            <span>Routing Layer</span>
          </div>
          <div className="arch-legend-item">
            <div
              className="arch-legend-dot"
              style={{ background: "#00ff96" }}
            />
            <span>Intelligence Layer</span>
          </div>
          <div className="arch-legend-item">
            <div
              className="arch-legend-dot"
              style={{ background: "#b400ff" }}
            />
            <span>Archetype Layer</span>
          </div>
          <div className="arch-legend-item">
            <div
              className="arch-legend-dot"
              style={{ background: "#ff6400" }}
            />
            <span>Synthesis Layer</span>
          </div>
          <div className="arch-legend-item">
            <div
              className="arch-legend-dot"
              style={{ background: "#ff3264" }}
            />
            <span>Output Layer</span>
          </div>
          <div className="arch-legend-item">
            <div
              className="arch-legend-dot"
              style={{ background: "#ff9600" }}
            />
            <span>Memory Systems</span>
          </div>
        </div>
      </div>

      {/* Modal Components - Multiple can be open simultaneously */}
      <UserInputModal
        isOpen={!!openModals.input}
        onClose={() => closeModal("input")}
        anchorEl={openModals.input}
      />
      <EntryPointModal
        isOpen={!!openModals.step1}
        onClose={() => closeModal("step1")}
        anchorEl={openModals.step1}
      />
      <OrchestratorModal
        isOpen={!!openModals.step2}
        onClose={() => closeModal("step2")}
        anchorEl={openModals.step2}
      />
      <IntentDetectionModal
        isOpen={!!openModals.step3}
        onClose={() => closeModal("step3")}
        anchorEl={openModals.step3}
      />
      <ToneSelectionModal
        isOpen={!!openModals.step4}
        onClose={() => closeModal("step4")}
        anchorEl={openModals.step4}
      />
      <ArchetypeSelectionModal
        isOpen={!!openModals.step5}
        onClose={() => closeModal("step5")}
        anchorEl={openModals.step5}
      />
      <ContextualSynthesisModal
        isOpen={!!openModals.step6}
        onClose={() => closeModal("step6")}
        anchorEl={openModals.step6}
      />
      <DepthExtractionModal
        isOpen={!!openModals.step7}
        onClose={() => closeModal("step7")}
        anchorEl={openModals.step7}
      />
      <PreResponseDebateModal
        isOpen={!!openModals.im}
        onClose={() => closeModal("im")}
        anchorEl={openModals.im}
      />
      <SynthesisModal
        isOpen={!!openModals.step8}
        onClose={() => closeModal("step8")}
        anchorEl={openModals.step8}
      />
      <ArchetypeRAGModal
        isOpen={!!openModals.step9}
        onClose={() => closeModal("step9")}
        anchorEl={openModals.step9}
      />
      <SystemPromptModal
        isOpen={!!openModals.step10}
        onClose={() => closeModal("step10")}
        anchorEl={openModals.step10}
      />
      <ClaudeApiModal
        isOpen={!!openModals.step11}
        onClose={() => closeModal("step11")}
        anchorEl={openModals.step11}
      />
      <ResponsePipelineModal
        isOpen={!!openModals.step12}
        onClose={() => closeModal("step12")}
        anchorEl={openModals.step12}
      />
      <FinalAssemblyModal
        isOpen={!!openModals.step13}
        onClose={() => closeModal("step13")}
        anchorEl={openModals.step13}
      />
      <OutputModal
        isOpen={!!openModals.output}
        onClose={() => closeModal("output")}
        anchorEl={openModals.output}
      />
      <PostResponseModal
        isOpen={!!openModals["post-response"]}
        onClose={() => closeModal("post-response")}
        anchorEl={openModals["post-response"]}
      />

      {/* Clicked-archetype detail: thinker · essence · shadow · complement */}
      {archModal && (
        <div className="arch-detail-overlay" onClick={() => setArchModal(null)}>
          <div
            className="arch-detail-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              className="arch-detail-close"
              onClick={() => setArchModal(null)}
            >
              ×
            </button>
            <div className="arch-detail-cat">{archModal.cat}</div>
            <h3 className="arch-detail-title">{archModal.label}</h3>
            <div className="arch-detail-thinker">↳ {archModal.thinker}</div>
            <div className="arch-detail-essence">{archModal.essence}</div>
            <div className="arch-detail-row">
              <span className="arch-detail-label shadow">
                ⚔ Shadow (clashes with)
              </span>
              <span className="arch-detail-vals">
                {archModal.shadow?.length
                  ? archModal.shadow.join(", ")
                  : "— none mapped"}
              </span>
            </div>
            <div className="arch-detail-row">
              <span className="arch-detail-label complement">
                ◇ Complement (natural ally)
              </span>
              <span className="arch-detail-vals">
                {archModal.complement?.length
                  ? archModal.complement.join(", ")
                  : "— none mapped"}
              </span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ArchitectureDiagram;
