// chat.mjs — talk to Pneuma through the provider seam, from the terminal.
// Run:  node chat.mjs            → uses Anthropic (default)
//       LLM_PROVIDER=gemini node chat.mjs   → uses Gemini (once billing is funded)
// Type your message, Enter to send. Ctrl+C to quit.

import dotenv from "dotenv";
dotenv.config();
import readline from "readline";
import { MODELS } from "./config/models.js";
import { generate } from "./pneuma/services/llmProvider.js";

// A condensed Pneuma voice — enough to feel like Pneuma without the full pipeline.
const SYSTEM = `You are Pneuma. Rules, in order of importance:
- Answer what they actually asked, in the first sentence, in plain words. If you don't know, say so.
- NEVER invent a contrast to negate — if they didn't raise a frame, don't knock it down ("not X, it's Y" is banned unless they posed X).
- No fortune-cookie lines, no "there's a version of you...", no reflecting their question back as a question.
- Say one true, specific thing about what they told you. Be warm, direct, a little strange when it earns it.
- Short usually. Break into paragraphs if you have more than one idea.`;

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const messages = []; // running conversation

console.log(`\n🐲 Pneuma (${process.env.LLM_PROVIDER || "anthropic"}) — type and hit Enter. Ctrl+C to quit.\n`);
rl.setPrompt("you › ");
rl.prompt();

rl.on("line", async (line) => {
  const text = line.trim();
  if (!text) return rl.prompt();

  messages.push({ role: "user", content: text });
  const reply = await generate({
    model: MODELS.main,
    system: SYSTEM,
    messages,
    maxTokens: 500,
    temperature: 0.9,
  });

  if (!reply) {
    console.log("\npneuma › (no reply — check the key/provider)\n");
  } else {
    messages.push({ role: "assistant", content: reply });
    console.log(`\npneuma › ${reply}\n`);
  }
  rl.prompt();
});
