# HARNESS.md — Pablo's Development Harness

> **What this document is.** The single authoritative reference for the tooling I built
> around Claude Code, plus the harness inside Pneuma itself. It replaces the overlapping
> coverage that was split across `docs/portfolio/claude-code-tooling.md` and the earlier,
> shorter `docs/harness/HARNESS.md`.
>
> **Consolidated 2026-11-30.** Everything below was verified against the live
> configuration in `~/.claude/` and the actual source in this repository on that date.
> Where the previous documents were wrong, the correction is recorded in **Part 3** rather
> than quietly fixed — the corrections are themselves worth being able to explain.
>
> **Nothing was deleted.** `docs/portfolio/claude-code-tooling.md` and
> `docs/development/SCRIPTS.md` are still in place. The pre-consolidation version of this
> file was preserved alongside it.
>
> **Two different things are both called "the harness."** Keep them apart in your head,
> because an interviewer will ask about one and you should know which:
>
> | | Subject | Where |
> | --- | --- | --- |
> | **Part 1** | The harness around **me writing code** — Claude Code hooks, scripts, commands | `~/.claude/` |
> | **Part 2** | The harness around **the model** — what turns a stateless API into Pneuma | `server/pneuma/` |

---

## Contents

- [Part 1 — The development harness (Claude Code)](#part-1)
  - [1.1 The mental model](#11)
  - [1.2 Inventory — every file](#12)
  - [1.3 The hooks, one by one](#13)
  - [1.4 The scripts](#14)
  - [1.5 The custom command](#15)
  - [1.6 The global standards file](#16)
  - [1.7 Project-specific rules: `.archrules.json`](#17)
  - [1.8 Test results](#18)
  - [1.9 Known limitations](#19)
- [Part 2 — Pneuma's own harness (around the model)](#part-2)
- [Part 3 — Corrections made during consolidation](#part-3)
- [Part 4 — How to say it in the interview](#part-4)
- [Part 5 — Plain-language version (hiring manager / About Me)](#part-5)

---

<a name="part-1"></a>
# Part 1 — The development harness (Claude Code)

<a name="11"></a>
## 1.1 The mental model

**Plain English.** Claude Code is fast and usually right, but "usually" is the problem. It
can leave a hardcoded key in a file, corrupt a function during a big edit, or add an import
that quietly wrecks the architecture. I don't want to catch those by remembering to look. So
I built a layer that checks automatically, every time, in every project.

**Technical framing.** Claude Code exposes lifecycle events — `PreToolUse` fires before a
tool runs, `PostToolUse` fires after. A hook is a shell command bound to an event and
filtered by a matcher (which tool it applies to). The hook receives a JSON object on stdin
describing the tool call, and its **exit code is the control signal**: `0` means proceed,
`2` means block and surface the message to Claude.

**The three layers, in order of how much they trust the model:**

| Layer | Trust | Mechanism |
| --- | --- | --- |
| **Prevent** | Lowest — stop it before it happens | `PreToolUse` guard: the `.env` read block |
| **Verify** | Medium — let it happen, check immediately | 9 `PostToolUse` hooks: security, format, types, lint, architecture, embedding cost |
| **Review** | Highest — on demand, when I ask | `/audit` slash command, `/security-audit` |

**The principle that ties it together, and the sentence worth memorising:**

> **A fallback convincing enough to look like success is an observability bug, not a safety
> feature.**

That is not abstract. It is the lesson from three real incidents in this codebase, all
documented below: a prompt block that was undefined for weeks while a canned fallback
served replies that read as genuine; a RAG index that loaded zero passages and kept
answering; and my own architecture-diagram script, which tracked six files that no longer
existed and kept emitting a plausible graph of a codebase that had moved.

<a name="12"></a>
## 1.2 Inventory — every file

| Path | Kind | Purpose |
| --- | --- | --- |
| `~/.claude/settings.json` | config | Model choice, plugins, and all 9 hook definitions |
| `~/.claude/CLAUDE.md` | config | Standing coding standards injected into every session |
| `~/.claude/commands/audit.md` | command | The `/audit` slash command |
| `~/.claude/scripts/security_audit.py` | script | Secret/injection/XSS scanner |
| `~/.claude/scripts/arch_validate.py` | script | **NEW** — architectural boundary validator |
| `~/.claude/scripts/arch_diagram.py` | script | **REPAIRED** — auto-regenerating call graph |
| `~/.claude/scripts/embedding_cache_check.py` | script | **NEW** — warns on uncached embedding generation |
| `~/.claude/scripts/build-study-bundle.sh` | script | Bundles docs for pasting into another LLM |
| `~/.claude-audit.log` | output | Rolling log of every file edit, capped at 500 lines |
| `<project>/.archrules.json` | config | **NEW** — per-project architecture rules |
| `<project>/data/*_embeddings.json` | output | Cached embedding vectors (gitignored) |
| `<project>/security-audit.log` | output | Appended security audit reports |
| `<project>/docs/architecture/callgraph.md` | output | Generated Mermaid dependency graph |

**Count: 10 hooks — 1 `PreToolUse` + 9 `PostToolUse`.** (The earlier tooling document said
six, then "a seventh." Both were wrong; see Part 3.)

<a name="13"></a>
## 1.3 The hooks, one by one

Every hook below is quoted from `~/.claude/settings.json` as it actually exists. All of
them are bound to `PostToolUse` with matcher `Edit|Write|MultiEdit` except the first.

---

### Hook 1 — `.env` read guard

- **What it does.** Refuses to let Claude read any file whose name starts with `.env`.
- **When it runs.** `PreToolUse`, matcher `Read` — *before* the read happens.
- **Why it exists.** This is the one hook that must be preventive rather than corrective.
  Once a secret is in the context window it has been disclosed; checking afterwards is
  useless. It is also the one case where I don't want to rely on remembering to tell Claude
  "don't look at that."
- **How the block works.** `sys.exit(2)`. Exit code 2 is Claude Code's "deny this tool
  call and show the message" signal — distinct from `0` (allow) and `1` (the hook itself
  errored).

**Implementation:**

```python
python3 -c "
import sys, json
try:
    data = json.load(sys.stdin)
    path = data.get('tool_input', {}).get('file_path', '')
    if '.env' in path.split('/')[-1] and path.split('/')[-1].startswith('.env'):
        print('Blocked: reading .env files is not allowed.')
        sys.exit(2)
except: pass
"
```

- **Practical example.** I ask "read server/.env and tell me which keys are set."
  The read never executes; Claude receives `Blocked: reading .env files is not allowed.`
  and has to ask me instead.
- **Known limitations.**
  - Only matches the **basename**, and only a `.env` prefix. A secrets file named
    `config/secrets.yaml`, `credentials.json`, or `env.production` passes straight through.
  - Only guards the `Read` tool. `Bash` is not matched, so `cat server/.env` is not
    blocked. **This is the biggest hole in the whole harness** — worth saying out loud
    before an interviewer finds it.
  - The bare `except: pass` means a malformed payload fails open (allows the read).

---

### Hook 2 — Security audit

- **What it does.** Runs `security_audit.py` against the file that was just written.
- **When it runs.** `PostToolUse`, after every `Edit`/`Write`/`MultiEdit`.
- **Why it exists.** The always-on layer. `/security-audit` exists for when I ask; this
  exists for when I forget to. It propagates the script's exit code, so a CRITICAL finding
  surfaces to Claude as a blocking message rather than a log line I might scroll past.

**Implementation:**

```python
python3 -c "
import sys, json, os, subprocess
try:
    data = json.load(sys.stdin)
    path = data.get('tool_input', {}).get('file_path', '')
    if not path or not os.path.exists(path): sys.exit(0)
    script = os.path.expanduser('~/.claude/scripts/security_audit.py')
    r = subprocess.run(['python3', script, path])
    sys.exit(r.returncode)
except SystemExit as e: sys.exit(e.code)
except: pass
"
```

- **Practical example.** Claude writes `const apiKey = "sk-ant-api03-xxxxxxxx...";` into a
  config file. The hook fires, the script returns a CRITICAL `EXPOSED_KEY`, and the finding
  appears immediately — in the same turn as the edit, not at commit time.
- **Known limitations.** Regex-based, so it reasons about text and not meaning: a key built
  by concatenation (`"sk-" + rest`) is invisible to it. It only ever sees the **one file
  just edited**, never the diff or the repo. And it cannot see `.env` files — which is
  correct, but means it can't verify they're gitignored.

---

### Hook 3 — Prettier auto-format

- **What it does.** Runs `npx prettier --write` on the edited file.
- **When it runs.** `PostToolUse`, for `.js .jsx .ts .tsx .css .json .html`.
- **Why it exists.** Removes formatting from the review surface entirely. I never think
  about it and never diff against it.

**Implementation:**

```python
python3 -c "
import sys, json, subprocess, os
try:
    data = json.load(sys.stdin)
    path = data.get('tool_input', {}).get('file_path', '')
    if path and os.path.exists(path):
        ext = os.path.splitext(path)[1]
        if ext in ['.js', '.jsx', '.ts', '.tsx', '.css', '.json', '.html']:
            subprocess.run(['npx', 'prettier', '--write', path], capture_output=True)
except: pass
"
```

- **Practical example.** Claude writes a JSX block with inconsistent indentation; by the
  time it reports back, the file on disk is already formatted.
- **Known limitations.** `capture_output=True` with no exit-code check means this hook is
  **entirely silent** — if `prettier` isn't installed, or the file has a syntax error it
  can't parse, nothing is reported and the file is left unformatted. It also rewrites the
  file *after* the security audit read it, so in principle the audited bytes and the final
  bytes differ (harmless for formatting, but worth knowing).

---

### Hook 4 — TypeScript type check

- **What it does.** Walks up from the edited file to the nearest `tsconfig.json` and runs
  `npx tsc --noEmit` from there.
- **When it runs.** `PostToolUse`, only for `.ts`/`.tsx`.
- **Why it exists.** A type error introduced by an edit should surface in the same turn as
  the edit, while the reasoning is still in context — not on the next build.

**Implementation:**

```python
python3 -c "
import sys, json, subprocess, os
try:
    data = json.load(sys.stdin)
    path = data.get('tool_input', {}).get('file_path', '')
    if not path.endswith(('.ts', '.tsx')): sys.exit(0)
    cur = os.path.dirname(os.path.abspath(path))
    while True:
        if os.path.exists(os.path.join(cur, 'tsconfig.json')): break
        nxt = os.path.dirname(cur)
        if nxt == cur: sys.exit(0)
        cur = nxt
    r = subprocess.run(['npx', 'tsc', '--noEmit'], cwd=cur, capture_output=True, text=True, timeout=30)
    out = (r.stdout + r.stderr).strip()
    if out: print('[tsc]', out)
    sys.exit(r.returncode)
except SystemExit as e: sys.exit(e.code)
except Exception as e: print('[tsc hook error]', e)
"
```

- **Practical example.** Claude changes a function's return type; `tsc` reports the three
  call sites that no longer compile, prefixed `[tsc]`.
- **Known limitations.** Checks the **whole project**, not the file, so it is the slowest
  hook — a 30-second timeout, and on a large project it will hit it. **It does nothing in
  Pneuma**, which is plain JavaScript with no `tsconfig.json`. It is inherited
  infrastructure for other projects.

---

### Hook 5 — ESLint

- **What it does.** Finds the nearest ESLint config (flat *or* legacy) and lints the edited
  file.
- **When it runs.** `PostToolUse`, for `.js .jsx .ts .tsx`.
- **Why it exists.** Catches unused imports, undefined variables, and hook-rule violations
  at edit time.
- **The detail worth pointing at.** It detects which config format is present and sets
  `ESLINT_USE_FLAT_CONFIG=false` only when a legacy config exists without a flat one. That
  is a compatibility shim for ESLint 9's config migration — small, but it's the kind of
  thing that makes a hook work across projects of different ages instead of only the newest.

**Implementation:**

```python
python3 -c "
import sys, json, subprocess, os
try:
    data = json.load(sys.stdin)
    path = data.get('tool_input', {}).get('file_path', '')
    if not path.endswith(('.js', '.jsx', '.ts', '.tsx')): sys.exit(0)
    if not os.path.exists(path): sys.exit(0)
    configs = ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs', '.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', '.eslintrc.yaml', '.eslintrc.yml']
    cur = os.path.dirname(os.path.abspath(path))
    root = None
    while True:
        if any(os.path.exists(os.path.join(cur, c)) for c in configs):
            root = cur
            break
        nxt = os.path.dirname(cur)
        if nxt == cur: break
        cur = nxt
    if not root: sys.exit(0)
    env = {**os.environ}
    flat = any(os.path.exists(os.path.join(root, c)) for c in ['eslint.config.js', 'eslint.config.mjs', 'eslint.config.cjs'])
    legacy = any(os.path.exists(os.path.join(root, c)) for c in ['.eslintrc', '.eslintrc.js', '.eslintrc.cjs', '.eslintrc.json', '.eslintrc.yaml', '.eslintrc.yml'])
    if legacy and not flat: env['ESLINT_USE_FLAT_CONFIG'] = 'false'
    r = subprocess.run(['npx', 'eslint', path], cwd=root, capture_output=True, text=True, timeout=30, env=env)
    out = (r.stdout + r.stderr).strip()
    if out: print('[eslint]', out)
    sys.exit(r.returncode)
except SystemExit as e: sys.exit(e.code)
except Exception as e: print('[eslint hook error]', e)
"
```

- **Practical example.** I ran this against Pneuma's client and it reported 10 pre-existing
  errors (unused vars, a fast-refresh violation). Because it runs per-edit, I could confirm
  my own changes introduced **zero** new ones — the count stayed at 10 before and after.
- **Known limitations.** Exits non-zero on any violation, so on a codebase with existing
  lint debt (like this one) it reports the same pre-existing errors on every edit to those
  files. There is no "only new problems" mode.

---

### Hook 6 — Stylelint

- **What it does.** Lints the edited stylesheet if the project has a Stylelint config.
- **When it runs.** `PostToolUse`, for `.css .scss .sass`.
- **Why it exists.** Same reasoning as ESLint, for styles.

**Implementation:**

```python
python3 -c "
import sys, json, subprocess, os
try:
    data = json.load(sys.stdin)
    path = data.get('tool_input', {}).get('file_path', '')
    if not path.endswith(('.css', '.scss', '.sass')): sys.exit(0)
    if not os.path.exists(path): sys.exit(0)
    configs = ['stylelint.config.js', 'stylelint.config.mjs', 'stylelint.config.cjs', '.stylelintrc', '.stylelintrc.json', '.stylelintrc.yaml', '.stylelintrc.yml', '.stylelintrc.js', '.stylelintrc.cjs']
    cur = os.path.dirname(os.path.abspath(path))
    root = None
    while True:
        if any(os.path.exists(os.path.join(cur, c)) for c in configs):
            root = cur
            break
        nxt = os.path.dirname(cur)
        if nxt == cur: break
        cur = nxt
    if not root: sys.exit(0)
    r = subprocess.run(['npx', 'stylelint', path], cwd=root, capture_output=True, text=True, timeout=30)
    out = (r.stdout + r.stderr).strip()
    if out: print('[stylelint]', out)
    sys.exit(r.returncode)
except SystemExit as e: sys.exit(e.code)
except Exception as e: print('[stylelint hook error]', e)
"
```

- **Practical example.** Inert in Pneuma — there is no Stylelint config, so it exits 0
  immediately. It is there for projects that have one.
- **Known limitations.** No config means no checking, silently. Pneuma has ~111 KB of CSS
  going completely unlinted and this hook will never say so.

---

### Hook 7 — Edit log + design nudge

- **What it does.** Two things. Appends `<ISO timestamp> <path>` to `~/.claude-audit.log`,
  trimming it to the last 500 lines. Then prints a one-line reminder that Claude reads.
- **When it runs.** `PostToolUse`, every edit, regardless of file type.
- **Why it exists.** The log answers "what did I actually touch in that session?" The
  printed line is the interesting half: it is a **standing instruction delivered as hook
  output**, so every single edit is followed by a prompt to check the change for single
  responsibility and over-engineering. It enforces the design standards from
  `~/.claude/CLAUDE.md` at the moment of the edit rather than hoping they survive in context.

**Implementation:**

```python
python3 -c "
import sys, json, os, datetime
try:
    data = json.load(sys.stdin)
    path = data.get('tool_input', {}).get('file_path', 'unknown')
    log = os.path.expanduser('~/.claude-audit.log')
    ts = datetime.datetime.now().isoformat()
    with open(log, 'a') as f: f.write(ts + ' ' + path + '\n')
    with open(log, 'r') as f: lines = f.readlines()
    if len(lines) > 500:
        with open(log, 'w') as f: f.writelines(lines[-500:])
    print('Check this change - single responsibility? Avoids over-engineering? Consistent with codebase?')
except: pass
"
```

- **Practical example.** After an edit the log gains
  `2026-11-30T16:22:41.183 /Users/.../promptBuilder.js`, and Claude sees
  `Check this change - single responsibility? Avoids over-engineering? Consistent with codebase?`
- **Known limitations.** The log stores only timestamp and path — no diff, no tool name, no
  session id, so it cannot reconstruct *what* changed. The 500-line trim rewrites the whole
  file on every edit. And the nudge is advisory: nothing verifies Claude acted on it.

---

### Hook 8 — Architecture diagram

- **What it does.** Regenerates `docs/architecture/callgraph.md` as a Mermaid dependency
  graph parsed from real import statements.
- **When it runs.** `PostToolUse`, but the script itself exits immediately unless the edited
  file is one of the 15 tracked architecture files.
- **Why it exists.** An architecture diagram drawn by hand is wrong within a week. This one
  is derived from the imports that actually exist, so it cannot drift from the code — *as
  long as its tracked-file list is right*, which is exactly where it failed (see 1.4).

**Implementation:**

```python
python3 ~/.claude/scripts/arch_diagram.py
```

- **Practical example.** Editing `fusion.js` prints
  `[arch-diagram] docs/architecture/callgraph.md regenerated — 20 edges (was 13), triggered by core/fusion.js`.
  The edge-count delta is the signal: if a number changes when I didn't intend to change
  the architecture, I added a dependency I didn't mean to add.
- **Known limitations.** The tracked list is **hand-maintained**, which is precisely how it
  broke. It only covers `server/pneuma/` — the client, routes, lib and stores are absent. It
  shows that A imports B, never how often or why.

---

### Hook 9 — Architecture validation  **(NEW)**

- **What it does.** Checks whether the imports in the edited file are *allowed to exist*
  under the project's declared architecture: circular dependencies, forbidden boundaries,
  wrong dependency direction.
- **When it runs.** `PostToolUse`, for `.js .jsx .mjs .cjs .ts .tsx .py`. Silent unless the
  project has an `.archrules.json`.
- **Why it exists.** This is the gap the other hooks left. `security_audit.py` judges a
  file's **content**. `arch_diagram.py` **draws** the dependency graph. Neither one
  **judges** the graph. Nothing in the harness could answer "should this import exist?" —
  so architectural decay was invisible until someone read the whole tree. It is also the
  one check that encodes decisions I made, rather than universal rules: that `archetypes/`
  is a leaf, that `prompt/` calls `selection/` and not the reverse.

**Implementation:**

```python
python3 -c "
import sys, json, subprocess, os
try:
    data = json.load(sys.stdin)
    path = data.get('tool_input', {}).get('file_path', '')
    if not path or not os.path.exists(path): sys.exit(0)
    if not path.endswith(('.js','.jsx','.mjs','.cjs','.ts','.tsx','.py')): sys.exit(0)
    script = os.path.expanduser('~/.claude/scripts/arch_validate.py')
    if not os.path.exists(script): sys.exit(0)
    subprocess.run(['python3', script, path], timeout=20)
except Exception: pass
sys.exit(0)
"
```

- **Practical example.** Editing `archetypeFusion.js` prints:

```
[arch-validate] architectural findings in server/pneuma/archetypes/archetypeFusion.js  (warn-only)

  FORBIDDEN-BOUNDARY  (1 site)
    rule   "pneuma/archetypes" must not import "pneuma/memory"
    why    archetypes/ is the data layer - archetype definitions, depth frameworks,
           tension tables. It should be a leaf that anything can read.
           archetypeFusion.js reaches into memory/vectorMemory.js for getEmbedding +
           cosineSimilarity, which makes the data layer depend on storage.
    fix    Move getEmbedding/cosineSimilarity into a shared module both layers may
           import (services/ or a new embedding module), then have archetypes/ import
           that instead of memory/.
    at     server/pneuma/archetypes/archetypeFusion.js:13   ../memory/vectorMemory.js
           ->  server/pneuma/memory/vectorMemory.js

  1 rule(s) broken across 1 site(s). 128 first-party import edges scanned.
  Warn-only: nothing was blocked.
```

- **Known limitations.** Covered in full in 1.9.

---

### Hook 10 — Embedding cache check  **(NEW)**

- **What it does.** Warns when code generates embeddings inside a loop in a file that
  never reads a cache from disk.
- **When it runs.** `PostToolUse`, for `.js .jsx .mjs .cjs .ts .tsx .py`.
- **Why it exists.** It enforces the **Embedding Caching** standard in
  `~/.claude/CLAUDE.md`. Embeddings are deterministic — the same text and the same model
  always produce the same vector — so regenerating one is pure waste. This hook exists
  because of a real bug: `archetypeSelector.js` re-embedded 39 archetype essences through
  OpenAI on **every server boot**, roughly 60 seconds of sequential network calls, while
  the 1,394 philosophical passages in the same codebase were correctly cached. One cache
  existed; the other was never written. Nothing in the harness could see a cost that only
  shows up at startup.
- **How it avoids false positives.** It requires **two** signals, never one: the embedding
  call must be inside a loop, *and* the file must contain no disk-cache read. A single
  embedding call (every query does one) is normal and never reported. A loop with a cache
  is normal and never reported.

**Implementation:**

```python
python3 -c "
import sys, json, subprocess, os
try:
    data = json.load(sys.stdin)
    path = data.get('tool_input', {}).get('file_path', '')
    if not path or not os.path.exists(path): sys.exit(0)
    if not path.endswith(('.js','.jsx','.mjs','.cjs','.ts','.tsx','.py')): sys.exit(0)
    script = os.path.expanduser('~/.claude/scripts/embedding_cache_check.py')
    if not os.path.exists(script): sys.exit(0)
    subprocess.run(['python3', script, path], timeout=15)
except Exception: pass
sys.exit(0)
"
```

- **Practical example.** Run against the pre-fix `archetypeSelector.js`:

```
[embedding-cache] possible uncached embedding generation  (warn-only)

  archetypeSelector.js:165
    call   const embedding = await getEmbedding(essence);
    rule   An embedding call inside a loop, in a file that never reads a cache.
    why    Embeddings are deterministic - same text + same model always gives the same
           vector. Regenerating them costs money and startup time every run.
    fix    Cache the vectors to disk. Key each entry by a sha256 of its source text and
           store the model name alongside, so you re-embed only on: missing, text
           changed, or model changed.
```

Against the current fixed version it is silent.

- **Test results — 8/8, 79 ms across the server tree.**

| Test | Expected | Result |
| --- | --- | --- |
| JS: embed in loop, no cache | flagged | PASS |
| JS: embed in loop **with** disk cache | silent | PASS |
| JS: single embed call, no loop | silent | PASS |
| Python: embed in loop, no cache | flagged | PASS |
| Embedding mentioned only in a comment | silent | PASS |
| Exits 0 even when flagging | exit 0 | PASS |
| **The real pre-fix `archetypeSelector.js`** | flagged | PASS |
| Current fixed code | silent | PASS |

**The test that mattered.** The first version of this hook **missed the actual bug it was
written for.** The pre-fix file contained the comment `// Cache for archetype embeddings`
above an in-memory object, and the cache-evidence regex matched the word "cache" in that
comment. Two fixes: strip comments before looking for evidence, and drop the bare word
"cache" from the pattern entirely — only real disk reads (`readFileSync`, `existsSync`,
`json.load`, redis, …) count now. **An in-memory variable is not a cache; it dies with the
process, which is exactly the cost being flagged.** Worth saying out loud: a check that
passes its own synthetic fixtures but misses the production bug is worse than no check,
because it manufactures confidence.

- **Known limitations.**
  - Heuristic, not semantic. A cache read in a *different* file than the loop reads as "no
    cache" and would warn.
  - 12-line lookback for the enclosing loop. An embedding call 200 lines inside a loop body
    is missed — deliberate, since a longer scan is where false positives come from.
  - Only knows the call shapes in its pattern list (`embeddings.create`, `getEmbedding`,
    `embed_query`, `embedDocuments`, `embed_content`, …). A custom wrapper name is invisible.
  - It cannot tell a *good* cache from a bad one. It checks that one exists, not that it
    invalidates on hash and model.

<a name="14"></a>
## 1.4 The scripts

### `security_audit.py` — the content scanner

**Plain English.** Reads one file and looks for the handful of mistakes that are expensive
and easy to miss: a password typed into the source, an API key pasted in, a database query
built by gluing strings together, a secret that will end up visible in the browser bundle.

**Technical.** Pattern-matching scanner, 7,653 bytes, three-tier output
(`CRITICAL` / `WARNING` / `PASSED`). Exits non-zero on CRITICAL so the calling hook can
surface it. Appends the full report to `security-audit.log` in the project root.

**The eight checks, verified against the script:**

| Severity | Code | What it looks for |
| --- | --- | --- |
| CRITICAL | `HARDCODED_SECRET` | `password`/`secret`/`api_key`/`apikey`/`auth_token`/`private_key`/`access_key` assigned a quoted literal of 8+ chars |
| CRITICAL | `EXPOSED_KEY` | Literal key shapes: `sk-…`, `sk-ant-…`, `AIza…`, `ghp_…` |
| CRITICAL | `SQL_INJECTION` | `query`/`execute`/`exec`/`prepare` containing `${…}`, or concatenated with `req.`/`user`/`input`/`param` |
| CRITICAL | `ENV_EXPOSED` | `process.env.X` in a client path, excluding `VITE_`/`REACT_APP_`/`NEXT_PUBLIC_` |
| WARNING | `EVAL_USAGE` | `eval(` or `new Function(` |
| WARNING | `ERROR_LEAK` | `res.send`/`res.json` containing `err.stack`/`err.message` |
| WARNING | `XSS_RISK` | `.innerHTML =` or `dangerouslySetInnerHTML` |
| WARNING | `UNVALIDATED_INPUT` | `res.send`/`json`/`render` containing `req.body`/`params`/`query` |

**The false-positive handling is the part worth explaining**, because it is the hard part of
writing a scanner anyone will actually leave switched on:

- `SKIP_PATTERNS` — a hit is ignored if the line also contains `example`, `placeholder`,
  `your_`, `test_`, `dummy`, `xxx`, `todo`, `fixme`, or `<insert`. This is what stops
  `.env.example` and template files screaming on every edit.
- `is_client_path()` — the `process.env` check only fires on client code, because
  `process.env` on a server is correct and normal.
- `is_test_path()` — some checks are suppressed in test files.
- `max_hits=3` per pattern, so one bad file can't produce a hundred lines of output.

**Practical example.** Running it across Pneuma produced the 347 KB `security-audit.log` in
the project root. The genuine finding it supports: `ENV_EXPOSED` is exactly the check that
matters for this repo's client, where a non-`VITE_` env var would be baked into the public
bundle.

**Known limitations.** Textual, not semantic — `const k = "sk-" + tail` is invisible. It
sees one file, never the diff or the repo, so it cannot tell a *new* secret from one that
has been committed for months. It cannot read `.env` files (hook 1 blocks that), so it can
never verify they are gitignored. And it has no concept of severity-by-context: a
hardcoded password in a test fixture is reported identically to one in production code.

---

### `arch_validate.py` — the architecture validator  **(NEW, 2026-11-30)**

**Plain English.** Every project has rules about what is allowed to use what. The data layer
shouldn't call business logic. Two modules shouldn't import each other in a loop. Those
rules usually live in someone's head, so they rot. This script writes them down and checks
them on every edit.

**Technical.** 475 lines of Python, no dependencies. Builds the real import graph, then
reports three classes of violation.

**The design decision that matters most — rules are derived, not imposed.** Most
architecture linters make you adopt their opinion (hexagonal, clean, MVC). This one has no
opinion. `--init` reads the project's **actual** import graph and writes the observed
dependency directions into `.archrules.json` as the allow-list. Your current architecture
becomes the baseline, so a violation means *"this edge is new"* rather than *"this doesn't
match a pattern you never chose."* You then tighten it by hand: delete an entry you think
was accidental and it becomes a violation; add a `forbid` entry with a reason and a fix for
the rules you want named out loud.

**What it detects:**

| Class | Meaning |
| --- | --- |
| `forbidden-boundary` | An explicitly banned layer→layer edge, reported with your own reason and fix text |
| `undeclared-direction` | An edge whose direction is not in the allow-list — i.e. new |
| `cycle-file` | Module A imports B which imports A (directly or through a chain) |
| `cycle-layer` | The same, one level up, between layers |

**How it works, in five steps:**

1. **Find the rules.** Walk up from the edited file looking for `.archrules.json`. Not
   found → exit 0 silently. This is what makes one global script safe to run everywhere.
2. **Parse imports.** JS/TS: `import`, `export … from`, `require()`, dynamic `import()`.
   Python: `import x` and `from x import y`.
3. **Resolve to real files.** Relative paths, Node subpath aliases (`#prompt/…`), and
   Python dotted modules. **A specifier that doesn't resolve to a file that exists is
   skipped** — that single rule is the main false-positive guard, because it is what makes
   `import express` and `import os` invisible without needing a list of package names.
4. **Map file → layer** by longest-prefix match, so `intelligence/llm` beats `intelligence`.
5. **Compare and report** with file, line, offending import, rule, why, and fix.

**Practical example — the real output on this repo:**

```
FORBIDDEN-BOUNDARY  (1 site)
  rule   "pneuma/intelligence/selection" must not import "pneuma/intelligence/prompt"
  why    Direction should be one-way: prompt/ assembles and calls selection/ to decide
         who is in the room. archetypeContext.js imports _isMathRequest from
         prompt/promptBlocks.js, which closes the loop into a prompt <-> selection cycle.
  fix    _isMathRequest is a pure message classifier, not a prompt block. Move it to a
         neutral module (input/ or a small classifiers module) that both prompt/ and
         selection/ may import.
  at     server/pneuma/intelligence/selection/archetypeContext.js:26
         #prompt/promptBlocks.js  ->  server/pneuma/intelligence/prompt/promptBlocks.js
```

**Commands:**

```bash
arch_validate.py --init server   # derive .archrules.json from the real graph
arch_validate.py                 # validate the whole project
arch_validate.py <file>          # validate one file (what the hook does)
arch_validate.py --strict        # exit 1 on violations instead of 0
```

**Safety properties, deliberate:**

- **Warn-only by default.** Always exits 0 unless `--strict` or `"strict": true`. A new
  checker that blocks edits on day one gets switched off by day two.
- **Cannot break an edit.** The whole `main()` is wrapped so any unexpected exception
  prints one line and exits 0.
- **Fast.** 82 ms across 128 import edges on this repo.
- **Silent where it has nothing to say.** No rules file, non-source file, or clean file →
  no output at all.

---

### `embedding_cache_check.py` — the embedding cost check  **(NEW, 2026-12-01)**

**Plain English.** Turning text into numbers costs money every time you do it, and the
answer never changes for the same text. This checks that you are saving those numbers
instead of buying them again on every restart.

**Technical.** 191 lines of Python, no dependencies. Finds embedding call sites, decides
whether each sits inside a loop, and checks the file for a disk-cache read. Reports only
when both conditions hold. Always exits 0.

**The standard it enforces** (`~/.claude/CLAUDE.md`, "Embedding Caching"): cache to disk,
and invalidate on exactly three things — **missing**, **source text changed** (sha256 of
the text), **model changed** (stored alongside; a model change invalidates everything,
because vectors from two models are not comparable). Never invalidate on time: an
embedding does not go stale.

**Reference implementation it points at:**
`server/pneuma/intelligence/selection/archetypeSelector.js` — `essenceHash()`,
`loadEssenceCache()`, `saveEssenceCache()`, and the reuse branch in
`initializeArchetypeEmbeddings()`. Measured result of adding it: cold boot embeds 39,
**warm boot reuses 39, embeds 0, in 0.01s** — down from ~60s of sequential OpenAI calls on
every single boot.

**Known limitations.** See Hook 10 above — same script, same caveats.

---

### `arch_diagram.py` — the call graph  **(REPAIRED, 2026-11-30)**

**Plain English.** Draws a picture of which files use which, straight from the imports, and
rewrites it whenever I touch an architecture file. A hand-drawn diagram is wrong in a week;
this one can't be, because it reads the code.

**Technical.** Parses imports across 15 tracked files, resolves them, emits Mermaid to
`docs/architecture/callgraph.md` with the changed file's exports and an edge-count delta.

**It was silently broken, and this is the best story in the harness.** The
2026-09-28 refactor split `intelligence/` into four folders and renamed
`innerMonologue.js` to `preResponseDebate.js`. `ARCH_FILES` was never updated. So **6 of 13
tracked paths pointed at files that no longer existed.** The script kept running, kept
printing a plausible edge count, and kept writing a valid-looking Mermaid diagram — of a
codebase that had moved. `callgraph.md` sat at 12 edges, unchanged since 2026-10-06, and
nothing anywhere said a word.

**Four separate bugs, all found and fixed:**

| # | Bug | Fix | Effect |
| --- | --- | --- | --- |
| 1 | 6 of 13 tracked paths dead after the folder split and rename | Updated to real paths; expanded to 15 to include `promptBuilder.js` and `archetypeContext.js` | the `intelligence/` layer reappeared |
| 2 | No warning when a tracked path vanished | Added `warn_dead_tracked_paths()`, which prints a `WARNING` naming each missing file | it can never silently degrade again |
| 3 | `resolve_import()` didn't understand `#prompt/` subpath aliases | Added `SUBPATH_ALIASES` | aliased edges resolvable |
| 4 | The import regex required a leading dot: `(\.[^'"]+)` | Changed to `([.#][^'"]+)` | **aliased imports now reach the resolver at all** |

Bugs 3 and 4 were layered — fixing the resolver alone changed nothing, because the regex
was discarding aliased imports before the resolver ever saw them. The edge count only moved
once both were fixed.

**Result: 12 edges (wrong) → 20 edges (correct).** The graph now shows the actual pipeline
spine, which it had never shown before:

```
responseEngine -> llm -> promptBuilder -> archetypeContext -> archetypeSelector
                                       -> archetypeRAG
                                       -> preResponseDebate
                                       -> thinkerDeep
```

**Practical example.** `[arch-diagram] docs/architecture/callgraph.md regenerated — 20
edges (was 13), triggered by core/fusion.js`. If that number changes when I didn't mean to
change the architecture, I added a dependency I didn't intend.

**Known limitations.** The tracked list is still hand-maintained — now with a loud warning,
but still manual. Only `server/pneuma/` is covered; client, routes, lib and stores are
absent. It records that A imports B, not how many times or why. It has no awareness of
dynamic `import()` or `require()`.

---

### `build-study-bundle.sh` — doc bundler

**What it does.** Concatenates selected project docs into one paste-ready file for an
external LLM. **When.** Manually. **Why.** ChatGPT can't see the repo, so the bundle is how
context gets to it — the same reason `INTERVIEW_CONTEXT.md` and `INTERVIEW_SOURCE.md` carry
a "you cannot see this repository" preamble. **Limitation.** Not wired to any hook, so the
bundle is stale the moment a doc changes. `scripts/build-study-bundle.sh` in this repo is a
project-local copy and is currently untracked.

> Project build/ingest scripts (`ingest_passages.py`, `smoke-test.mjs`,
> `backfill_embeddings.mjs`, `migrate_mongo_db.mjs`) are a **different subject** — the data
> pipeline, not the dev harness. They are documented in
> `docs/development/SCRIPTS.md`, which is unchanged.

<a name="15"></a>
## 1.5 The custom command

### `/audit` and `/audit <filename>`

**File:** `~/.claude/commands/audit.md`. A markdown file in `~/.claude/commands/` becomes a
slash command whose body is injected as the prompt; `$ARGUMENTS` interpolates what I typed
after it.

**What it does.** Structured design review of one file or the whole project, on six fixed
dimensions: what the file does, over-engineering, redundancy, bloated responsibilities, dead
code, inconsistent patterns. Ends with a high/medium/low priority list.

**Why it exists.** The hooks catch mechanical problems — a secret, a type error, a bad
import. None of them can answer "is this file doing too much?" That needs judgment, so it is
a prompt rather than a script, and it is **read-only on purpose**: the file ends with *"Do
not refactor. Do not rewrite. Report only."* When I want to understand the state of
something, an assistant that starts changing it is actively unhelpful.

**Implementation (the operative lines):**

```markdown
You are auditing this project. Read and analyze only — do not modify any files.
If a file argument was provided ($ARGUMENTS), audit only that file.
...
1. What the file does  2. Over-engineering  3. Redundancy
4. Bloated responsibilities  5. Dead code  6. Inconsistent patterns
...
Do not refactor. Do not rewrite. Report only.
```

**Practical example — the real catch.** `/audit llm.js` found that
`buildLinguisticBlock()` had its template literal opened and never closed. Every line after
it was being swallowed as string content instead of parsed as code, and the server failed
with `SyntaxError: Invalid or unexpected token` pointing roughly **400 lines past** the
actual damage. The audit found the gap structurally, recovered the body from `git show
HEAD`, and restored it. **Neither a linter nor grep finds that** — the file is valid
JavaScript, just not the JavaScript you meant. (Consistent with commit `479d5f4`.)

**Known limitations.** It is a prompt, so it is non-deterministic — two runs can surface
different issues. With no argument it reads every file in the project, which on this
codebase is expensive. And it has no memory between runs, so it re-reports things I've
already decided to live with.

### `/security-audit`

Defined in `~/.claude/CLAUDE.md` rather than as a command file. Runs `security_audit.py` on
recently edited files and presents the findings, with an explicit instruction not to suggest
committing while CRITICAL issues are unresolved. Same script as hook 2 — the difference is
scope and intent: the hook is one file automatically, this is several on demand.

<a name="16"></a>
## 1.6 The global standards file

`~/.claude/CLAUDE.md` (13,773 bytes) is injected into every session in every project. It is
the part of the harness that shapes behaviour rather than checking output. The sections:

| Section | What it enforces |
| --- | --- |
| GenAI Safety | A build-time checklist applied inline, not as a separate pass |
| `/security-audit` | The on-demand audit flow and the CRITICAL-blocks-commit rule |
| Security Auto-Hook | Documents hook 2 and what it catches |
| **Naming Discipline** | A name describes what a value holds now, not its history; one name across function boundaries; `get*` is a pure read, `generate*` calls an LLM; no unexplained legacy fallbacks |
| **Single Responsibility** | One file one job; orchestrators don't implement; extract at ~2 unrelated jobs, not at 1,000 lines; config lives apart from logic |
| **Build-with-me** | Ask before implementing new code: guided (I write it) or watch (you narrate each step) |
| **Plans Are Drafts** | Never carry a number out of a plan without checking it against the code; this applies to CLAUDE.md itself and to every "known issue" note |
| **File Layout** | Labeled sections in fixed order: IMPORTS → CONFIG → HELPERS → MAIN → START |
| **Conventions Before The Plan** | The standards apply before planning, and if a plan disagrees, the standards win |
| **Always The Correct Fix** | Lead with the real fix, mention a workaround only after it, never as the default |

**Why this belongs in a harness document.** These are the rules the mechanical checks
cannot express. "Don't name it `get*` if it mutates state" is not something a linter in my
setup validates — it is enforced by being in context on every turn, and reinforced by hook
7's nudge after every edit. The naming and single-responsibility sections are also the
direct cause of the refactors in this repo: the `llm.js` god-file split and the
`intelligence/` four-folder split both came out of the "extract at two unrelated jobs" rule.

**Known limitation.** It is instruction, not enforcement. Nothing fails when a rule is
broken. The architecture validator is the first piece of the harness that makes one of
these standards — separation of concerns — actually checkable.

<a name="17"></a>
## 1.7 Project-specific rules: `.archrules.json`

**Location.** `<project root>/.archrules.json`. In this repo: `/Users/pablodcordero/code/my-stuff/pneuma-ai/.archrules.json`.

**Why it is per-project.** The script is global so every project inherits it; the rules are
local because "the data layer must not import storage" is a fact about *this* architecture.
One global script, N local rule sets — and a project with no rules file gets silence rather
than someone else's opinions.

**The shape:**

| Key | Meaning |
| --- | --- |
| `root` | Directory to analyse — `"server"` here |
| `aliases` | Import prefix → real path. Auto-read from `package.json`'s `imports` field |
| `layers` | Layer name → path prefixes. One per directory that directly holds source |
| `allow` | Layer → layers it may import. **Derived from the real graph by `--init`** |
| `forbid` | Explicitly banned edges, each with `reason` and `fix` text |
| `detectCycles` | Report circular dependencies |
| `enforceAllowList` | Report undeclared directions |
| `undeclaredLayerMayImport` | `"nothing"` (a layer absent from `allow` is a leaf) or `"anything"` |
| `ignore` | Edges to exempt |
| `strict` | `false` → warn only |

**Pneuma's generated rules:** 20 layers, 4 aliases, 128 import edges observed.

**The three `forbid` rules I wrote by hand, and why each is real:**

1. **`pneuma/archetypes` must not import `pneuma/memory`.** `archetypes/` is the data layer
   — definitions, depth frameworks, tension tables — and should be a leaf anything can
   read. `archetypeFusion.js:13` reaches into `memory/vectorMemory.js` for `getEmbedding`
   and `cosineSimilarity`, making data depend on storage. *Fix:* move those two functions
   into a module both layers may import.

2. **`pneuma/intelligence/selection` must not import `pneuma/intelligence/prompt`.** The
   direction should be one-way — `prompt/` assembles and calls `selection/`. But
   `archetypeContext.js:26` imports `_isMathRequest` from `prompt/promptBlocks.js`, closing
   a `prompt ↔ selection` cycle. *Fix:* `_isMathRequest` is a message classifier, not a
   prompt block; move it somewhere neutral.

3. **`pneuma/memory` must not import `server`.** `db.js` (the Mongo singleton) sits at the
   server root next to `index.js`, so infrastructure shares a layer with the HTTP entry
   point. Four memory modules import `../../db.js`, producing a cycle through the entry
   layer. *Fix:* move it to its own infrastructure layer. **Note the trap:** moving it into
   `server/lib/` would **not** fix the cycle, because `lib/startupChecks.js` itself imports
   `selection/` and `retrieval/`.

**A fourth cycle is recorded but deliberately not forbidden.** `personality ↔ input`:
`personality.js:58-59` imports `input/synesthesia.js` and `input/userContext.js`, while
`userContext.js:19` imports `personality/language.js`. Which direction is *correct* there is
a genuine design decision, not an obvious error, so it is logged under `_knownCycles` and
left visible as a cycle finding rather than given a confident "fix" I haven't thought
through. **Being able to say "I left this one open because I don't know the answer yet" is
better than a rule I'd have to defend.**

<a name="18"></a>
## 1.8 Test results

He asked for the validator to be tested against known-valid and known-invalid examples. I
built a fixture project with a deliberately correct layering, then injected one fault at a
time.

**All 13 checks pass. Runtime: 82 ms across 128 edges.**

| # | Test | Expected | Result |
| --- | --- | --- | --- |
| 1 | Valid layered project | zero findings | PASS |
| 2a | `data` imports `domain` — exact line number | reports line 2 | PASS |
| 2b | Same — file-level cycle | `FILE CYCLE` | PASS |
| 2c | Same — layer-level cycle | `LAYER CYCLE` | PASS |
| 2d | Same — forbidden boundary named with my reason | rule + why + fix | PASS |
| 2e | Recommended fix present | fix text shown | PASS |
| 3 | `shared` imports `util`, absent from allow-list | `undeclared-direction` | PASS |
| 4 | **Python** — `data/repo.py` imports `domain.service` | forbidden boundary | PASS |
| 5a | Hook mode on a clean file | silent | PASS |
| 5b | Hook mode on a violating file | reports only that file | PASS |
| 6 | Project with no `.archrules.json` | silent, exit 0 | PASS |
| 7a | `--strict` | exit 1 | PASS |
| 7b | Warn-only default | exit 0 | PASS |
| 8 | `import os` (stdlib) | ignored | PASS |
| 9 | `import express` (npm) | ignored | PASS |
| 10 | `import type { X }` (TS type-only) | ignored | PASS |

**Two real bugs were found by these tests, which is the argument for writing them:**

- **Off-by-one line numbers.** The import regex starts with `(?:^|\n)`, so when it matched
  a newline the match began on the *previous* line and every reported line number was one
  too low. A validator that points at the wrong line is worse than none. Fixed with a
  `match_line()` helper that skips a leading newline before counting.
- **Test 3 passed when it should have failed.** A layer absent from `allow[]` was treated as
  *unconstrained*, so `shared → util` went unreported. For a leaf layer that is exactly
  backwards — leaves are what you most want locked down. Fixed with
  `undeclaredLayerMayImport`, which `--init` writes as `"nothing"` (safe, because `--init`
  lists every layer that currently has an edge) while defaulting to `"anything"` for a
  hand-written partial rules file.

**Live verification against the real hook path.** Simulating the JSON that Claude Code puts
on stdin: a violating file reported the boundary with file, line, import, rule, reason and
fix; a clean file was silent; a `.md` file was silent; a file in a project with no rules was
silent. All four exited 0.


### The two rules added 2026-12-02

**Map the Blast Radius Before You Edit.** Four questions before touching
anything: who calls this, what are its siblings, who reads what it writes, what
documents it — then re-check the same list afterwards. Came from a real failure:
`saveEmbedding()` had no test-session guard while its sibling
`saveCurrentConversation()` did, so every end-to-end run wrote junk into the
semantic memory those same tests then searched. One guard existed; nobody asked
what else writes.

**Isolation must cover every write path.** When anything separates real data from
test data — a session prefix, an env flag, a table suffix — every writer to every
store has to honour it. One unguarded writer makes the scheme decorative.

Neither is automated. `arch_validate.py` answers "did this import break the
architecture"; it cannot answer "what did I forget to update". That gap is
currently filled by discipline, which is the honest status.

<a name="19"></a>
## 1.9 Known limitations

**Of the validator specifically:**

1. **Static analysis only.** Dynamic `import()` with a computed path, or a module loaded by
   string name, is invisible.
2. **Unresolvable imports are skipped, not flagged.** This is the false-positive guard, but
   it means a genuinely broken import path is silently ignored rather than reported. The
   deliberate trade: a validator that cries wolf gets disabled.
3. **Layer granularity is directory-based.** Two files in one directory are the same layer,
   so it cannot express "only `fusion.js` may call `generate()`."
4. **Cycle reporting caps at 12** to stay fast; a badly tangled project would show a subset.
5. **Python resolution is positional.** `from domain.service import x` resolves only if
   `domain/service.py` exists under the scan root. A `src/`-layout package installed in
   editable mode won't resolve.
6. **No monorepo/workspace awareness.** One rules file per project root.
7. **The allow-list starts permissive by construction.** `--init` records the architecture
   as it is, including its existing violations. It catches *decay from today forward*; it
   does not retroactively condemn. That is why the three `forbid` rules had to be written
   by hand.
8. **Warn-only means ignorable.** Nothing stops me shipping a violation.

**Of the harness as a whole:**

1. **`Bash` is unguarded.** The `.env` hook only matches `Read`. `cat server/.env` works.
   This is the single largest gap.
2. **Hooks are per-file, never per-diff.** No hook sees the whole change set, so nothing
   can reason about a refactor as a unit.
3. **Three hooks are silent by design or by accident** — prettier swallows its output,
   stylelint and tsc do nothing in this project (no config / no TypeScript). A hook that
   does nothing looks identical to a hook that passes.
4. **No CI.** Everything runs on *my* machine during *my* session. A teammate, or a commit
   made outside Claude Code, gets none of it. The validator and the security audit would
   both be more valuable as a pre-commit hook or a GitHub Action.
5. **Two hand-maintained lists** — `ARCH_FILES` and `.archrules.json` — can both drift from
   reality. `ARCH_FILES` now warns when it does; `.archrules.json` does not.
6. **No spend ceiling.** `recordUsage()` records tokens; nothing refuses a call for cost.
7. **Hook failures are swallowed.** Nearly every hook wraps its body in `except: pass` so a
   broken hook cannot break an edit. The cost is that a broken hook is invisible — the same
   failure mode the harness exists to prevent, present in the harness itself. **Say this one
   out loud; it is the most self-aware observation available about this setup.**

---

<a name="part-2"></a>
# Part 2 — Pneuma's own harness (the one around the model)

> Preserved from the earlier `docs/harness/HARNESS.md`, with its stale numbers corrected
> against source on 2026-11-30. The corrections are listed in Part 3.

## The short answer

**The model is a stateless function. Text in, text out. It remembers nothing.**

Every API call is its first one. Claude does not know you sent a message thirty seconds
ago. It has no memory, no rules, no spending limit, and no idea what shape you want the
answer in. Ask it for JSON and it may hand you a paragraph.

But Pneuma feels like it remembers you, holds a personality, stays in character, and knows
when to say nothing.

**That gap — between a function with amnesia and a thing with continuity — is the
harness.** Every one of those properties is code, not something the model does.

Said that way, the six jobs are not a list to memorise. They fall out of what is missing:

- it has no memory → you assemble the context every single time
- it will answer anything → you decide whether to call it at all
- it can do nothing on its own → you hand it tools, and fence them
- it returns unstructured prose → you parse and score what comes back
- it has no opinion on cost → you meter it
- it hands you one blob → you choose how it reaches the user

| # | Job | Question it answers |
| --- | --- | --- |
| 1 | **Guard** | Should we even call the model? |
| 2 | **Prompt** | What does the model see? |
| 3 | **Call** | Which vendor, which model, how much? |
| 4 | **Tools** | What is it allowed to do? |
| 5 | **Check** | Is the answer good enough? |
| 6 | **Deliver** | How does it reach the user? |

## 1 · Guard — should we call the model at all?

**File:** `server/pneuma/core/fusion.js`

Before a token is spent, a stack of regex checks asks "is this a command, not a
conversation?" Each one answers and stops: `wantsEnterDiagnostics` (dump internal state),
`wantsDirectMode` (no archetype voices), `wantsWithdrawal` (user pulled back — answer in
three words), `shouldBeQuiet`, `getPushbackResponse` (disagree instead of complying).
There is one more in `core/responseEngine.js`: a plain "hi" skips the intent call entirely.

**The point:** the cheapest and most reliable model call is the one you never make.

## 2 · Prompt — what does the model see?

**Files:** `server/pneuma/intelligence/prompt/`

| File | Holds |
| --- | --- |
| `promptBuilder.js` | The assembler. Returns two blocks. 772 lines. |
| `basePrompt.js` | **316** lines of fixed text, which with `systemIdentity.js` totals **66,041 characters ≈ 14.5k tokens**. |
| `promptBlocks.js` | **13** blocks that load only when an intent score or message regex crosses a threshold. ~21k tokens if all fired. |

Two sibling folders feed it: `intelligence/selection/` decides **who is in the room**
(archetypes), `intelligence/retrieval/` fetches **passages** from source texts.

**The point:** the prompt splits in two by one question — *does this text change from
message to message?* The fixed half carries `cache_control: ephemeral` and so costs full
price roughly once per 5-minute window; the changing half is kept as small as possible.
**Caching handles the fixed half; tiering handles the variable half.** Those are two
different levers and conflating them is the single most common error in my own older docs.

## 3 · Call — which vendor, which model, how much?

**File:** `server/pneuma/services/llmProvider.js`

Generation can switch to Gemini; classification cannot — it stays pinned to Haiku, so a
vendor flip can never quietly change intent scores and make a style comparison unreadable.
If Gemini fails, it falls back to Claude and **marks the result as a fallback**, because a
silent fallback is indistinguishable from success. `recordUsage()` logs the token bill in
one place.

**The point:** the vendor is one decision in one file, not a choice repeated in nine.

## 4 · Tools — what is it allowed to do?

**Files:** `intelligence/llm/tools.js`, `intelligence/llm/toolExecutors.js`

Two tools: read its own source, and search Wikipedia. Reading its own source is dangerous
without a limit — so `toolExecutors.js` strips `..`, resolves the path, and refuses anything
landing outside `server/pneuma/`. That excludes `server/.env`, `server/db.js` and
`server/data/`.

**The point:** the fence *is* the harness. The same feature without it is a security hole.

## 5 · Check — is the answer good enough?

**Files:** `intelligence/llm/outputParser.js`, `intelligence/llm/evalResponse.js`

`parseLLMOutput()` turns raw text into fields and strips leaked inner monologue.
`evalResponse()` is a second Haiku call scoring the reply 0–1; below 0.6 it regenerates
once, appending the critique **to block 2 only** so the cached block 1 survives.

**Keep two things straight:** `evalResponse.js` is a guardrail inside one request.
`server/pneuma/eval/` is offline measurement across a 35-case dataset.

## 6 · Deliver — how does it reach the user?

**Files:** `server/lib/sse.js`, `intelligence/llm/llm.js`

`/chat` holds an open connection and streams word by word; `/voice` returns one JSON
object. Same model call, two transports. Close the tab and `AbortController` in `index.js`
stops generation so you stop paying.

## Where Pneuma's harness is weak

1. **The seam isn't finished.** **9** files import the Anthropic SDK; only **3** go through
   `generate()` in the provider seam (`intentClassifier.js`, `chat.mjs`,
   `compareGeneration.mjs`). The live streaming path in `llm.js` calls the SDK directly
   because the seam doesn't cover streaming + tools + extended thinking. Switching vendors
   app-wide is not yet one flag.
2. **No output contract.** `parseLLMOutput()` is string parsing. A malformed reply degrades
   quietly instead of failing loudly.
3. **Failures can hide** — partly fixed 2026-09-29. `server/lib/startupChecks.js` now
   counts archetype embeddings and RAG passages at boot and calls `process.exit(1)` if
   either is zero, and `llm.js` separates a `ReferenceError`/`TypeError` from a real API
   failure. **Still uncovered: anything that fails quietly but non-zero** — RAG loading 3
   passages instead of 1,394 passes the check.
4. **No spend ceiling.** `recordUsage()` records. Nothing refuses a call for being too
   expensive.

**The lesson under all four is the same one as Part 1:** a fallback good enough to look like
success is a defect, not a safety feature.

---

<a name="part-3"></a>
# Part 3 — Corrections made during consolidation

Recorded rather than silently fixed, because "I measured my own claim and it was wrong" is
a better interview answer than a number that happens to be right.

### From `docs/portfolio/claude-code-tooling.md`

| Claim | Reality |
| --- | --- |
| "six hooks configured across two trigger points", then "a seventh PostToolUse hook" | **9 hooks** — 1 `PreToolUse` + 8 `PostToolUse` (7 before the validator was added) |
| `arch_diagram.py` tracked-file list included `preResponseDebate.js` | The **script** still said `innerMonologue.js`. The doc was *ahead* of the code — and 6 of 13 paths were dead |
| Example output "17 edges (was 16)" | Real count was **12** (broken) and is now **20** (repaired) |
| Nudge quoted with an em dash | The script prints a hyphen. Cosmetic |

### From the previous `docs/harness/HARNESS.md`

| Claim | Reality |
| --- | --- |
| "`basePrompt.js` — 303 fixed lines" | **316** lines |
| "`promptBlocks.js` — 12 blocks" | **13** blocks |
| "Only two files call `generate()`" | **3** (`intentClassifier.js`, `chat.mjs`, `compareGeneration.mjs`) |
| "Eight still import the Anthropic SDK directly" | Correct — 9 total including the seam itself |
| "the half that never changes gets cached and is **nearly free**" | Softened. A cache *read* is ~10% of input cost, not free, and the block is ~16.5k tokens — large enough that the 10% still matters |

### Related corrections already applied elsewhere

The "~2k casual / ~18k deep" token claim was wrong in 8 client files and several docs, and
the "1,764 tension pairs" figure was wrong by roughly 9× (the real `tensionMap` is a sparse
adjacency list of **98** pairs). Both were corrected in commit `68947fb`. The full
investigation, including the git-history measurement of what the token reduction actually
was, is in `docs/interview/INTERVIEW_SOURCE.md` §1.

---

<a name="part-4"></a>
# Part 4 — How to say it in the interview

### If asked "what's your development setup?"

> "Claude Code with nine hooks I wrote. One is preventive — it blocks reads of `.env` files
> before the secret can reach the context window. The other eight fire after every edit:
> a security scanner for hardcoded secrets and injection patterns, prettier, tsc, eslint,
> stylelint, an edit log, an auto-regenerating dependency graph, and an architecture
> validator I added most recently. Plus a read-only `/audit` slash command for design
> review, since judgment doesn't fit in a script."

### If asked about the architecture validator specifically

> "The gap I noticed was that I had a script that *drew* my dependency graph and a script
> that checked file *contents*, but nothing that judged the graph — nothing could answer
> 'should this import exist?' So I wrote one. The design decision I'd defend is that it has
> no opinion about architecture. Most of these tools make you adopt hexagonal or clean
> architecture. Mine runs `--init`, reads your actual import graph, and writes the
> directions it observes into a rules file as the baseline. So a violation means 'this edge
> is new,' not 'this doesn't match a pattern you never chose.' Then I tighten it by hand —
> I wrote three forbidden-boundary rules for Pneuma, each with the reason and the fix in the
> rules file, so the warning explains itself instead of just saying 'cycle detected.'
> It's warn-only, because a new checker that blocks edits on day one gets switched off on
> day two."

### If asked what it found

> "Three real boundary violations and four cycles I hadn't noticed. The best one: `db.js`,
> my Mongo singleton, sits at the server root next to `index.js`, so four memory modules
> import it and that makes memory depend on the HTTP entry layer. The non-obvious part is
> the fix — moving it into `lib/` wouldn't help, because `lib/startupChecks.js` imports two
> other layers, so you'd just move the cycle. It needs its own infrastructure layer. I
> hadn't seen that until the tool drew the arrow."

### The strongest thing to say — lead with this if you only get one

> "The most useful thing my tooling ever caught was itself. My architecture-diagram hook
> tracked thirteen files, and after I refactored into four folders and renamed a module,
> six of those paths pointed at files that no longer existed. The script kept running. It
> kept printing a plausible edge count and writing a valid-looking diagram — of a codebase
> that had moved. It sat wrong for nearly two months and nothing said a word.
>
> That's the same failure I'd already hit twice in the app: a prompt block that was
> undefined for weeks while a fallback served replies convincing enough to read as real,
> and a RAG index that loaded zero passages and kept answering. All three taught me the
> same thing — **a fallback convincing enough to look like success is an observability bug,
> not a safety feature.** So when I fixed the diagram script I didn't just correct the
> paths; I made it print a warning naming every tracked file that no longer resolves. And
> it's why the server now refuses to boot when a data load comes back empty, instead of
> serving degraded answers all day."

### If asked what you'd do next

> "Put it in CI. Everything I've described runs on my machine during my session, so a
> commit made outside Claude Code gets none of it. The security audit and the architecture
> validator are both exit-code-clean, so they'd drop straight into a pre-commit hook or a
> GitHub Action with no changes. Second, guard `Bash` — my `.env` block only covers the
> `Read` tool, so `cat server/.env` still works. That's the biggest hole and I know it."

### Three honest weaknesses to volunteer

Volunteering these reads as confidence; being caught on them reads as the opposite.

1. **`Bash` is unguarded.** The `.env` protection covers one tool, not shell access.
2. **Nearly every hook swallows its own errors** (`except: pass`) so it can't break an edit
   — which means a broken hook is invisible. The harness has the exact failure mode it
   exists to prevent.
3. **No CI, no team.** This is single-developer tooling on one machine.

---

<a name="part-5"></a>
# Part 5 — Plain-language version (for a hiring manager or an About Me)

> Preserved from `docs/portfolio/claude-code-tooling.md` §5, which was consolidated into
> this file on 2026-11-30. Updated to include the architecture validator, which post-dates
> the original. No jargon on purpose — this is the version for someone who does not write
> code.

I work with AI coding assistants the way a careful engineer should: I don't just run the AI
and trust the output. I built infrastructure around it.

Every time the AI edits a file in my projects, a security scanner runs automatically in the
background. It checks for exposed API keys, unsafe database queries, and secrets that might
accidentally end up in the codebase. If it finds something serious, it blocks the next step
and forces a fix before anything else happens. If it finds something worth watching, it
flags it and lets me decide. I didn't write this check once and forget it — it runs on every
single edit, in every project, permanently.

A second check looks at the *shape* of the code rather than its contents. Every project has
unwritten rules about what is allowed to use what — the part that talks to the database
shouldn't contain business decisions, and two files shouldn't depend on each other in a
loop, because then neither one can be understood or tested alone. Those rules normally live
in someone's head and quietly rot. Mine reads the project's real structure, writes the rules
down, and warns me the moment an edit breaks one — naming the file, the line, the rule, and
what to do instead. When I first switched it on it found three boundary violations and four
loops I hadn't noticed in my own code.

I also built a code review command I can point at any file to get a structured analysis: is
this file doing too much? Is this logic duplicated somewhere? Is there dead code nobody
calls? It doesn't modify anything — it just reads and reports, which is what I want when I'm
trying to understand the state of something rather than change it.

The reason I built this is straightforward: AI assistants are fast and capable, but they
make mistakes that are easy to miss if you're moving quickly. A hardcoded API key in a
commit. A function that got corrupted during a large edit session. A dependency added that
quietly tangles the architecture. These aren't hypothetical — they're things that happened,
and that my tooling caught.

The one that taught me the most was when the tooling caught *itself*. I had a script that
drew a live diagram of how my files depend on each other. I reorganised the project, and six
of the files it was tracking moved. The script kept running. It kept printing a sensible-
looking number and kept drawing a sensible-looking diagram — of a project that no longer
existed. It was wrong for nearly two months and nothing said a word. That is the real lesson
and it applies well beyond my own setup: **a fallback convincing enough to look like success
is a monitoring problem, not a safety net.** So now it tells me out loud when something it
is tracking has gone missing.

The setup takes maybe ten minutes to explain, but it changes the risk profile of working
with AI significantly. The AI writes code. The infrastructure reviews it. I make the calls.

---

*Full config: `~/.claude/settings.json`, `~/.claude/CLAUDE.md`, `~/.claude/commands/audit.md`,
`~/.claude/scripts/security_audit.py`, `~/.claude/scripts/arch_validate.py`,
`~/.claude/scripts/arch_diagram.py`, and `.archrules.json` in each project.*
