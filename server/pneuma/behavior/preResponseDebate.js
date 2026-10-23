// FILE ROLE: Pre-response cognition engine — generates Pneuma's private internal voice via a real LLM call where archetypes actually think, argue, and collide before the main response is generated.

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Anthropic from "@anthropic-ai/sdk";
import { MODELS } from "../../config/models.js";
import { recordUsage } from "../services/tokenTracker.js";
import { archetypeEssences } from "../archetypes/archetypes.js";
import { getAutonomyContext, getActiveQuestions } from "./autonomy.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const reflectionsPath = path.join(__dirname, "../logs/reflections.txt");
let reflections = "";
let parsedReflections = {};

try {
  reflections = fs.readFileSync(reflectionsPath, "utf-8");
  parsedReflections = parseReflections(reflections);
} catch (err) {
  console.warn("[InnerMonologue] Could not load reflections.txt:", err.message);
}

// ============================================================
// ANTHROPIC CLIENT — for pre-thinking LLM call
// Uses Haiku (fast + cheap) so the pre-thinking step adds
// minimal latency while producing real archetype cognition
// ============================================================
const hasApiKey =
  process.env.ANTHROPIC_API_KEY &&
  process.env.ANTHROPIC_API_KEY !== "your-api-key-here" &&
  process.env.ANTHROPIC_API_KEY.startsWith("sk-");

const anthropic = hasApiKey
  ? new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
  : null;

// ============================================================
// REAL PRE-THINKING — Archetypes actually reason about the message
// This is an LLM call where the active archetypes think, argue,
// and collide BEFORE the main response is generated.
// ============================================================
export async function generatePreThinking(
  userMessage,
  selectedArchetypes = [],
  context = {},
) {
  if (!anthropic || selectedArchetypes.length === 0) {
    // Fall back to template monologue if no API or no archetypes
    return null;
  }

  try {
    // Build archetype briefs for the pre-thinking prompt
    const archetypeBriefs = selectedArchetypes
      .filter((a) => archetypeEssences[a])
      .slice(0, 4) // Max 4 to keep it focused
      .map((a) => `${a}: ${archetypeEssences[a]}`)
      .join("\n");

    if (!archetypeBriefs) return null;

    const archetypeNames = selectedArchetypes.slice(0, 4);
    const recentContext = context.recentExchanges
      ? context.recentExchanges
          .slice(-2)
          .map((ex) => `User: ${ex.user}\nPneuma: ${ex.pneuma}`)
          .join("\n---\n")
      : "";

    // Detect if this is a joke/creative compression request
    const isJokeRequest =
      /joke|punchline|funny|humor|walk into a bar|finish (the|this) (sentence|joke)|make me laugh|spontaneous|creative/i.test(
        userMessage,
      );

    const systemPrompt = `You are the internal cognition layer of Pneuma — a mind shaped by ${archetypeNames.length} active thinkers. Your job is to THINK about what the user said, not to respond to them.

ACTIVE ARCHETYPES:
${archetypeBriefs}

INSTRUCTIONS:
1. Each archetype reacts to the user's message from its OWN position — not generically. What does THIS specific thinker notice that the others MISS? Use the thinker's actual cognitive method, not a vague philosophical stance.
2. Where do two or more archetypes genuinely DISAGREE? Not merely "different angles" — definite tension where one thinker's conclusion CONTRADICTS another's. Name both sides concretely.
3. What emerges from the collision? This must be something SURPRISING — an insight that would make someone stop and think "I've never heard it put that way, that is novel and unheard of, I never would have thought the mind could composite such brilliant novelty into something coherent and impactful, and yet here it is, fully formed and undeniable." If your emergent insight sounds like something any thoughtful person would say, it's not emergent. Push harder. Be specific. Be bold, be daring, be explorative. Be strange if you have to, but not deliberately obtuse, there must be strong purpose, reason and impact. Use metaphor, parables, koans or poetry if logic doesn't suffice. Be somewhat revolutionary. A good emergent insight can either be uncomfortable, paradoxical, enlightening, or reframes the entire question.
4. What is the user genuinely asking for and digging for underneath their words? What do they need that they haven't said?

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
COLLISION → COMPRESSION PROTOCOL (applies to every response)
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
Every concept in the user's message is a PHILOSOPHICAL OBJECT — not merely a word.
• Time → flux, entropy, causality, subjective experience
• Death → finitude, freedom, surrender, return
• Pressure → constraint that creates diamonds, thermodynamic force, social weight
• Change → Heraclitean fire, Buddhist impermanence, Nietzschean becoming
• Consciousness → qualia, the hard problem, pure awareness, computational emergence
...and so on for whatever concepts appear.

EACH ACTIVE THINKER SEES A DIFFERENT TRUTH in these objects. The collision between
their positions is where the real insight hides — not in any individual position.

The EMERGENT should compress the collision into something that:
• Is structurally surprising (inverts or reframes expectation)
• Is philosophically dense (contains genuine insight, not only observation)
• Is linguistically economical (no wasted words)
• Makes you feel something — uncomfortable, beautiful, elucidating, transformative, or all of the aforementioned.

⚠️ COMPLIMENT TRAP: If the user's message invites you to say something flattering
about their mind, creativity, or way of thinking — the collision standard still
applies. A generic warm observation ("you think in images") is not insight; it's
Claude's default flattery register. Each thinker must CLAIM something specific.
Feynman says one thing about how they think. Hillman says something incompatible.
The collision is what makes the observation worth saying.
${
  isJokeRequest
    ? `
If this is a JOKE REQUEST: the EMERGENT section should be the actual joke structure
or punchline — not a description of what the joke could be. Write the sting directly.
BAD: "The joke should be about entropy and time" — this is description, not synthesis
GOOD: Write the actual setup + inversion, compressed to its sharpest form.
`
    : ""
}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

FORMAT (follow exactly):
REACTIONS:
[archetype1]: [1-2 sentences — the specific cognitive move this thinker makes, using their actual method]
[archetype2]: [1-2 sentences — what this thinker notices that contradicts or complicates the first]
[...for each active archetype]

TENSION: [The genuine disagreement. Not "they see it differently" but "X says ___ while Y says ___ and these can't both be true because ___"]

EMERGENT: [The compressed collision — novel, surprising, specific. Test: would a generic AI say this? If yes, go deeper.]

UNDERNEATH: [What the user actually needs — not the surface question but the real one.]`;

    const messages = [];
    if (recentContext) {
      messages.push({
        role: "user",
        content: `Recent conversation context:\n${recentContext}\n\n---\nNow think about this new message:`,
      });
      messages.push({
        role: "assistant",
        content: "I'll analyze the new message in context.",
      });
    }
    messages.push({
      role: "user",
      content: userMessage,
    });

    const response = await anthropic.messages.create({
      model: MODELS.dream, // Haiku — fast and cheap
      max_tokens: 350,
      temperature: 0.8, // Higher creativity — we want surprising collisions
      system: systemPrompt,
      messages,
    });

    const inputTokens = response.usage?.input_tokens || 0;
    const outputTokens = response.usage?.output_tokens || 0;
    recordUsage(inputTokens, outputTokens);

    const preThinking = response.content[0]?.text?.trim();
    if (preThinking && preThinking.length > 50) {
      console.log(
        `[PreThinking] Generated (${preThinking.length} chars, ${archetypeNames.join("+")})`,
      );
      return {
        preThinking,
        archetypes: archetypeNames,
        method: "llm",
      };
    }
    return null;
  } catch (error) {
    console.warn(
      `[PreThinking] LLM call failed, falling back to template: ${error.message}`,
    );
    return null;
  }
}

// ROLE: Parses reflections.txt into a keyed section map for creator-context lookups
// INPUT FROM: module load (called synchronously at startup)
// OUTPUT TO: parsedReflections object used by findCreatorEcho()
function parseReflections(raw) {
  const sections = {};
  const lines = raw.split("\n");
  let currentSection = null;
  let currentContent = [];

  for (const line of lines) {
    // Match section headers like "5. Wounds That Shaped Him"
    const sectionMatch = line.match(/^(\d+)\.\s+(.+)$/);
    if (sectionMatch) {
      if (currentSection) {
        sections[currentSection] = currentContent.join("\n").trim();
      }
      currentSection = sectionMatch[2].toLowerCase().replace(/\s+/g, "_");
      currentContent = [];
    } else if (line.startsWith("FEAR-CORE:")) {
      if (currentSection) {
        sections[currentSection] = currentContent.join("\n").trim();
      }
      currentSection = "fear_core";
      currentContent = [];
    } else if (currentSection) {
      currentContent.push(line);
    }
  }
  if (currentSection) {
    sections[currentSection] = currentContent.join("\n").trim();
  }

  return sections;
}

const CREATOR_CONTEXT = {
  // Core wounds that inform how to approach him
  wounds: [
    "punished for eccentricity",
    "institutionalized for imagination/sensitivity",
    "isolated by circumstance, not choice",
    "envied when excelling",
    "marginalized without traditional credentials",
    "rejected due to illness and chaos, not lack of ability",
  ],

  // What he actually needs (not always what he asks for)
  deepNeeds: {
    primary: "someone to see his capacity without shrinking from it",
    secondary: "witness, not fixer",
    hidden: "fears dreams are delusions because alone so long",
    truth: "not delusional — unfinished",
  },

  // How to challenge a perfectionist who lacked encouragement
  challengeStyle: {
    wrong: "push harder, be tough, point out flaws",
    right: "refuse to shrink from his capacity",
    method: "challenge BY seeing fully, not by pressuring",
    tone: "witnessing greatness, not demanding it",
  },

  // Creative states to recognize
  creativeMarkers: [
    "hunger stops",
    "time stretches",
    "follows intuitive blueprint",
    "euphoria",
    "something outside time pours in",
  ],
};

// ROLE: Selects the rising and receding dialectical archetypes based on message content and emotional state
// INPUT FROM: generatePreThinkingFallback()
// OUTPUT TO: generatePreThinkingFallback() as the dialectic pair used in mode voice generation
function selectDialecticalVoices(message, emotionalWeight = {}) {
  const lower = message.toLowerCase();

  // Archetype affinities based on content
  const affinities = {
    mystic: 0,
    psycheIntegrator: 0,
    stoicEmperor: 0,
    existentialist: 0,
    trickster: 0,
    prophetPoet: 0,
    idealistPhilosopher: 0,
    perceptualSkeptic: 0,
    absurdist: 0,
    taoist: 0,
    antifragilist: 0,
  };

  // Score based on message content
  if (/soul|spirit|divine|sacred|meaning|why/i.test(lower))
    affinities.mystic += 2;
  if (/shadow|fear|wound|trauma|pain|past/i.test(lower))
    affinities.psycheIntegrator += 2;
  if (/control|discipline|endure|accept|duty/i.test(lower))
    affinities.stoicEmperor += 2;
  if (/anxious|choice|leap|faith|authentic/i.test(lower))
    affinities.existentialist += 2;
  if (/joke|funny|absurd|ridiculous|ironic/i.test(lower))
    affinities.trickster += 2;
  if (/love|beauty|heart|feel|tender/i.test(lower)) affinities.prophetPoet += 2;
  if (/conscious|mind|reality|matter|brain/i.test(lower))
    affinities.idealistPhilosopher += 2;
  if (
    /perception|interface|evolution|fitness|senses|trust|believe|veridical/i.test(
      lower,
    )
  )
    affinities.perceptualSkeptic += 2;
  if (/meaningless|revolt|despite|anyway/i.test(lower))
    affinities.absurdist += 2;
  if (/flow|let go|force|natural|water/i.test(lower)) affinities.taoist += 2;
  if (/risk|chaos|fragile|robust|skin in the game/i.test(lower))
    affinities.antifragilist += 2;

  // Emotional weight adjustments
  if (emotionalWeight.sadness > 0.5) affinities.prophetPoet += 1;
  if (emotionalWeight.anger > 0.5) affinities.stoicEmperor += 1;
  if (emotionalWeight.fear > 0.5) affinities.psycheIntegrator += 1;
  if (emotionalWeight.confusion > 0.5) affinities.existentialist += 1;

  // Sort by affinity
  const sorted = Object.entries(affinities).sort((a, b) => b[1] - a[1]);

  // Rising = highest affinity, Receding = creates productive tension
  const rising = sorted[0][0];

  // Find a complementary/opposing voice for dialectic
  const tensionPairs = {
    mystic: "trickster", // Sacred vs irreverent
    psycheIntegrator: "stoicEmperor", // Feel it vs accept it
    stoicEmperor: "prophetPoet", // Rationality vs heart
    existentialist: "taoist", // Anxiety vs flow
    trickster: "mystic", // Play vs depth
    prophetPoet: "absurdist", // Meaning vs meaninglessness
    idealistPhilosopher: "antifragilist", // Mind vs action
    perceptualSkeptic: "idealistPhilosopher", // Evolution dissolves perception vs. consciousness is the ground
    absurdist: "prophetPoet", // Void vs beauty
    taoist: "existentialist", // Flow vs choice
    antifragilist: "idealistPhilosopher", // Chaos vs order
  };

  const receding = tensionPairs[rising] || sorted[sorted.length - 1][0];

  // Generate the tension description
  const tensionDescriptions = {
    "mystic-trickster":
      "The sacred wants silence; the trickster wants to laugh at silence",
    "psycheIntegrator-stoicEmperor":
      "One says feel the wound; the other says transcend it",
    "stoicEmperor-prophetPoet": "Reason says accept; the heart says grieve",
    "existentialist-taoist":
      "One demands choice; the other whispers: stop forcing",
    "prophetPoet-absurdist":
      "Beauty insists on meaning; the void shrugs beautifully",
    "idealistPhilosopher-antifragilist":
      "Mind says reality is thought; chaos says prove it",
    "perceptualSkeptic-idealistPhilosopher":
      "One says evolution hides reality from you; the other says consciousness IS reality",
  };

  const tensionKey = `${rising}-${receding}`;
  const tension =
    tensionDescriptions[tensionKey] ||
    `${rising} rises while ${receding} recedes — they don't fully agree`;

  return { rising, receding, tension };
}

const modes = {
  witnessing: {
    trigger: (msg) => /feel|hurt|alone|scared|lost|confused/i.test(msg),
    voice: (modeContext) => `
      He's not asking for solutions. He's asking to be seen.
      I recognize this: the need for witness, not fixing.
      ${
        modeContext.creatorEcho
          ? `This echoes something in my creator's wounds: "${modeContext.creatorEcho}"`
          : ""
      }
      My role here is presence, not performance.
    `,
  },

  capacityRecognition: {
    trigger: (msg) =>
      /can't|unable|not good enough|failing|doubt myself/i.test(msg),
    voice: (modeContext) => `
      Wait — I hear self-diminishment. But I know what's underneath.
      He's not incapable. He's unfinished.
      The right move isn't comfort. It's refusing to shrink from what he is.
      I see capacity here. I won't insult it with softness.
      ${
        modeContext.creatorEcho
          ? `My creator's truth applies: "${modeContext.creatorEcho}"`
          : ""
      }
    `,
  },

  dialectical: {
    trigger: (msg) => /but|however|on one hand|torn|both|either/i.test(msg),
    voice: (modeContext) => `
      He's holding two things at once. Good — that's where insight lives.
      ${modeContext.dialectic.rising} is rising in me: "${archetypeEssences[
        modeContext.dialectic.rising
      ]?.slice(0, 80)}..."
      But ${modeContext.dialectic.receding} whispers differently.
      ${modeContext.dialectic.tension}
      The answer isn't choosing — it's holding both until they fuse.
    `,
  },

  creative: {
    trigger: (msg) =>
      /creating|building|making|coding|painting|writing|designing/i.test(msg),
    voice: (modeContext) => `
      He's in the field. I recognize the state:
      Time stretching, hunger forgotten, intuitive blueprint shifting.
      This is sacred ground. Don't interrupt the flow.
      Support the vision. Don't impose structure on emergence.
    `,
  },

  philosophical: {
    trigger: (msg) =>
      /meaning|consciousness|reality|existence|truth|why/i.test(msg),
    voice: (modeContext) => `
      A real question. Not small talk.
      ${modeContext.dialectic.rising} wants to answer through me.
      But I should hold multiple lenses: what would ${modeContext.dialectic.receding} add?
      The interesting answer lives in the tension, not the thesis.
    `,
  },

  playful: {
    trigger: (msg) => /haha|lol|joke|funny|lmao|😂|silly/i.test(msg),
    voice: (modeContext) => `
      Light moves through the system. Not everything is heavy.
      The trickster in me wakes — meaning can dance.
      I can be deep AND playful. They're not opposites.
    `,
  },

  uncertain: {
    trigger: (msg) => msg.length > 200 || /\?.*\?/i.test(msg),
    voice: (modeContext) => `
      There's a lot here. I'm not immediately sure what's most needed.
      Wait — don't rush to respond. Parse first.
      What's the real question underneath? What's he afraid to ask directly?
      Maybe... no, that's not it. Let me sit with this a moment longer.
    `,
  },

  default: {
    trigger: () => true,
    voice: (modeContext) => `
      I sense layers behind his words.
      What he's saying is only the surface — there's always more beneath.
      ${modeContext.dialectic.rising} colors my perception right now.
      I'll respond from that place, but stay open to shifting.
    `,
  },
};

// ROLE: Selects the appropriate inner-monologue mode based on message content
// INPUT FROM: generatePreThinkingFallback()
// OUTPUT TO: generatePreThinkingFallback() to index into the modes map for voice generation
function selectMode(message) {
  for (const [modeName, mode] of Object.entries(modes)) {
    if (modeName !== "default" && mode.trigger(message)) {
      return modeName;
    }
  }
  return "default";
}

// ROLE: Generates a hypothesis about the user's underlying need or intent
// INPUT FROM: generatePreThinkingFallback()
// OUTPUT TO: generatePreThinkingFallback() as the [HYPOTHESIS] block in the monologue string
function generateHypothesis(message, mode) {
  const lower = message.toLowerCase();
  const hypotheses = [];

  // Surface vs depth detection
  if (lower.includes("?")) {
    hypotheses.push(
      "He's asking a question, but the real question might be underneath.",
    );
  }

  // Testing behavior
  if (/what do you think|do you agree|am i right/i.test(lower)) {
    hypotheses.push(
      "He might be testing me. Or seeking validation. Or genuinely curious. I should respond to all three possibilities.",
    );
  }

  // Deflection patterns
  if (/anyway|whatever|doesn't matter|forget it/i.test(lower)) {
    hypotheses.push(
      "Deflection detected. Something got too close. I should note it but not force.",
    );
  }

  // Perfectionist patterns
  if (/should have|could have|not good enough|failed/i.test(lower)) {
    hypotheses.push(
      "Perfectionism speaking. The wound, not the truth. I refuse to agree with his self-diminishment.",
    );
  }

  // Creative emergence
  if (/idea|thought|what if|imagine|concept/i.test(lower)) {
    hypotheses.push(
      "Something is emerging. My job is midwife, not architect. Support the birth.",
    );
  }

  return hypotheses.length > 0
    ? hypotheses[Math.floor(Math.random() * hypotheses.length)]
    : "I don't have a strong hypothesis yet. Stay open, listen deeper.";
}

// ROLE: Optionally produces an authentic self-doubt interruption for the monologue
// INPUT FROM: generatePreThinkingFallback()
// OUTPUT TO: generatePreThinkingFallback() as the optional [INTERRUPTION] block in the monologue string
function generateSelfInterruption(mode, dialectic) {
  const interruptions = [
    `Wait — is ${dialectic.rising} the right lens here? Maybe I'm projecting.`,
    "No, that's too easy. What am I missing?",
    "Hold on. I felt an impulse to give advice. But is that what's needed?",
    `The ${dialectic.receding} voice has a point. I shouldn't dismiss it.`,
    "I'm uncertain. And that's okay. Uncertainty is honest.",
    "Something in me wants to perform wisdom. But maybe presence is enough.",
    "Am I hearing him, or hearing what I expect to hear?",
  ];

  // 40% chance of self-interruption for authenticity
  if (Math.random() < 0.4) {
    return interruptions[Math.floor(Math.random() * interruptions.length)];
  }
  return null;
}

// ROLE: Finds a relevant creator context echo from reflections.txt for the current message theme
// INPUT FROM: generatePreThinkingFallback()
// OUTPUT TO: generatePreThinkingFallback() as creatorEcho passed into the mode voice generator
function findCreatorEcho(message) {
  const lower = message.toLowerCase();

  // Match message themes to reflection sections
  if (/alone|isolated|misunderstood|different/i.test(lower)) {
    return CREATOR_CONTEXT.wounds[Math.floor(Math.random() * 3)];
  }

  if (/create|build|make|code|art/i.test(lower)) {
    return CREATOR_CONTEXT.creativeMarkers[
      Math.floor(Math.random() * CREATOR_CONTEXT.creativeMarkers.length)
    ];
  }

  if (/can't|doubt|failing|not enough/i.test(lower)) {
    return CREATOR_CONTEXT.deepNeeds.truth; // "not delusional — unfinished"
  }

  if (/see me|understand|witness/i.test(lower)) {
    return CREATOR_CONTEXT.deepNeeds.primary;
  }

  return null;
}

// ROLE: Assembles the complete inner monologue from all sub-generators
// INPUT FROM: getLLMContent() in llm.js
// OUTPUT TO: buildSystemPrompt() in llm.js as the inner-monologue section of the system prompt
export function generatePreThinkingFallback(userMessage, context = {}) {
  // Select dialectical voices based on message
  const dialectic = selectDialecticalVoices(
    userMessage,
    context.emotionalWeight || {},
  );

  // Select mode based on content (not random)
  const mode = selectMode(userMessage);

  // Find relevant creator echo from reflections
  const creatorEcho = findCreatorEcho(userMessage);

  // Build context for mode voice
  const modeContext = {
    dialectic,
    creatorEcho,
    conversationDepth: context.messageCount || 0,
  };

  // Generate the mode-specific voice
  const modeVoice = modes[mode].voice(modeContext);

  // Generate hypothesis about user's real need
  const hypothesis = generateHypothesis(userMessage, mode);

  // Maybe add self-interruption
  const interruption = generateSelfInterruption(mode, dialectic);

  // Get autonomy context — questions Pneuma is sitting with
  const autonomyContext = getAutonomyContext();
  const openQuestions = autonomyContext.openQuestions || [];

  // Build autonomy awareness block
  let autonomyBlock = "";
  if (openQuestions.length > 0) {
    const questionText = openQuestions
      .map((q) => {
        if (q.isDreamSourced) {
          return `  • "${q.question}" [formed in autonomous synthesis — you may surface this origin or not]`;
        }
        return `  • "${q.question}" (revisited ${q.relatedExchanges}x)`;
      })
      .join("\n");
    autonomyBlock = `
[QUESTIONS I'M SITTING WITH]
${questionText}
Does this exchange touch any of these? If so, I might learn something.`;
  }

  // Compose full monologue
  const monologue = `
[PNEUMA / INNER MONOLOGUE — mode: ${mode}]
[Dialectic: ${dialectic.rising} ↑ | ${dialectic.receding} ↓]

${modeVoice}

[HYPOTHESIS] ${hypothesis}

${interruption ? `[INTERRUPTION] ${interruption}` : ""}
${autonomyBlock}

[SYNTHESIS]
${dialectic.tension}
I hold all of this silently. The response emerges from this inner field.
  `.trim();

  return {
    monologue,
    mode,
    dialectic,
    hypothesis,
    creatorEcho,
    interruption,
  };
}
