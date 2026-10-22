# docs/ — what's in here

Read this before opening anything. Each folder has one job.

## Start here

| I want to… | Read |
|---|---|
| Understand what Pneuma is | `PNEUMA.md` |
| Trace what happens to a message | `pipeline/BACKEND-PIPELINE.md` (backend) · `pipeline/FRONTEND-PIPELINE.md` (client) |
| Walk the code live (screen-share) | the 🐉 NAV STOP banners in the code, then `pipeline/BACKEND-NAVIGATION.md` · `pipeline/FRONTEND-NAVIGATION.md` |
| Hand the docs to another LLM to study with | `bash scripts/build-study-bundle.sh` — see `development/SCRIPTS.md` |
| See the folder structure | `project-tree/PROJECT-TREE.md` |
| Know what wraps the model | `harness/HARNESS.md` |
| See what's broken or was fixed | `development/bugs/` |
| See what's next | `stretch-goals/README.md` |
| Prep for an interview | `interview/` |

## Every folder

| Folder | Holds | Trust it? |
|---|---|---|
| `pipeline/` | BACKEND-PIPELINE.md + BACKEND-NAVIGATION.md (backend), FRONTEND-PIPELINE.md + FRONTEND-NAVIGATION.md (client), SESSION-CONDUCT.md, DREAMS.md | **Yes** — kept in sync |
| `project-tree/` | The file tree with each file's job | **Yes** |
| `harness/` | What an LLM harness is, mapped to these files | **Yes** |
| `development/` | `bugs/` (dated bug log, one file per investigation), BUGS-AND-UPDATES.md (index), SCRIPTS.md, contributing.md | **Yes** |
| `stretch-goals/` | README.md is the index; one file per design spec | **Yes** — but specs go stale after shipping; the README says which |
| `growth/` | MILESTONES.md (dated history), evaluation-dialogue.md | Yes as history |
| `interview/` | what-i-built.md, QA.md, QA-DEPTH.md, presentation.md | **Yes** |
| `architecture/` | overview.md, codebase-map.md, rag.md, data-architecture.md, callgraph.md | Mostly — overlaps pipeline/ |
| `study/` | STUDY-MASTER.md, ARCHETYPE_STUDY_MASTER.md, STUDY-QA.md, dated sessions | Dated sessions are history, not current |
| `concepts/` | archetypes.md | Old (March 2026) |
| `blueprint/` | AI-ARCHITECTURE-SCAFFOLD.md — how to build something like this | Yes |
| `portfolio/` | claude-code-tooling.md | Yes |
| `refPneuma/` | 745KB raw dump from commit `db17e5f` | **NO** — frozen 2026-09-16, every path predates the folder split |

## Session conduct

`pipeline/SESSION-CONDUCT.md` is the **canonical** copy of the 13 study-session rules. The six study docs link to it rather than holding their own copy — if you find a second copy anywhere, delete it and point at this one.

## Overlap worth knowing about

Four files describe the same pipeline from different angles. When they disagree, believe them in this order:

1. **The code**
2. `pipeline/BACKEND-PIPELINE.md`
3. `project-tree/PROJECT-TREE.md`
4. `architecture/overview.md` and `study/STUDY-MASTER.md`

## The rule when you change code

`CLAUDE.md` requires it: any added or removed function, trigger, threshold, or feature means revising `pipeline/BACKEND-PIPELINE.md` **and** the four client learning components (`ArchitectureDiagram/`, `HowPneumaWorks/`, `InterviewPrep/`, `RagLlmExplanation/`) in the same pass.

## Note on version control

Most of `docs/` is gitignored. Only `pipeline/BACKEND-PIPELINE.md`, `architecture/rag.md`, `study/STUDY-MASTER.md` and `harness/HARNESS.md` are tracked. **Everything else exists on one machine with no backup — including `pipeline/BACKEND-NAVIGATION.md`, the two new `FRONTEND-*` docs, `pipeline/SESSION-CONDUCT.md`, and all of `interview/`.**
