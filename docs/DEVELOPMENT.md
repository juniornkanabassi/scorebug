# Developing Scorebug

This is the technical reference for building and checking Scorebug, its launch flags and local API, and the full command line and MCP reference. The public overview is in the [README](../README.md).

In the canonical `Scorebug/Source` checkout, read `../AGENTS.md` and `../00 Project State/ARCHITECTURE-ESSENTIALS.md` first. In a worktree, read those files in the Scorebug project folder; the worktree's parent may belong to another app.

Build and check:

```sh
swift build --scratch-path /private/tmp/scorebug-build
swift test --scratch-path /private/tmp/scorebug-build
swift run --scratch-path /private/tmp/scorebug-build CoreChecks
zsh install.sh    # builds, signs (Developer ID when available, otherwise ad hoc) and installs at "/Applications/JuniorOS Apps/Scorebug.app", leaves it closed
zsh build.sh      # writes ../Outputs/Scorebug <version>.zip, for handing the app to someone else
```

`install.sh` is the everyday path: it refuses a running app, preserves the previous copy until staging succeeds, then replaces `/Applications/JuniorOS Apps/Scorebug.app` and leaves the fresh build closed, no zip step, no application data touched. `build.sh` writes `../Outputs/Scorebug <version>.zip` and refuses to overwrite; it does not install anything. When the Developer ID certificate (SHA-1 `C297CD17…9400`) is in the keychain it signs with the hardened runtime, notarises with the `JuniorOS` notarytool profile, staples the app and also writes a notarised `../Outputs/Scorebug <version>.dmg` for the website; `SCOREBUG_NOTARISE=0` skips notarisation. The app icon follows `RELEASE_CHANNEL` (`alpha`, `beta` or `stable`, the default; `SCOREBUG_ALPHA=1` or `SCOREBUG_BETA=1` also work), so run `RELEASE_CHANNEL=alpha zsh install.sh` to keep the orange alpha icon; a plain install switches to the white stable one. Version in `Resources/Info.plist`, tagged `v<version>` here. `CFBundleVersion` is a whole build number that goes up with every release (4 for 1.0.3), as Sparkle requires.

The bundle identifier is `com.juniornkanabassi.Scorebug`, chosen before the first public release. Earlier builds were `local.scorebug.mac`: the first launch of the renamed app copies that domain's preferences across once, and the keychain item for the football-data key keeps the old service name so it is not lost.

For an already verified archive when the app must stay closed, extract it outside file-provider folders and verify its deep strict signature. Check OBS is stopped, then stage the extracted `Scorebug.app` in `/Applications/JuniorOS Apps/`, verify the staged copy, move the old bundle to the Bin and rename the staged copy to `Scorebug.app`. Register it with `lsregister -f` and refresh the `~/.local/bin/scorebug` link. Leave Scorebug closed after the update, as `install.sh` does. This installs the exact tested bundle without launching it.

For an invisible agent check without installing, use a disposable data folder:

```sh
/private/tmp/scorebug-build/debug/Scorebug --data-directory /private/tmp/scorebug-data --port 8680 --agent-screen
```

Launch flags: `--data-directory <folder>` (a disposable copy instead of `~/Library/Application Support/Scorebug/`), `--overlays-directory <folder>` (points at an Overlays folder explicitly; otherwise the app locates the bundled `Resources/Overlays` itself), `--port <n>` (defaults to `8600`), `--import-crests <folder>` (a one-off import of a crest folder at launch, filling in only the crests still missing; the default import only ever runs on a first run).
- `--agent-screen` keeps every window transparent and click-through, with activation prohibited. All agent launch checks pass it; `install.sh` leaves the app closed. The older `--screen <name>` flag now also means invisible.
- `SCOREBUG_TEST_KEYS=1` in the environment enables `POST /api/test/key` (`{"keyCode":125,"characters":"","modifiers":[]}`), which posts a key down and up into the key window so tests can drive the arrow-key navigation and zoom without touching the keyboard. Absent the variable the route is a 404.

Then open `http://127.0.0.1:8680/` for the source list, `/overlay/h/1` or `/overlay/v/1` for the pages, and post commands to `/api/match/1/command` as JSON (`{"command":"goal","side":"home"}`).

Overlays are in `Resources/Overlays/`; during development the app finds them from the source tree, and `build.sh` copies them into the bundle.

The 1.0.1 candidate refreshes replaced crests and competition logos without reloading them on every score update. Live goals use ESPN's event IDs when available, so removing a goal still works after its minute is corrected. Re-linking a swapped fixture restores its orientation when the feed's team names match.

1.0.2 lets an open overlay page recover its theme. If theme.json or theme.css fails, the page retries on its 30-second state poll or its next socket reconnect, with no reload and no new match revision. Start Scorebug before OBS. If OBS opens a browser source while the server is down, it shows a navigation error page that runs no overlay script and cannot recover. Use Refresh on that source once Scorebug is serving. This repairs one proven cause of blank OBS sources, not every recorded one.

1.0.3 never shows an overlay a change that was not saved. If writing `state.json` fails (a full disk, say), the command is undone, nothing is broadcast, the window shows "Could not save state" and API responses carry `X-Scorebug-Save-Failed: true`; retry once the disk is fixed. Overlay snapshots read settings and competitions as last saved, so an unsaved setting or competition edit stays in the window until a save succeeds.

1.0.4 re-measures the LaLiga bug against the broadcast: the clock sits inside its cell under the league mark (it used to slide under the away club and clip KO), the colour tab sits on the right of the club cell, and the goal plates fit both orientations. 1.0.5 sizes it to the broadcast in Junior's OBS layout (the 1920 page is scaled 0.8 into a 2560 canvas), so it covers about 11% of the frame width, as on TV.

1.3.0 (27 November 2026, α) adds the 2026-07-28 MCP path beside the old one, `scorebug --version` and tool titles and hints; see `CHANGELOG.md`. Nothing an existing caller sees changes.

1.2.0 (7 November 2026) is the BAMA design council release: the sidebar page is remembered across quits, the operating controls fit a 720 pt window, the live bar has one button family, the shootout buttons are quiet tinted tiles that follow whose turn it is, kick rows wrap, the preview shows one legible pane at its default height with a drag grip, and Match setup, the library grid, Settings fields and wording were tightened. The review fixes let the away team take the first penalty, use the engine's added-time cap everywhere, drop a stale period confirmation and restore the last-goal mark on undo. `test.sh` runs every headless check, 40 light and dark snapshots and the six-launch sidebar check. Council evidence: `Outputs/2026-11-07 BAMA council/Scorebug/`. The Stream Deck plugin remains 1.0.0.

1.1.0 (5 November 2026) moves Settings to its native window, adds focused Match menu commands, restores main-window navigation, and groups match controls with shared spacing, colour and accessibility rules. Errors stay with their owning window. The full [BAMA implementation report](../../../Outputs/2026-11-05%20BAMA%20audit/Scorebug%20-%20implementation.md) records the review and remaining active-window checks. Overlay and Stream Deck behaviour are unchanged; the independently versioned Stream Deck plugin remains 1.0.0.

If ESPN omits a goal ID or supplies ambiguous details, matching falls back to the minute. A previously removed goal can then reappear. Keep automatic updates off when this happens and use the manual controls. Unrecognised team names keep the saved orientation.

## AI control

Accepted localhost-only limitation (review 6): FlyingFox 0.27.1 decodes request lines and headers without a size cap or decoding deadline; the handler timeout starts afterwards. Only local processes can grow or stall headers indefinitely. Revisit if the listener binds beyond loopback or upstream adds limits; do not vendor or fork FlyingFox.

Scorebug 1.0.0 ships `scorebug`, a Node CLI over the existing localhost HTTP API, and a thin MCP stdio adapter. They call the same app actions as the window; changes update the running GUI. Node 24 or later is required. `scorebug --help` and per-command help list flags, effects and examples. The installer links the bundled script into `~/.local/bin/scorebug`; without installing, use `node Scripts/scorebug.mjs` or the bundled `Contents/Resources/Scripts/scorebug.mjs`.

| Command | Example |
|---|---|
| status | `scorebug status --json` |
| match set | `scorebug match set --home "Real Madrid" --away Inter --competition ucl --first-leg 2-1` |
| show | `scorebug show --slot 1` |
| hide | `scorebug hide --slot 1` |
| reset | `scorebug reset --yes` |
| goal add | `scorebug goal add --side home --minute 23 --scorer "Test" --request-id g1` |
| goal remove | `scorebug goal remove --side home` |
| clock start | `scorebug clock start --period firstHalf` |
| clock stop | `scorebug clock stop` |
| clock adjust | `scorebug clock adjust --by -5` (or `--to 44:30`) |
| fixture list | `scorebug fixture list --date today --competition ucl` |
| fixture load | `scorebug fixture load --date today --competition ucl --pick 1` |
| theme list | `scorebug theme list` |
| theme set | `scorebug theme set --id nations-league` (or `--id default`) |
| goal edit | `scorebug goal edit --goal-id <UUID> --minute 45 --plus 2 --scorer "Mbappé" --request-id edit1` (`--own-goal`, `--no-own-goal`, `--penalty`, `--no-penalty`) |
| period end | `scorebug period end` |
| added set | `scorebug added set --minutes 4` (0 hides the board) |
| added adjust | `scorebug added adjust --by 1` |
| teams swap | `scorebug teams swap` |
| scorers show | `scorebug scorers show` |
| scorers hide | `scorebug scorers hide` |
| aggregate set | `scorebug aggregate set --first-leg 2-1` |
| aggregate clear | `scorebug aggregate clear` |
| shootout start | `scorebug shootout start --first away` |
| shootout kick | `scorebug shootout kick --result scored` (the side defaults to whoever is due) |
| shootout undo | `scorebug shootout undo` |
| shootout edit | `scorebug shootout edit --side home --kick 2 --result missed` |
| shootout remove | `scorebug shootout remove --side away --kick 3` |
| live link | `scorebug live link --event-id 704512 --league uefa.champions` |
| live unlink | `scorebug live unlink` |
| live auto | `scorebug live auto --state on` |
| live delay | `scorebug live delay --minutes 1` |
| mcp-manifest | `scorebug mcp-manifest` |

Use `--port <n>` or `SCOREBUG_PORT` for disposable instances, `--slot 1|2` for match actions, and `--json` for `{ok,result}` or `{ok:false,error:{code,message}}`. Exit 0 means success, 1 action error, 2 usage. `status` never launches and returns `running:false` with exit 0 offline (plain output says "not running"); older apps report version `unknown`. Other commands launch the installed app in the background only when port 8600 refuses the connection, unless `--no-launch`. That launch is headless: the overlay server and the menu bar item run with no window and no Dock icon, which appear only when you open the window from the menu bar item or with `--show`, and go again when you close it. Timeouts and resets are never retried. `--show` explicitly opens the installed window and takes focus; it only works on port 8600.

`match set --dry-run` resolves without changing anything, `--force` accepts a weak match or replaces a live slot, and `--keep-score` retains play. A competition alone changes only the competition. `reset` requires `--yes`. `goal add` and all 18 controls from `goal edit` through `live delay` accept optional `--request-id` for safe retries. Retry ids are scoped to slot and the last 500 successful responses of this app session; keep ids unique across actions. CLI ids allow 121 characters so `goal add`/`goal edit` scorer/minute suffixes (`:scorer`/`:minute`) fit the API's 128-character bound. `goal remove --goal-id <UUID>` removes a specific goal. Clock `--to` is cumulative time, including the period base. Fixtures need provider access; no network is needed for other commands.

The manifest's 32 tool schemas come from the CLI command table. MCP supports protocols `2025-06-18` and `2025-11-25` with initialize, notifications/initialized, tools/list, tools/call and ping (other offers get `2025-06-18`), and since 1.3.0 the stateless `2026-07-28` revision: send `io.modelcontextprotocol/protocolVersion` and `io.modelcontextprotocol/clientCapabilities` in `params._meta` on `server/discover`, `tools/list` or `tools/call`. Modern results add `resultType`, `serverInfo`, `structuredContent`, tool titles, the four hints and an `outputSchema`; legacy replies are unchanged. `scorebug --version` prints the version offline. Error codes: `usage` (exit 2), and with exit 1 `not_running`, `timeout`, `bad_request`, `forbidden`, `unsupported_media_type`, `not_applied`, `match_live`, `save_failed`, `fixture_service_failed`, `no_competition`, `no_club`, `weak_match`, `no_such_fixture`, `no_such_goal` or `http_<status>`. An MCP call that the CLI rejects comes back as `isError: true` with the CLI's own envelope as text. `zsh Scripts/agent-conformance.sh` runs the shared JuniorOS conformance harness against a fake API. Configure Claude with the absolute Node path printed by the installer:

```sh
claude mcp add scorebug -- /absolute/path/to/node "/Applications/JuniorOS Apps/Scorebug.app/Contents/Resources/mcp/scorebug-mcp.mjs"
```

For `~/.codex/config.toml`:

```toml
[mcp_servers.scorebug]
command = "/absolute/path/to/node"
args = ["/Applications/JuniorOS Apps/Scorebug.app/Contents/Resources/mcp/scorebug-mcp.mjs"]
```

The adapter uses only Node built-ins and forwards tools to the CLI; this small shim may be copied to other JuniorOS apps with its CLI path changed. The supported CLI and app versions are 1.0.0 or later, apart from older-app status. Scorebug keeps HTTP on 127.0.0.1, with no Unix socket. Host, Origin and JSON content type are checked for every request. Every match control the window and Stream Deck offer is a command: added time, periods, the shootout, swapping teams, scorers, the first leg and live-data linking included. `status --json` reports added time, scorers, the first leg, the shootout and the live link. Kick numbers count from 1 within each side. Strict shootout and goal edits refuse with `not_applied` when their target is missing or a shootout cannot be started; valid no-op edits succeed and are cached, while ending a period refuses if it changes nothing. With `--request-id`, client preflight checks are skipped so retries reach the server’s cached reply (goal edits still read the scorer fallback). Starting an existing shootout is refused; use undo, edit or remove to correct its kicks. Club and competition library edits and app settings remain in the window. No token savings have been measured.

Disposable checks: `node Scripts/scorebug-check.mjs`, `SCOREBUG_PORT=8680 node Scripts/security-check.mjs`, `SCOREBUG_PORT=8680 node Scripts/mcp-check.mjs`, `node Scripts/mcp-modern-check.mjs` (offline, the 2026-07-28 routing, arguments and hints), and `node Scripts/plugin-check.mjs` after building the plugin. `SCOREBUG_INSTALL_ROOT` makes installation inert: no launch, registration, production quit or CLI symlink.

Review regressions: `sh Scripts/model-check.sh` compiles the actual model and server with canned provider responses and disposable data; `node Scripts/overlay-check.mjs` and `node Scripts/plugin-command-check.mjs` exercise the actual overlay and shared plugin client without a browser or Stream Deck. The model check needs Python 3 and can reuse a scratch build via `SCOREBUG_BUILD_ROOT`; all its default paths are under `/private/tmp/fix-scorebug-*`.

## Local verification [2026-10-01]

Fix round 2 on `release-2026-09-30`: debug/release builds and ad hoc signing pass; 206 CoreChecks, 53 CLI, 27 security runtime, 11 bundled MCP, 20 bundled CLI and 14 plugin checks pass (331 total). Plugin build and Elgato validation pass. The header decoder observation reports the accepted limitation above.

`git log -p --all` was scanned for API/token key prefixes, long hex strings and private-key markers: no secrets detected. The only two long-hex candidates are SwiftPM `originHash` and FlyingFox revision fields in `Package.resolved`. Ignore rules cover local media, data/library/crest stores, logs, `.env` and zip archives. The signed test archive is under `/private/tmp/scorebug-fix2`, not Outputs. Runtime checks use a disposable data directory and isolated `CFFIXED_USER_HOME`; test PID was stopped. Native UI/hardware acceptance was not rerun in this shell-only round.

## Native UI checks

The native control panel uses the tokens in [the design system](../design/DESIGN-SYSTEM.md). Its Settings scene, menu commands and snapshot support do not change the HTTP API or overlay assets.

```sh
swift build --scratch-path /private/tmp/bama/build-scorebug/spm
zsh tools/grid-lint.sh
zsh Scripts/native-style-check.sh
zsh Scripts/native-snapshots.sh /private/tmp/bama/build-scorebug/spm/debug/Scorebug
```

Snapshots use offscreen hosting views and disposable data and preferences. They never order a window on screen, start the server, poll providers, read a fixture key or start updates. The script reports each PNG and its layout JSON. The render is content-only: active titlebars, menu focus, window restoration, VoiceOver navigation and WebKit preview paint still need a live check before release.
