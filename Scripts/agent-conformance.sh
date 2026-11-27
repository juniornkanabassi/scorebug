#!/bin/zsh
# Runs the shared JuniorOS agent conformance harness on this checkout's real CLI and MCP adapter, against the
# fake Scorebug API in agent-conformance.fixture.json. No app, window, network or real HOME is used, and every
# port is a disposable one, so the CLI never takes its port-8600 launch path.
# Usage: zsh Scripts/agent-conformance.sh [--capture-baseline]   (capture only on an untouched main checkout)
# DEVELOPMENT_ROOT: folder holding Tools/agent_conformance.py (default: JuniorOS Development).
# Prints the report path; exit 0 only when every required rule passes.
set -euo pipefail
src="${0:A:h:h}"
development="${DEVELOPMENT_ROOT:-$HOME/JuniorOS/02 Projects/Development}"
scratch=$(mktemp -d /private/tmp/scorebug-conformance.XXXXXX)
node=$(command -v node)
argv() { python3 -I -c 'import json, sys; print(json.dumps(sys.argv[1:]))' "$@" }
args=(--cli "$(argv "$node" "$src/Scripts/scorebug.mjs")" --mcp "$(argv "$node" "$src/mcp/scorebug-mcp.mjs")"
  --fixture "$src/Scripts/agent-conformance.fixture.json" --baseline "$src/Scripts/agent-conformance.baseline.json"
  --home "$scratch" --revision "$(git -C "$src" rev-parse HEAD)$(git -C "$src" diff --quiet HEAD -- || print -- -dirty)")
if [[ "${1:-}" == --capture-baseline ]]; then
  python3 -I "$development/Tools/agent_conformance.py" "${args[@]}" --capture-baseline
  rm -rf "$scratch"
else
  python3 -I "$development/Tools/agent_conformance.py" "${args[@]}" --report "$scratch/report.json"
fi
