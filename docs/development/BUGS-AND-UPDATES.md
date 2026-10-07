# Bugs & Updates Log

A running log of real bugs found in this codebase and real changes made to fix them, written for someone still learning the codebase (or working with an AI pair-programmer and needs to know what actually happened, not just "it's fixed now").

Format per entry: **what was broken**, **where**, **what changed**, **why it matters**. Any jargon or acronym gets spelled out in parentheses the first time it shows up in that entry.

Status tags used below:

- `FIXED` — changed and verified working
- `FIXED (not yet verified)` — changed, but not tested against a real run yet
- `OPEN` — found, not fixed
- `PROPOSED` — an idea, no code written

---

---

## → Entries moved to [bugs/](./bugs/)

This file is now the index. Individual bugs live in dated files under `bugs/`, one
file per investigation — see [bugs/README.md](./bugs/README.md) for the naming rule
and when to start a new file.

| Date | Found |
| --- | --- |
| [10-06-2026](./bugs/10-06-2026-guard-hijack-and-prompt-self-contradiction.md) | A guard matched across two sentences and bypassed the whole pipeline; the prompt demonstrated the tic it forbids 13 times; devotional language scored `numinous: 0`; passages ran ungated; close-reading block added |
| [09-29-2026](./bugs/09-29-2026-data-paths-and-error-attribution.md) | RAG loaded zero passages after a file move; "API call failed" reported for our own bugs; startup checks added |
| [09-28-2026](./bugs/09-28-2026-silent-failures-folder-split.md) | `buildSelfCorrectionBlock` called but never defined; the self-read sandbox silently shrank |
| [08-29-2026](./bugs/08-29-2026-llm-split-and-contrast-tic.md) | `llm.js` split fallout, history persistence, the contrast tic, and the smoke-test method note |

**Adding a bug:** newest file in `bugs/` less than a month old → append to it.
Older → new file, `MM-DD-YYYY-short-name.md`.
