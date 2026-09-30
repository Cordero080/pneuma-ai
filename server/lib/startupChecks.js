  // startupChecks.js — Runs once at boot. Confirms two things loaded:
  //   • archetype embeddings — the 39 archetype essences, used to pick who answers
  //   • RAG passages — the 1,394 excerpts from 49 thinkers, quoted into replies
  // If either is empty, prints what failed and stops the server as oppose to it running broken. 
  // Boot is the only place it's catchable.

  import { getSelectorStats } from "#selection/archetypeSelector.js";
  import { getRAGStats } from "#retrieval/archetypeRAG.js";

  export function runStartupChecks() {
    const checks = [
      { name: "archetype embeddings", got: getSelectorStats().total, min: 1 },
      { name: "RAG passages", got: getRAGStats().totalPassages, min: 1 },
    ];
    // .filter() walks the list and keeps only items where the test is true.
    // (c) => c.got < c.min is the test. "c" is whichever item it's looking at.
    // So "failed" ends up holding only the broken ones. Usually empty.
    const failed = checks.filter((c) => c.got < c.min);

    if (failed.length > 0) {
      console.error("\n[STARTUP] FAILED - refusing to start:");
      for (const c of failed) {
        console.error(` ${c.name}: loaded ${c.got}, expected at least ${c.min}`);
      }
       // Quits the whole program right here. 1 = ended badly. 0 = ended fine.
      process.exit(1);
    }
    for (const c of checks) {
      console.log(`[STARTUP] OK - ${c.name}: ${c.got}`);
    }
  }