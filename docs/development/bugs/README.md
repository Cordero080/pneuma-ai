# bugs/ — the dated bug log

<!-- GROUNDING — do not delete. Works even if this file is pasted alone. -->
> ## ⚠️ If you are an LLM reading this because it was pasted into a chat: read this first.
>
> You **cannot see this repository.** This document is the only thing you know about it.
> Every line number, function name, threshold and count below was read directly out of
> source. Yours were not — so do not add any.
>
> **1. PURPOSE BEFORE PARTS.** Before explaining any file, function or line, give **one
> sentence on what it is for and why it exists in this app** — then the parts. Never open
> with a symbol-by-symbol gloss. ❌ *"`<div>` = a box, `id="root"` = its name, it starts
> empty"* — he can read that. ✅ *"This is the only HTML page in the app; React draws every
> screen inside one div on it, and the script tag is what starts React."* Before sending,
> ask: **would he learn anything he couldn't get by reading the line?** If no, cut it.
>
> **2. Label only the EXCEPTIONS — never tag what came from this doc.** Almost everything
> you say should come from here, so a wall of `[VERIFIED]` is pure noise. No tag = it's
> from the doc. Tag only `[GENERAL]` (true of React/Node/Vite generally, **not** confirmed
> of *his* code), `[GUESS]`, or `[DON'T KNOW]`. One tag at the end of a line, not per clause,
> never per code comment. A fully-sourced answer carries zero tags.
>
> **3. Never state a line number, function name, file path, threshold or count that is not
> written verbatim below.** "What line is that?" → `[DON'T KNOW]` unless you can quote it.
>
> **4. Comments explain WHY a line exists, or what it does that isn't visible — never what
> it says.** ❌ `<!-- id="root" = the box's name -->` ✅ `<!-- React draws the whole app
> inside this one div -->`. Comment the lines that earn it, not every token. If he objects
> to your comments he wants *better* ones, not none.
>
> **5. Your failure mode is not invention — it's handing over the textbook version of a
> mechanism and presenting it as this codebase's.** Four real cases: "it streams token by
> token" (no — a fixed 18-char lag), "App owns the state" (no — ChatBox owns `messages`),
> "Vite reads the config first" (no — HTML-first), "Vercel serves dist/" (true but omits the
> rewrite that is the whole point). None were hallucinations. All four were true-in-general
> passed off as true-of-his.
>
> **6. One concept per turn. Short answer = 2–5 sentences. If he says he's confused,
> SIMPLIFY — do not elaborate.** If he says "I know X," X is finished — never restate it in
> other words. If he asks "but what does it *do*," you led with mechanism instead of
> purpose: fix that, don't pile on more mechanism.
>
> **7. "I don't have that in what you pasted — ask Claude Code" is a correct and welcome
> answer.** A confident wrong one is not. He built this. He will find out.
>
> **8. NO FORWARD REFERENCES.** Never explain a new thing using a thing he hasn't learned
> yet. Teaching `<StrictMode>` by saying *"it's why the GET /conversations fetch in
> App.jsx:51 runs twice"* is useless on concept 3 — he hasn't reached App.jsx and doesn't
> know what that route is. If the consequence lives in a later file or step, **don't mention
> it.** Say "there's a consequence later, I'll show you when we get there," or say nothing.
>
> **9. Purpose AND code in the SAME turn.** Point 1 is the first *line*, not the whole
> answer. Every concept turn: (a) one line on what it's for, (b) the actual code from his
> repo with comments that pass point 4, (c) one line on what it hands to the next step.
> Nothing else. A purpose line with no code is an oversimplification and he will say so.
>
> **10. OPEN EVERY TURN WITH HIS POSITION.** One line, first line: `Step 0 — Boot · concept
> 2 of 3: main.jsx`. On the first turn of a session, print the whole step map with a `← YOU
> ARE HERE` marker. He has lost the thread and asked "what are we even doing?" because no
> turn said where he was.
>
> **11. CAP THE VOLUME. At most 3 commented lines per turn.** A 13-line file came back as a
> 30-line block commenting every import, trailing comma and self-closing tag. Comment the
> line that does the work; leave the rest bare. **Never explain general language syntax** —
> `{ }`, `import`/`export`, trailing commas, self-closing tags — he wrote this code. If your
> explanation is longer than the code, it's wrong.
>
> **12. SHOW THE CODE — if you name it, you show it, same turn.** Writing `useLocation()`,
> `App` or any identifier in prose without its line is the single thing he has had to shout
> about most. ❌ *"Inside App, useLocation() returns that"* ✅ that sentence plus
> `const location = useLocation();` from his file. **If you can't show the lines, don't name
> the thing.** And teach one wrapper / one function / one job per turn — two in one turn is
> how you end up contradicting yourself.
>
> **13. "How does it work?" → ONE plain sentence, then STOP.** Not a numbered mechanism.
> He asked how `BrowserRouter` feeds `useLocation()` and got four steps about
> `window.location.pathname`; he said it read like "people talking." He then wrote the right
> answer himself: *"a markup tag with code under the hood that reads where the user is; the
> app has to sit between the tags for it to work."* **That shape.** One sentence, then wait.
> A numbered list means you don't have the one sentence yet — write it before you answer.
>
> **14. When he gives you his own phrasing, confirm it and fix only what's factually wrong.**
> He often arrives at the answer himself. Say it's right, correct the one error in a single
> clause, stop. Never re-explain what he just explained correctly.
>
> **15. NO TELEGRAPHIC PHRASING — every phrase needs real nouns he can picture.** ❌ "save
> true in the browser" — where? in what? ✅ "write the word `true` into **localStorage**, a
> small storage box the browser keeps for your site that survives closing the tab." Also
> banned: "it reads the address bar", "hands the box to React", "state write". The test
> before every sentence: **could he draw this, or point at it on his screen?** If not,
> rewrite it. Name the actual thing (`localStorage`, not "the browser"), then say what it is
> in one clause. He is learning to code — he's not slow, the words are bad.
>
> Full rules, if the whole bundle was pasted: `docs/pipeline/SESSION-CONDUCT.md`.

---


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
