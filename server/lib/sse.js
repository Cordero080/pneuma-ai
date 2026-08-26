// sse.js — Server-Sent Events helper. One place that sets the stream headers
// and formats each event, so /chat stops hand-rolling it.

// Open an SSE stream on an Express response; return { send, close }.
export function sse(res) {
  // Tell the browser "this is a live event stream" — don't cache, keep the socket open.
  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });
  res.flushHeaders(); // push headers now, before any data, so the client starts listening

  return {
    // One SSE event is literally the text  `data: <json>\n\n`  — the blank line ends the event.
    send: (data) => res.write(`data: ${JSON.stringify(data)}\n\n`),
    close: () => res.end(), // ends the stream
  };
}
