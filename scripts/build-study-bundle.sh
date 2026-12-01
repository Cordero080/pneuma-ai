#!/usr/bin/env bash
# Builds a paste-ready study bundle for an external LLM chat window.
# Always prepends docs/pipeline/SESSION-CONDUCT.md (the canonical 13 rules),
# then the docs for the chosen set. Regenerate after editing any source doc.
#
# Usage:
#   bash scripts/build-study-bundle.sh                 # frontend
#   bash scripts/build-study-bundle.sh backend
#   bash scripts/build-study-bundle.sh qa              # both Q&A docs
#   bash scripts/build-study-bundle.sh bugs            # bug log + scripts
#   bash scripts/build-study-bundle.sh all
#   bash scripts/build-study-bundle.sh docs/foo.md docs/bar.md    # explicit
set -euo pipefail
cd "$(dirname "$0")/.."

CONDUCT="docs/pipeline/SESSION-CONDUCT.md"
[ -f "$CONDUCT" ] || { echo "missing $CONDUCT" >&2; exit 1; }

case "${1:-frontend}" in
  frontend) SET=frontend; DOCS=(docs/pipeline/FRONTEND-PIPELINE.md docs/pipeline/FRONTEND-NAVIGATION.md) ;;
  backend)  SET=backend;  DOCS=(docs/pipeline/BACKEND-PIPELINE.md docs/pipeline/BACKEND-NAVIGATION.md) ;;
  qa)       SET=qa;       DOCS=(docs/interview/QA.md docs/interview/QA-DEPTH.md) ;;
  bugs)     SET=bugs;   DOCS=(docs/development/bugs/README.md $(ls docs/development/bugs/*.md | grep -v README) docs/development/BUGS-AND-UPDATES.md) ;;
  all)      SET=all;    DOCS=(docs/pipeline/BACKEND-PIPELINE.md docs/pipeline/BACKEND-NAVIGATION.md
                                docs/pipeline/FRONTEND-PIPELINE.md docs/pipeline/FRONTEND-NAVIGATION.md
                                docs/interview/QA.md docs/interview/QA-DEPTH.md
                                docs/development/bugs/README.md $(ls docs/development/bugs/*.md | grep -v README)
                                docs/development/BUGS-AND-UPDATES.md docs/development/SCRIPTS.md) ;;
  *)        SET=custom;   DOCS=("$@") ;;
esac

OUT="/tmp/pneuma-${SET}-study-bundle.md"
RULES=$(grep -cE '^\*\*[0-9]+(\.[0-9]+)?\.' "$CONDUCT" || echo "?")

{
  cat <<HDR
# PNEUMA — STUDY SESSION SOURCE OF TRUTH

Everything below is the complete, verified documentation for a codebase I built.
Every line number, function name, threshold and count in it was read directly out
of source, not recalled.

READ THE SESSION CONDUCT RULES FIRST. All ${RULES} of them. They are not preamble —
rules 1-8 are how I need to be taught. Rules 9-16 exist because you have already
confused me: twice by passing off the textbook version of my own code as fact, and
once by explaining syntax I can already read instead of what the file is FOR.

You cannot see my repository. These documents are the only thing you know.
If something is not in here, the answer is "I don't have that - ask Claude Code."
HDR

  for d in "$CONDUCT" "${DOCS[@]}"; do
    [ -f "$d" ] || { echo "missing doc: $d" >&2; exit 1; }
    printf '\n================================================================\nFILE: %s\n================================================================\n\n' "$d"
    cat "$d"
    echo
  done

  cat <<FTR

================================================================
END OF SOURCE OF TRUTH
================================================================

Confirm you have read it by answering in exactly this form, nothing else:

  Rules read: ${RULES}
  Documents read: <names>
  Three things I previously got wrong about this codebase: <list them from
    Session Conduct rule 10, in your own words>
  Ready.

Then wait. Do not start teaching until I ask a question.
FTR
} > "$OUT"

echo "$OUT  ($(wc -l < "$OUT" | tr -d ' ') lines)"
