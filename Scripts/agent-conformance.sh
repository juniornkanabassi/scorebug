#!/bin/zsh
# Runs the shared JuniorOS agent conformance harness (v2) on this checkout's real CLI and MCP adapter, inside its
# sandbox, against the fake Scorebug API in agent-conformance.fixture.json, then the app suite (fixture app_suite, T3)
# and the harness mutation self-tests on this run's evidence. No app, window, network or real HOME is used by the
# candidate, and every port is a disposable one, so the CLI never takes its port-8600 launch path.
# Must run outside any other sandbox (sandbox-exec does not nest); otherwise every rule is NOT RUN and it exits 1.
# Usage: zsh Scripts/agent-conformance.sh [report.json]   (default /private/tmp/scorebug-conformance-report.json)
#        zsh Scripts/agent-conformance.sh --capture-baseline   (only on an untouched main checkout)
# DEVELOPMENT_ROOT: folder holding Tools/agent_conformance.py (default: JuniorOS Development).
# SCOREBUG_APP_SUITE_RESULT: ingest that app-suite result for this revision instead of running the suite.
# Exit 0 only when every required rule passes and every self-test fails as intended. Scratch is removed on exit.
set -euo pipefail
src="${0:A:h:h}"
development="${DEVELOPMENT_ROOT:-$HOME/JuniorOS/02 Projects/Development}"
scratch=$(mktemp -d /private/tmp/scorebug-conformance.XXXXXX)
trap 'rm -rf "$scratch"' EXIT
node=$(command -v node)
argv() { python3 -I -c 'import json, sys; print(json.dumps(sys.argv[1:]))' "$@" }
fixture="$src/Scripts/agent-conformance.fixture.json" baseline="$src/Scripts/agent-conformance.baseline.json"
args=(--cli "$(argv "$node" "$src/Scripts/scorebug.mjs")" --mcp "$(argv "$node" "$src/mcp/scorebug-mcp.mjs")"
  --fixture "$fixture" --baseline "$baseline"
  --home "$scratch" --revision "$(git -C "$src" rev-parse HEAD)$(git -C "$src" diff --quiet HEAD -- || print -- -dirty)")
if [[ "${1:-}" == --capture-baseline ]]; then
  python3 -I "$development/Tools/agent_conformance.py" "${args[@]}" --capture-baseline
  exit
fi
suite=(--run-app-suite)
[[ -n "${SCOREBUG_APP_SUITE_RESULT:-}" ]] && suite=(--app-suite-result "$SCOREBUG_APP_SUITE_RESULT")
rc=0
python3 -I "$development/Tools/agent_conformance.py" "${args[@]}" "${suite[@]}" --evidence-out "$scratch/evidence.json" \
  --report "${1:-/private/tmp/scorebug-conformance-report.json}" || rc=$?
python3 -I "$development/Tools/agent_conformance_selftest.py" --evidence "$scratch/evidence.json" --fixture "$fixture" --baseline "$baseline" || rc=1
exit $rc
