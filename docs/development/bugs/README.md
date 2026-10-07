# bugs/ — the dated bug log

One file per investigation, named by the date the bugs were found.

## Naming

```
MM-DD-YYYY-short-bug-name.md
```

`10-06-2026-guard-hijack-and-prompt-self-contradiction.md`

Dashes, not slashes — `/` is a path separator and cannot appear in a filename. Month first, so the name reads the way you'd say the date.

## The rule for a new bug

1. Look at the newest file in this folder.
2. **Found within the last month?** Add the entry to that file.
3. **Older than a month?** New file, today's date, short name for the main thing found.

Keep related bugs together. The five entries in the 10-06-2026 file all came out of reading one transcript — splitting them into five files would have lost the chain, which is the useful part.

## Entry format

Carried over from the original log:

- **What was broken** — the observed behavior
- **Where** — file links, with line numbers if they help
- **What changed** — the actual fix
- **Why it matters** — what class of failure this was, and what to watch for next time

Spell out any jargon in parentheses the first time it appears in an entry. These are written to be readable later by someone who has forgotten the context — including you.

## Status tags

| Tag | Meaning |
| --- | --- |
| `FIXED` | changed and verified working |
| `FIXED (not yet verified)` | changed, not yet tested against a real run |
| `OPEN` | found, not fixed |
| `PROPOSED` | an idea, no code written |
| `DECISION` | a choice made, with the reasoning |
| `METHOD` | how something is tested or verified, not a bug |

## Files

| Date | Found |
| --- | --- |
| [10-06-2026](./10-06-2026-guard-hijack-and-prompt-self-contradiction.md) | A guard matched across two sentences and bypassed the whole pipeline; the prompt demonstrated the tic it forbids 13 times; devotional language scored `numinous: 0`; passages ran ungated; close-reading block added — placement decided whether it worked |
| [09-29-2026](./09-29-2026-data-paths-and-error-attribution.md) | RAG loaded zero passages after a file move; "API call failed" reported for bugs in our own code; startup checks added |
| [09-28-2026](./09-28-2026-silent-failures-folder-split.md) | `buildSelfCorrectionBlock` called but never defined — every frustrated message lost Claude entirely; the self-read sandbox silently shrank |
| [08-29-2026](./08-29-2026-llm-split-and-contrast-tic.md) | `llm.js` split fallout, conversation-history persistence, the contrast tic, plus the `console.log` vs smoke-test method note |

## The pattern across all of them

Every bug in this folder so far was **silent**. Nothing crashed. No request failed. The answers just got quietly worse, and each one was found by accident while looking at something else.

That is the failure class this codebase produces, and it is why the startup checks and the code-bug-vs-API-failure split exist.
