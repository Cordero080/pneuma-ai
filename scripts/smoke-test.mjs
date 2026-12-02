// Smoke test for the /chat pipeline — the safety net for the llm.js refactor.
//
// WHY THIS EXISTS: `node --check` only catches SYNTAX typos. A logic typo (a
// misspelled variable that's still valid JS, a wrong import) throws no error —
// it fails SILENTLY, exactly like the `pnuema`/`pneuma` bug that once blanked
// conversation history. Only a real end-to-end run that ASSERTS the result
// catches that. Run this after every extraction step of the refactor.
//
// USAGE:  node scripts/smoke-test.mjs        (server must be running on :3001)
//         SMOKE_URL=http://host:port node scripts/smoke-test.mjs
//
// Exit code 0 = all assertions passed. Exit 1 = something broke (details above).

const BASE = process.env.SMOKE_URL || "http://localhost:3001";
const marker = `SMOKE-${Date.now()}`; // also used to purge the embeddings this run creates // unique tag so we can find this run's conversation
// NOTE: deliberately NOT prefixed "smoke-". isTestSession() in
// conversationHistory.js matches /^(smoke-|eval_)/ and makes
// saveCurrentConversation() return early, so a "smoke-" session is never written
// to disk. Assertion 3 below checks that the conversation DID persist, so using
// that prefix made the test assert the opposite of what the code does — it could
// never pass. Uses the real conv- shape instead, and deletes itself at the end.
const sessionId = `conv-smoketest-${Date.now()}`;

const results = [];
// assert(label, condition) — records a pass/fail line instead of throwing, so
// one failure doesn't hide the others. We decide the exit code at the end.
function assert(label, ok, detail = "") {
  results.push({ label, ok, detail });
  console.log(`${ok ? "  ✓" : "  ✗ FAIL"} ${label}${detail ? ` — ${detail}` : ""}`);
}

// postChat() sends one message and reads the SSE stream to completion, sorting
// the events into the chunks (visible answer text) and the final "done" event.
async function postChat(message) {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 60000); // don't hang forever
  try {
    const res = await fetch(`${BASE}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message, sessionId }),
      signal: ac.signal,
    });
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    const events = [];
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let nl;
      while ((nl = buf.indexOf("\n")) >= 0) {
        const line = buf.slice(0, nl);
        buf = buf.slice(nl + 1);
        if (line.startsWith("data: ")) {
          try {
            events.push(JSON.parse(line.slice(6)));
          } catch {
            /* ignore keep-alive / partial lines */
          }
        }
      }
    }
    const chunks = events.filter((e) => e.type === "chunk").map((e) => e.text);
    const doneEvt = events.find((e) => e.type === "done");
    return { chunks, text: chunks.join(""), done: doneEvt };
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  console.log(`\n[smoke] target: ${BASE}  session: ${sessionId}\n`);

  // ---- 1) First message must produce visible answer text + a done event ----
  console.log("1) first message streams a real answer");
  const r1 = await postChat(`${marker} say one short sentence`);
  assert("got a non-empty answer (catches 'no UI response')", r1.text.trim().length > 0, `${r1.text.length} chars`);
  assert("received a 'done' event", !!r1.done);

  // ---- 2) Second message on the SAME session must also answer ----
  console.log("2) second message on the same session streams an answer");
  const r2 = await postChat("and one more short sentence");
  assert("second answer is non-empty (catches broken session continuity)", r2.text.trim().length > 0, `${r2.text.length} chars`);

  // ---- 3) The saved conversation must load with real AI text ----
  //         This is the direct check for the `pnuema`-typo class of bug:
  //         GET /conversations/:id returns ai text via `ex.pneuma`.
  console.log("3) saved conversation loads with real history (the pnuema-bug check)");
  const list = await (await fetch(`${BASE}/conversations`)).json();
  const mine = (list.conversations || []).find((c) => (c.title || "").includes(marker));
  assert("this run's conversation exists in the list", !!mine, mine ? `id=${mine.id}` : "not found");

  if (mine) {
    const conv = await (await fetch(`${BASE}/conversations/${mine.id}`)).json();
    const aiMsgs = (conv.messages || []).filter((m) => m.sender === "ai");
    const allHaveText = aiMsgs.length >= 1 && aiMsgs.every((m) => (m.text || "").trim().length > 0);
    assert("AI messages load with non-empty text (history not blank)", allHaveText, `${aiMsgs.length} ai msgs`);

    // Clean up: this session persists on purpose (see sessionId above), so the
    // test removes its own conversation instead of leaving litter in
    // conversations.json. Also exercises the DELETE route.
    try {
      const del = await fetch(`${BASE}/conversations/${mine.id}`, { method: "DELETE" });
      assert("test conversation cleaned up", del.ok, `DELETE -> ${del.status}`);
    } catch (e) {
      assert("test conversation cleaned up", false, e.message);
    }
  }

  // ---- verdict ----
  const failed = results.filter((r) => !r.ok);
  console.log(`\n[smoke] ${results.length - failed.length}/${results.length} passed`);
  if (failed.length) {
    console.log(`[smoke] FAILED: ${failed.map((f) => f.label).join("; ")}\n`);
    process.exit(1);
  }
  console.log("[smoke] ALL GREEN ✓\n");
}

main().catch((err) => {
  console.error(`\n[smoke] CRASHED before finishing: ${err.message}`);
  console.error("[smoke] (is the server running on " + BASE + "?)\n");
  process.exit(1);
});
