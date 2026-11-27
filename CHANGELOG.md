# Changelog

Scorebug's release notes, newest first. Interface entries start with `CLI:` or `MCP:`. Releases before 1.3.0 are described in `docs/DEVELOPMENT.md`.

## [Unreleased]

## [1.3.1] - 2026-11-27

Maturity: α. Packaging only; the CLI, MCP and overlay contracts are unchanged from 1.3.0 apart from the version they report.

### Added

- Channel app icons (merged `channel-icons`): `build.sh` copies the orange alpha, light blue beta or white stable icon chosen by `Scripts/channel-icon.sh` (`RELEASE_CHANNEL`/`APP_CHANNEL`, `SCOREBUG_ALPHA`, `SCOREBUG_BETA`; default stable). Conflicting channel and alpha or beta flags stop the build.

## [1.3.0] - 2026-11-27

Maturity: α (agent interface standard, first release of the 2026-07-28 MCP path).

### Added

- MCP: requests carrying either 2026-07-28 `_meta` key (`io.modelcontextprotocol/protocolVersion` or `clientCapabilities`) are served without `initialize`, and need both. `server/discover` lists the revision, the tools capability and short instructions on slots, confirmation and retries. Every modern result carries `resultType` and `serverInfo` with the app version; `server/discover` and `tools/list` carry `ttlMs: 0` and `cacheScope: private`. Existing hosts are unaffected.
- MCP: on the modern path, each of the 32 tools has a title, the four behaviour hints (read only, destructive, idempotent, open world; clock, added time and shootout start count as destructive, and `clock_start` as open world because leaving pre-match lets a linked ESPN feed poll) and an `outputSchema` for the `{ok, result}` or `{ok:false, error}` envelope; results add `structuredContent` equal to the JSON text. An unknown tool or non-object arguments (`null` included) is -32602; a bad field of a known tool is `isError: true` with `bad_request` and how to fix it, and never reaches the app. A missing `_meta` key is -32602, another revision -32022 with `data.supported` and `data.requested`.
- CLI: `scorebug --version` prints `scorebug 1.3.0` offline (`--json` gives the standard `{ok:true,data:{name,version}}`). Existing `--help` and `<command> --help` output is unchanged from 1.2.0; the read-only list and the port-8600 launch note are in the MCP instructions and hints.
- CLI: `mcp-manifest` gains an `about` object (title and hints per tool). The `name`, `version` and `tools` keys are unchanged.

### Changed

- MCP: `initialize` offering 2025-11-25 now answers 2025-11-25. 2025-06-18 and every other offer still get 2025-06-18, and every other legacy reply is byte for byte as in 1.2.0, so Claude Code, Codex and the `stream-setup` and `watch-along-livestream` skills see no change. Hints are not served on the legacy path, so no host changes its approval prompts.
