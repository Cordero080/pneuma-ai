# docs/ — what's in here

Read this before opening anything. Each folder has one job.

## Start here

| I want to… | Read |
|---|---|
| Understand what Pneuma is | `PNEUMA.md` |
| Trace what happens to a message | `pipeline/PIPELINE.md` |
| Walk the code live (screen-share) | the 🐉 NAV STOP banners in the code, then `pipeline/NAVIGATION.md` |
| See the folder structure | `project-tree/PROJECT-TREE.md` |
| Know what wraps the model | `harness/HARNESS.md` |
| See what's broken or was fixed | `development/BUGS-AND-UPDATES.md` |
| See what's next | `stretch-goals/README.md` |
| Prep for an interview | `interview/` |

## Every folder

| Folder | Holds | Trust it? |
|---|---|---|
| `pipeline/` | PIPELINE.md (runtime flow), NAVIGATION.md (code walkthrough), DREAMS.md | **Yes** — kept in sync |
| `project-tree/` | The file tree with each file's job | **Yes** |
| `harness/` | What an LLM harness is, mapped to these files | **Yes** |
| `development/` | BUGS-AND-UPDATES.md (bug log), SCRIPTS.md, contributing.md | **Yes** |
| `stretch-goals/` | README.md is the index; one file per design spec | **Yes** — but specs go stale after shipping; the README says which |
| `growth/` | MILESTONES.md (dated history), evaluation-dialogue.md | Yes as history |
| `interview/` | what-i-built.md, QA.md, QA-DEPTH.md, presentation.md | **Yes** |
| `architecture/` | overview.md, codebase-map.md, rag.md, data-architecture.md, callgraph.md | Mostly — overlaps pipeline/ |
| `study/` | STUDY-MASTER.md, ARCHETYPE_STUDY_MASTER.md, STUDY-QA.md, dated sessions | Dated sessions are history, not current |
| `concepts/` | archetypes.md | Old (March 2026) |
| `blueprint/` | AI-ARCHITECTURE-SCAFFOLD.md — how to build something like this | Yes |
| `portfolio/` | claude-code-tooling.md | Yes |
| `refPneuma/` | 745KB raw dump from commit `db17e5f` | **NO** — frozen 2026-09-16, every path predates the folder split |

## Overlap worth knowing about

Four files describe the same pipeline from different angles. When they disagree, believe them in this order:

1. **The code**
2. `pipeline/PIPELINE.md`
3. `project-tree/PROJECT-TREE.md`
4. `architecture/overview.md` and `study/STUDY-MASTER.md`

## The rule when you change code

`CLAUDE.md` requires it: any added or removed function, trigger, threshold, or feature means revising `pipeline/PIPELINE.md` **and** the four client learning components (`ArchitectureDiagram/`, `HowPneumaWorks/`, `InterviewPrep/`, `RagLlmExplanation/`) in the same pass.

## Note on version control

Most of `docs/` is gitignored. Only `pipeline/PIPELINE.md`, `architecture/rag.md`, `study/STUDY-MASTER.md` and `harness/HARNESS.md` are tracked. **Everything else exists on one machine with no backup — including `pipeline/NAVIGATION.md` and all of `interview/`.**
