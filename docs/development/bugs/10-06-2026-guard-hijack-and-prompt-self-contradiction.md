# 10-06-2026 — a guard ate the request, and the prompt taught the tic it forbids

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
