// FILE ROLE: Native tool-use handling for the generation loop. Pneuma can call
// two tools mid-response — read_pneuma_file (read its own source, sandboxed) and
// search_wikipedia — and this module executes them and drives the tool loop.
//
// Extracted from llm.js on 2026-08-29 as a pure move (no behavior change). The
// group is self-contained; only runToolLoop is used outside it (by the streaming
// and buffered generation paths in llm.js), so only it is exported.
//
// SANDBOX NOTE: __pneumaDir resolves to the pneuma/ directory relative to THIS
// file. Because this file sits in pneuma/intelligence/ (same as llm.js did),
// `..` resolves to pneuma/ exactly as before — the sandbox boundary is unchanged.

import { readFile } from "fs/promises";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __pneumaDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// ROLE: Sandboxed file reader for Pneuma's self-navigation tool
// INPUT FROM: runToolLoop() when Claude invokes read_pneuma_file
// OUTPUT TO: Claude API as a tool_result message in the conversation
async function executePneumaFileTool({ filepath, from_line, to_line }) {
  // Security: strip any path traversal attempts, resolve within sandbox
  const safePath = filepath.replace(/\.\./g, "").replace(/^\//, "");
  const fullPath = resolve(__pneumaDir, safePath);

  if (!fullPath.startsWith(__pneumaDir)) {
    return { error: "Access denied: only files within pneuma/ are readable." };
  }

  try {
    const raw = await readFile(fullPath, "utf-8");
    const lines = raw.split("\n");
    const from = from_line ? Math.max(0, from_line - 1) : 0;
    const to = to_line ? Math.min(lines.length, to_line) : lines.length;
    const selected = lines.slice(from, to);
    return {
      filepath: safePath,
      total_lines: lines.length,
      showing: `lines ${from + 1}–${to}`,
      content: selected.map((l, i) => `${from + i + 1}: ${l}`).join("\n"),
    };
  } catch (err) {
    return { error: `Could not read '${safePath}': ${err.message}` };
  }
}

// ROLE: Executes Wikipedia search tool — finds best-matching article and returns its summary
// INPUT FROM: runToolLoop() when Pneuma calls search_wikipedia
// OUTPUT TO: tool_result message appended to toolMessages for next API call
async function executeWikipediaTool({ query }) {
  if (!query) return { error: "No query provided" };

  try {
    // Step 1: Find best matching article title
    const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=1&format=json&origin=*`;
    const searchRes = await fetch(searchUrl);
    const searchData = await searchRes.json();
    const firstResult = searchData?.query?.search?.[0];
    if (!firstResult)
      return { error: `No Wikipedia article found for: ${query}` };

    // Step 2: Fetch summary for that article
    const title = encodeURIComponent(firstResult.title);
    const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${title}`;
    const summaryRes = await fetch(summaryUrl);
    const summaryData = await summaryRes.json();

    return {
      title: summaryData.title,
      extract: summaryData.extract,
      url:
        summaryData.content_urls?.desktop?.page ||
        `https://en.wikipedia.org/wiki/${title}`,
    };
  } catch (err) {
    return { error: `Wikipedia lookup failed: ${err.message}` };
  }
}

// Shared tool dispatcher — called identically from streaming and non-streaming loops.
async function resolveToolUse(toolUse) {
  if (toolUse.name === "read_pneuma_file") {
    console.log(`[Self-Nav] Pneuma reading: ${toolUse.input.filepath}`);
    return await executePneumaFileTool(toolUse.input);
  } else if (toolUse.name === "search_wikipedia") {
    console.log(`[Wikipedia] Pneuma searching: ${toolUse.input.query}`);
    return await executeWikipediaTool(toolUse.input);
  } else {
    return { error: `Unknown tool: ${toolUse.name}` };
  }
}

// Shared tool-use loop for both generation paths (streaming + buffered).
// While the model asks for a tool, run it, append the result, and fetch the
// model's next turn via getNext(messages) — the one thing the two paths differ on.
// Returns the final response and the accumulated messages.
export async function runToolLoop(response, messages, getNext) {
  while (response.stop_reason === "tool_use") {
    const toolUse = response.content.find((b) => b.type === "tool_use");
    if (!toolUse) break;
    const result = await resolveToolUse(toolUse);
    messages = [
      ...messages,
      { role: "assistant", content: response.content },
      {
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: toolUse.id,
            content: JSON.stringify(result),
          },
        ],
      },
    ];
    response = await getNext(messages);
  }
  return { response, messages };
}
