# 10-06-2026 — a guard ate the request, and the prompt taught the tic it forbids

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


> Five bugs, all found from one real transcript: a message pasted in full with the
> question "what can you read from that." The reply was a canned line about not being
> able to see the future. On retry it was an aphorism that read the sender's daily
> prayer as tactical distance.
> Format and status tags: see `../BUGS-AND-UPDATES.md`.

---

## FIXED — A guard matched across two sentences and swallowed the whole request

**Files:** [uncertainty.js](../../../server/pneuma/behavior/uncertainty.js), [disagreement.js](../../../server/pneuma/behavior/disagreement.js), [fusion.js](../../../server/pneuma/core/fusion.js)

**What was broken:** `detectFuturePrediction()` used `/is.+going to (work|happen|change)/i`. In a regex, `.` matches any character **including a period**, so `.+` runs straight through the end of a sentence. On the pasted text it matched:

> "Th**is** has been really hard for me too. I'm **going to work** this weekend"

`is` came from "Th*is*", and "going to work" was the sender saying she had a shift at her job. The guard concluded the user was asking for a prediction about the future, and `fusion.js:510` returned a canned line from `FUTURE_RESPONSES` — "That's outside my reach. Time doesn't show its cards in advance."

**That early return happens before `getLLMContent()` is ever called.** No prompt was built. No archetypes, no retrieval, no tier-2 blocks. The entire architecture was bypassed by one unanchored wildcard.

**What changed:** guard wildcards are now scoped to a single sentence — `.+` and `.*` replaced with `[^.!?\n]*`, which cannot match a sentence-ending character. Applied to 4 patterns in `uncertainty.js` and 10 in `disagreement.js`. The future-prediction pattern was additionally tightened to `/\b(is|are)\s+(?:\w+\s+){0,4}going to (work out|happen|change)\b/i`.

**Why it matters:** an unanchored wildcard stitches a fragment of one sentence onto a fragment of another, so a guard fires on text that never said the thing it matched. The longer the message, the more likely it is — which means guards get **less** reliable exactly when someone pastes a lot of context. Verified: the message no longer matches any future-prediction pattern.

---

## FIXED — The prompt forbade a phrasing tic and then demonstrated it 13 times

**Files:** [promptBlocks.js](../../../server/pneuma/intelligence/prompt/promptBlocks.js), [archetypeDepth.js](../../../server/pneuma/archetypes/archetypeDepth.js), [systemIdentity.js](../../../server/pneuma/intelligence/prompt/systemIdentity.js), [thinkerDeep.js](../../../server/pneuma/intelligence/retrieval/thinkerDeep.js)

**What was broken:** the rule against the negate-then-affirm tic ("not X, it's Y") is stated in three separate files and called "your single most common failure." Meanwhile the prompt's own text contained **13 sentences written in exactly that shape** — 8 in `promptBlocks.js`, 3 in `archetypeDepth.js`, 1 each in the other two. For example:

```
"It's not the extremes — it's the middle values."
"Nature isn't random. It's not designed either."
"Mortality isn't morbid. It's what gives your choices weight."
```

**What changed:** all 13 rewritten to state the claim directly. Verified 13 → 0.

**Why it matters:** a model imitates the **style of its context** far more reliably than it obeys **instructions about style**. Telling it "never do this" in prose while handing it a dozen worked examples doing it means the examples win. This is why the rule had no visible effect no matter how forcefully it was worded — the problem was never the wording.

---

## FIXED — Devotional language scored `numinous: 0`

**Files:** [intentClassifier.js](../../../server/pneuma/intelligence/llm/intentClassifier.js)

**What was broken:** two separate causes, in sequence.

First, the definition. `numinous` was described to the classifier as "spiritual, transcendent, awe, mystical experiences." A message saying "I'm praying every day, asking God to give us both His word, His peace" is **devotional**, not mystical — so the classifier correctly followed its instructions and returned a literal `0`.

Second, the scope. Even after broadening the definition it stayed `0`, because the prompt said "analyze the user's message" and the user's own framing around the paste was analytical ("what can you read from that?"). The classifier was scoring the question and ignoring the conversation being asked about.

**Consequences of that single zero:**

| Should have helped | Gate | Result |
| --- | --- | --- |
| `_tier2_jesus` — kingdom ethics, prayer | `numinous > 0.3` | never loaded |
| archetypes invited by numinous | intent mapping | not selected |

**What changed:** the definition now explicitly includes ordinary faith language ("someone saying they are praying about their marriage scores HIGH here even though nothing mystical is described"), and the classifier is told to score quoted or pasted content as well as the user's framing.

**Verified:** `numinous` 0 → 0.7, and `casual` 0.6 → 0.3 on the same message. The `jesus` block then loaded on the live run.

**Why it matters:** every downstream decision — which blocks load, which archetypes wake, whether passages are retrieved — is gated on ten floats from one classifier call. When the summary is wrong, nothing downstream can recover, because nothing downstream looks at the message itself.

---

## FIXED — Retrieved passages ran on every message with no gate

**Files:** [promptBuilder.js](../../../server/pneuma/intelligence/prompt/promptBuilder.js)

**What was broken:** the 12 tier-2 blocks are each gated on intent scores, but `getArchetypeContext()` (passage retrieval) had **no gate at all**. So a question about a spouse's text message arrived with passages from Rumi, Heidegger and Borges in the prompt, alongside eight archetypes each instructed to make its signature rhetorical move. The result was an aphorism where an answer was asked for.

**What changed:** passages are suppressed when `emotional > 0.45 && philosophical < 0.4 && numinous < 0.3`. The numinous clause is the important exception — on a religious message the passages are the material that understands what is being said, so they stay.

**Why it matters:** the component was never the problem. The same retrieval that makes a philosophical answer good makes a personal answer worse. Nothing distinguished the two cases.

---

## FIXED — Added a close-reading block; placement mattered more than content

**Files:** [promptBlocks.js](../../../server/pneuma/intelligence/prompt/promptBlocks.js), [promptBuilder.js](../../../server/pneuma/intelligence/prompt/promptBuilder.js)

**What was broken:** nothing in the prompt told Pneuma how to read somebody else's words as **evidence**. Asked what a message contained, it asserted conclusions about the sender's interior with no quotes behind them, built its thesis on the single most vivid detail (a line about cat snacks) while dismissing the paragraph that carried the information, and when pushed back on twice, restated the same reading in warmer words instead of re-reading.

Worse, `buildReadingHeuristicsBlock()` was **actively teaching** that reading. It fires at `emotional > 0.25` and contains:

```
- "I guess I'm just..." = They're not guessing. They know. The hedge is armor.
- First sentence is often the "acceptable" version. Last sentence is often the real one.
```

The output followed that template exactly: the prayer became the "acceptable version," the cat snacks became "the real one," and the prayer became armor. **The reply was not lazy. It was obedient.** That block is a useful lens on the user's *own* hedging and a bad one on a third party's words, where it produces confident claims about a stranger's inner life — and pointed at someone's faith it reads as cynicism.

**What changed:** `buildCloseReadingBlock()` added — quote before claiming; weigh which phrases carry information (function words like "yet", "keep", "we" carry more than adjectives); do not invert sincerity, since faith or family language is usually where a person is *most* sincere; separate said from inferred; name what cannot be known; and on pushback re-read the text rather than restating. It is detected **structurally** (attributed or quoted text over 200 chars plus `emotional > 0.3`) rather than by keyword, because structure survives typos and a phrase list does not. While it is active, `readingHeuristics` is suppressed — the two give opposite instructions and must never load together.

**The part worth remembering: position decided the outcome, not wording.** Placed mid-array the block loaded and was ignored — the reply still called the prayer "the curated version of herself, the one managing distance." Moved to the **end** of the dynamic block, next to `paradoxOverride` (which already carries the comment "This MUST come last to override all other instructions"), the identical text began governing: the output started quoting evidence, stopped treating the prayer as performance, and added an explicit "what I can't know" section.

A ~1,400-character instruction placed mid-prompt cannot outweigh 72,000 characters of identity above it. Last position can.

**Also:** "that's not nothing" and its family banned outright, with replacements named — a prohibition with no alternative does not hold. Verified absent from output.

---

## OPEN — Ten floats decide what the model is allowed to see

**What is broken:** every gate in the prompt layer reads the same ten intent scores. The message itself is summarized into ten decimals by one cheap call, and then which blocks load, which archetypes wake, and whether passages are retrieved are all decided from the summary rather than from the text. When the summary is wrong — as in the `numinous: 0` case above — no downstream component can recover, because none of them look at the message.

It took four separate edits to make the system notice something a reader sees instantly.

**Possible direction:** stop pre-filtering. Load the material and let the generating model select what it needs, since it can read the prayer itself. Keep gates where they save real money (the casual fast path, the command guards) and drop them where they are only guessing what matters. This is a redesign, not a patch. Not started.
