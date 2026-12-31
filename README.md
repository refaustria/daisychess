# DaisyChess — free, open-source chess analysis in your browser

DaisyChess is a free chess analysis and training web app. Import a game or play one, and Stockfish evaluates every position with a live evaluation bar, best-move arrows and a full-game review that explains where the game turned. It also has puzzles, an openings trainer and an endgame trainer. There are no ads, no tracking and no account needed. It is for club players and learners who want to understand their own games, and for people who want to run the whole thing on their own machine.

**Try it:** <https://play.daisychess.org> · **Website:** <https://daisychess.org> · **Source:** <https://github.com/refaustria/daisychess>

![DaisyChess game review: the board with an evaluation bar and the Review tab showing the opening, book exit and move classification](./apps/mobile/store/screenshots/play-tablet-10/01-review-light.png)

## What you can do

- **Analyse** any position or PGN with Stockfish 19, in the browser (WebAssembly, nothing to install) or on a stronger native engine server. Several lines (MultiPV), arrows, evaluation bar, tablebase results for endings with up to 7 pieces.
- **Review a game:** per-move classification, accuracy for both sides, eval graph, key moments and a guided tour of the game; export the annotated PGN.
- **Play against human-like opponents:** Maia (Lc0, levels 1100 to 1900) on a server, or Stockfish at chosen strength.
- **Train:** about 300,000 puzzles from the lichess puzzle database (with a small offline set), puzzles made from your own mistakes, an openings trainer with spaced repetition, and an endgame trainer against a tablebase.
- **Play a friend** by sending a link; no sign-up.
- **Import** your games from lichess and chess.com.
- **Make it yours:** board colours, piece sets, dark and light mode.

## Self-hosting, licence, contributing

- **Run your own:** one host with nginx and systemd is described in [`deploy/README.md`](./deploy/README.md); a Docker Compose setup (web and engine server) is in [`docker/`](./docker/). You can also run a community engine node, see [section 3a](#3a-run-a-community-node).
- **Licence:** GPL-3.0-or-later (see [`LICENSE`](./LICENSE), third-party components in [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md)), **except `apps/site`** (the community website), which is **MIT** (see [`apps/site/LICENSE`](./apps/site/LICENSE)) because the GSAP animation library it uses has a licence that is not GPL-compatible.
- **Contributing:** see [`CONTRIBUTING.md`](./CONTRIBUTING.md). Security policy and threat model: [`docs/SECURITY.md`](./docs/SECURITY.md).
- **Live instance:** <https://play.daisychess.org> · **Community site:** <https://daisychess.org> · **Source:** <https://github.com/refaustria/daisychess>

## How it works

Two analysis backends can be switched at runtime:

- **Browser mode:** Stockfish compiled to WebAssembly runs in a Web Worker on the user's machine. No server required.
- **Server mode:** native Stockfish (and optionally other engines, Lc0 with Maia) runs on a dedicated machine and streams results over WebSocket. Stronger, faster, multi-threaded.

## Status

The milestones through the community engine nodes and hub, puzzles, endgames and the guided review are implemented (see the plan for the full list); the live app is https://play.daisychess.org (ADR-021). Task-level status is in [`docs/PLAN.md`](./docs/PLAN.md), design decisions in [`docs/DECISIONS.md`](./docs/DECISIONS.md) (ADR-001..), the threat model in [`docs/SECURITY.md`](./docs/SECURITY.md), deployment in [`deploy/README.md`](./deploy/README.md) and `docker/`.

| Area                                                                                                                         | State                                                                               |
| ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| Play (board, move list, undo, flip, FEN/PGN import, keyboard navigation)                                                     | done                                                                                |
| Browser engine (Stockfish 19 WASM, MultiPV, eval bar, arrows, line preview)                                                  | done                                                                                |
| Server engine (native Stockfish 19, WebSocket, limits, Origin check)                                                         | done                                                                                |
| Game review (accuracy, eval graph, key moments, annotated PGN export)                                                        | done                                                                                |
| Engine registry and multi-engine comparison                                                                                  | done (Stockfish; other UCI engines are configurable on the server)                  |
| Human-like engine: Lc0 + Maia 1100–1900 on the server (`style: human`, 1-node policy move, move probabilities)               | done (ADR-019: server, play vs Maia, review hints; M23-1..3)                        |
| Theming (board colours, piece sets Cburnett/Letters, coordinates, highlights, sounds, dark/light)                            | done                                                                                |
| Accessibility / performance pass                                                                                             | done (axe e2e checks, keyboard-operable tabs; the board itself is mouse/touch only) |
| Play a friend via link (rooms on the server: nickname, time control, colour; reconnect, draw/resign/abort/claim, spectators) | done (ADR-013, M16-1/2)                                                             |
| Puzzles (stage 1: lichess puzzle database, rating, daily, rush, filters, offline starter; ADR-023)                           | done (stage 2, puzzles from your own mistakes, included)                            |
| Endgames (puzzle filter, tablebase in analysis and review, tour stop, endgame trainer; ADR-025)                              | done                                                                                |
| Accounts                                                                                                                     | not built (non-goal for v1)                                                         |

---

## 1. Goals

| Goal        | Description                                                                                                                             |
| ----------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Play        | Drag-and-drop board, legal-move highlighting, undo, flip, move list with SAN notation                                                   |
| Import      | Load PGN (file upload or paste), FEN input, navigate with keyboard arrows                                                               |
| Analyze     | Live engine evaluation of the current position, top-N lines (MultiPV), best-move arrows                                                 |
| Eval bar    | Vertical bar next to the board, centipawn → win-probability mapping, mate display (M3)                                                  |
| Game review | Analyze all moves of a game, classify (best / good / inaccuracy / mistake / blunder), accuracy per side                                 |
| Engines     | Pluggable engine registry; enable/disable engines, run several in parallel for comparison                                               |
| Backends    | Switch between browser (WASM) and server (native) analysis at any time                                                                  |
| Look & feel | Clean, modern board (Lichess-like default: brown/beige squares, cburnett pieces); themes for colors, pieces, coordinates, dark/light UI |

Non-goals (for v1): online multiplayer, user accounts, opening database, cloud storage.

---

## 2. Architecture

```
daisychess/
├── apps/
│   ├── web/                 # Vite + React + TypeScript frontend
│   └── server/              # Node.js (TypeScript) engine server, WebSocket API
├── packages/
│   ├── engine-core/         # Shared: UCI parser, Engine interface, eval types, cp→% mapping
│   └── ui-theme/            # Board/piece themes (CSS + assets)
├── engines/                 # Native engine binaries / NNUE files for the server (git-ignored, fetched by script)
├── docker/                  # Dockerfiles + compose for server mode
├── .claude/                 # Claude Code agent definitions and project memory
├── CLAUDE.md
└── README.md
```

### 2.1 Frontend (`apps/web`)

- **Vite + React 18 + TypeScript**, state via Zustand.
- **Board:** `chessground` (the Lichess board library). Pure CSS theming → easy customization.
- **Rules / notation:** `chess.js` for move generation, FEN, PGN parsing, SAN.
- **Engine access:** a single `EngineClient` interface with two implementations:
  - `WasmEngineClient` — loads a WASM engine inside a Web Worker.
  - `RemoteEngineClient` — talks to the server over WebSocket.
- **Layout:** a single page (`/`): board + eval bar, engine panel, and tabs for Moves, Play, Openings, Live, Friend, Import, Review, Explorer and Settings (all but Moves and Import are lazy-loaded). There is no router.
- Structure and dev hooks: [`apps/web/README.md`](./apps/web/README.md).

Browser engine builds (from the `stockfish` npm package, Stockfish 19; the two lite builds plus the `full` build as an opt-in download):

| Build                           | Size   | Needs COOP/COEP headers | Use                                           |
| ------------------------------- | ------ | ----------------------- | --------------------------------------------- |
| `lite-single`                   | small  | no                      | default, works everywhere                     |
| `lite` (multi-thread)           | small  | yes                     | if headers available                          |
| `full` (multi-thread, big NNUE) | ~75 MB | yes                     | not shipped (idea: opt-in "maximum strength") |

The site must set `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` in production to unlock `SharedArrayBuffer` for multi-threaded WASM. Detect support at runtime and fall back gracefully.

**Browser engine memory (ADR-015).** Each WASM instance costs ~60 MiB (`lite-single`) to ~155 MiB (`lite`, 4 threads) plus a 128 MiB…2 GiB `WebAssembly.Memory`, so instances are budgeted:

- The game review, the openings drill and Play vs Engine share **one pooled browser engine** (`apps/web/src/engine/wasmPool.ts`): one holder at a time (a drill check waits for a running review), disposed 20 s after the last use. Server reviews/drills (ADR-014) do not touch it.
- `engine/memoryBudget.ts` detects iOS/iPadOS (also the Mac user agent of iPadOS) and low `deviceMemory` (≤ 2 GiB): there the live analysis runs **one browser engine** at a time (the picker says "Memory budget: one browser engine at a time on this device"), with **at most 2 threads** (labels, the Threads select and the engine itself are capped), the multi-threaded build starts through `engine-shim/stockfish-memory-shim.js` (shared memory maximum 512 MiB instead of 2 GiB), and the live engine is released while a review/drill/game pauses it.
- An out-of-memory (or other worker) failure restarts the engine once single-threaded for the rest of the session and shows one notice in the engine panel ("Browser engine restarted with 1 thread after running out of memory"); if that fails too, the browser engine is disabled until the user retries, and the review/drill switch to the server when one is configured (except with the "Browser" review setting).
- `window.__daisychess.wasmInstances()` reports live/peak/created instances (e2e `engine-memory.spec.ts`).

### 2.2 Server (`apps/server`)

- **Node.js 20 + TypeScript**, `ws` for WebSocket, `fastify` for health/REST endpoints.
- Spawns native engine processes (child_process) and speaks UCI over stdin/stdout.
- **Engine pool:** N engine instances per engine type; sessions are leased per client, with idle timeout and hard limits on depth/time/MultiPV to protect the machine.
- **Engine registry** (`engines.json`): name, binary path, NNUE path, default options (Threads, Hash), enabled flag. Stockfish 19 is the default (official "universal" Linux build, picks the instruction set at runtime); others (e.g. Lc0, Fairy-Stockfish) are optional.
- **Setup script** `scripts/fetch-engines.sh` downloads/compiles engines for the host CPU (x86-64 AVX2 / BMI2 / Apple Silicon detection).
- Dockerfile + `docker-compose.yml` for one-command deployment.

### 2.3 Protocol (browser ⇄ server)

JSON text frames over WebSocket (`/ws`), one message per frame, discriminated by `type`. The schemas, types and parsers live in `packages/engine-core/src/protocol.ts` (Zod); the design is recorded in ADR-006. `PROTOCOL_VERSION` is carried by `hello`/`welcome`; a mismatch is answered with `error: protocol_mismatch`.

```jsonc
// client → server
{ "type": "hello", "protocolVersion": 1, "client": { "name": "daisychess-web", "version": "0.1.0" }, "token": "…" }  // token only if the server sets ACCESS_TOKEN
{ "type": "analyze", "sessionId": "tab-1", "searchId": 7, "engine": "stockfish", "fen": "...",
  "multipv": 3, "depth": 24, "movetime": 5000, "threads": 4, "hash": 256 }   // all after fen optional; no depth/movetime = infinite
{ "type": "stop", "sessionId": "tab-1" }        // stops the running search, bestmove follows
{ "type": "release", "sessionId": "tab-1" }     // frees the leased engine instance
{ "type": "ping", "t": 1700000000000 }

// server → client
{ "type": "welcome", "protocolVersion": 1, "serverVersion": "0.1.0",
  "limits": { "maxDepth": 30, "maxMultipv": 5, "maxThreads": 4, "maxHash": 512, "maxMovetimeMs": 600000, "maxSessionsPerConnection": 2 },
  "engines": [{ "id": "stockfish", "name": "Stockfish 19", "enabled": true, "defaults": { "threads": 4, "hash": 256 } }] }
{ "type": "info", "sessionId": "tab-1", "searchId": 7,
  "info": { "depth": 18, "multipv": 1, "score": { "cp": 35 }, "pv": ["e2e4", "e7e5"], "nps": 1200000 } }  // score = side to move (raw UCI)
{ "type": "bestmove", "sessionId": "tab-1", "searchId": 7, "bestMove": { "move": "e2e4", "ponder": "e7e5" }, "reason": "completed" }
{ "type": "error", "code": "limit_exceeded", "message": "depth 40 exceeds the server limit of 30", "sessionId": "tab-1", "searchId": 8 }
{ "type": "pong", "t": 1700000000000 }
```

- A **session** (`sessionId`, client-chosen) leases one engine instance; it is created by the first `analyze`, freed by `release`, by an idle timeout or when the socket closes. Several sessions per connection allow multi-engine comparison, bounded by `limits.maxSessionsPerConnection`.
- Each `analyze` starts a **search** (`searchId`, client-chosen, unique per session). A new `analyze` on a session with a running search stops it first; every accepted search ends with exactly one `bestmove` (or an `error` carrying its `searchId`).
- `info` scores are side-to-move, like UCI; the client converts with `infoToWhitePov` exactly as the WASM client does.
- **Access token** (optional, ADR-010/013): a server started with `ACCESS_TOKEN` answers a `hello` without the matching `token` (max 256 chars, compared in constant time) with a _restricted_ `welcome` — `engines: []`, `capabilities: { analysis: false, rooms: true }` — and rejects every `analyze` with `error: unauthorized`; rooms work without the token. With the token (or on a public server) `capabilities` is `{ analysis: true, rooms: true }`. Additive: `PROTOCOL_VERSION` stays 1.
- Error codes: `invalid_message`, `protocol_mismatch`, `handshake_required`, `unknown_engine`, `limit_exceeded`, `no_capacity`, `session_not_found`, `engine_crashed`, `rate_limited`, `internal_error`, `unauthorized`, `forbidden` (analysis while playing in a room).
- `welcome.capabilities` is `{ analysis, rooms, reviewStore? }` — `reviewStore: true` when the server stores reviews (ADR-017, below).

**Rooms — play a friend via link** (ADR-013, additive `room.*` messages on the same socket). The server validates moves (chess.js), runs the clocks and sends the full `room.state` snapshot to every member after each change; room-level failures come as `room.error`.

```jsonc
// client → server (all but room.create carry roomId; one room per connection)
{ "type": "room.create", "nick": "Alice", "clock": { "initialMs": 180000, "incrementMs": 2000 }, "color": "random" }  // clock: null = no clock
{ "type": "room.join", "roomId": "…", "nick": "Bob" }            // takes the free seat (game starts) or spectates; without nick: spectate only
{ "type": "room.attach", "roomId": "…", "playerToken": "…" }    // reconnect / reload with the token from room.seat
{ "type": "room.move", "roomId": "…", "uci": "e7e8q" }
{ "type": "room.resign" | "room.abort" | "room.claim" | "room.leave", "roomId": "…" }
{ "type": "room.draw", "roomId": "…", "action": "offer" | "accept" | "decline" }

// server → client
{ "type": "room.seat", "roomId": "…", "playerToken": "…", "color": "white" }   // on create / join with a free seat
{ "type": "room.state", "roomId": "…", "status": "playing", "you": "white", "spectators": 0,
  "players": { "white": { "nick": "Alice", "connected": true }, "black": { "nick": "Bob", "connected": false } },
  "startFen": "…", "fen": "…", "moves": ["e2e4", "e7e5"],
  "clock": { "initialMs": 180000, "incrementMs": 2000, "white": 171000, "black": 180000, "running": "white" },  // null without a clock
  "drawOffer": "black", "claimableAt": 1700000060000, "result": "1-0", "reason": "timeout", "serverTime": 1700000000000 }
{ "type": "room.error", "roomId": "…", "code": "not_your_turn", "message": "it is not your turn" }
```

- Link: `https://play.daisychess.org/#/room/<roomId>` (22 URL-safe chars, 128 random bits). The `playerToken` (43 chars, 256 bits) is kept in `localStorage`, never in the URL.
- Clocks: Fischer increment; the first two plies are untimed; from the third the server charges on move arrival and flags (`reason: timeout`; a draw if the opponent cannot mate). Displayed time of `clock.running` = `clock[running] - (now - receivedAt)`.
- Disconnects: the seat stays, the clock runs; the opponent may `room.claim` from `claimableAt` (60 s); both gone → `abandoned`. `abort` only before both sides moved; `reason` is one of `checkmate stalemate draw resign timeout abort abandoned agreement` (no `result` = no game was played).
- Fair play: a player in a running room gets `forbidden` on `analyze`. Limits: `ROOM_MAX_ROOMS` 200, 10 creations / 10 min per address, waiting rooms expire after 15 min, finished rooms are kept 10 min, 10 spectators per room, nick 1–20 chars.
- `room.error` codes: `room_not_found`, `room_full`, `bad_token`, `not_a_player`, `not_your_turn`, `illegal_move`, `bad_state`, `too_many_rooms`.

**Review store** (ADR-017, additive `review.*` messages on the same socket). Finished game reviews and position evaluations are kept on the server (SQLite) under the game's hash, so every device gets the same review for the same game. Reads are open to every connection; writes need the access token.

```jsonc
// client → server
{ "type": "review.get", "gameKey": "<sha256 hex>", "startFen": "…", "moves": ["e4", "e5", "Nf3"] }       // SAN moves, 2…1000 plies
{ "type": "review.put", "gameKey": "…", "startFen": "…", "moves": […], "preset": "deep",
  "record": { "version": 1, "options": { "depth": 18 }, "engine": { "kind": "server", "name": "Stockfish 19", "threads": 4 },
              "summary": { /* ReviewSummary */ }, "moveDetails": { "1": { /* best line, evals, swing … */ } } } }
{ "type": "review.positions.get", "optsKey": "mt:300", "fens": ["…"] }                                     // ≤ 64 FENs per message
{ "type": "review.positions.put", "optsKey": "d:18", "entries": [{ "fen": "…", "result": { "eval": { "cp": 20 }, "bestMove": "e2e4", "pv": ["e2e4"], "depth": 24 } }] }
{ "type": "review.stats.get" }

// server → client (one answer per request, correlated by gameKey / optsKey)
{ "type": "review.record", "gameKey": "…", "found": true, "preset": "deep", "record": { … }, "createdAt": 1761000000000 }
{ "type": "review.stored", "gameKey": "…", "stored": false, "reason": "unauthorized" }   // unauthorized | disabled | key_mismatch | illegal_game | too_large | superseded | quota | storage_error
{ "type": "review.positions", "optsKey": "mt:300", "results": { "<fen>": { "eval": { "cp": 20 }, "depth": 21 } } }
{ "type": "review.positions.stored", "optsKey": "d:18", "stored": true }
{ "type": "review.stats", "enabled": true, "reviews": 123, "positions": 45000, "bytes": 1200000000, "maxBytes": 5000000000 }
```

- `gameKey` = SHA-256 of `daisychess-review-v1\n<startFen>\n<uci moves>` (`reviewGameKey` in engine-core). The server replays the SAN moves with chess.js and recomputes the key, so nothing can be stored under a foreign key (`key_mismatch`); a stronger stored preset is never replaced by a weaker one (`superseded`).
- Frames of `review.put`, `review.record`, `review.positions.put` and `review.positions` may be up to `MAX_LARGE_MESSAGE_BYTES` (1 MiB + 128 KiB); every other type keeps the 16 KiB limit. A record is at most 1 MiB of JSON.
- Limits: 20 reads/s and 20 writes per 4 s per connection (`rate_limited`), `REVIEW_PUT_PER_IP_PER_DAY` (500) writes per address and day (`quota`), `REVIEW_STORE_MAX_BYTES` (5 GB) on disk with least-recently-used eviction. Nothing personal is stored: no headers, names or addresses.

### 2.4 Shared (`packages/engine-core`)

- `Engine` interface: `load()`, `setOptions()`, `analyze(fen, {depth, movetime, multipv})` → async iterable of `EngineInfo`, `stop()`, `dispose()`.
- UCI line parser (`info … score cp/mate … pv …`, `bestmove`).
- `cpToWinProbability(cp)` using the Lichess sigmoid (`50 + 50 * (2 / (1 + exp(-0.00368208 * cp)) - 1)`), mate handling, eval-bar clamping.
- Move classification thresholds for game review.

### 2.5 Human-like engine: Lc0 + Maia (ADR-019)

The server can also play (and predict) like a human. [Maia](https://github.com/CSSLab/maia-chess) (CSSLab, GPL-3.0) is a set of nine Lc0 networks trained to predict the moves lichess players of a given rating actually play: `maia-1100` … `maia-1900`. Each runs as an [Lc0](https://github.com/LeelaChessZero/lc0) process (`engines/lc0/lc0`, built by `pnpm build-lc0`; weights in `engines/maia/` from `pnpm fetch-engines`) with a 1-node search: `go nodes 1` returns the policy head's most likely move, no search strength is added. Everything runs server-side only; nothing of Lc0/Maia is shipped to the browser.

Protocol (additive, `PROTOCOL_VERSION` stays 1):

```jsonc
// welcome.engines[] gains style/rating/maxNodes for human-like engines (absent for Stockfish)
{ "id": "maia-1500", "name": "Maia 1500", "enabled": true, "defaults": { "threads": 1, "hash": 16 },
  "style": "human", "rating": 1500, "maxNodes": 1 }
// welcome.limits gains maxNodes (default 10000, env MAX_NODES); analyze gains an optional node limit
{ "type": "analyze", "sessionId": "play", "searchId": 3, "engine": "maia-1500", "fen": "…", "nodes": 1 }
// the last info of a search carries the top-5 policy (how often 1500 players play each move here)
{ "type": "info", "sessionId": "play", "searchId": 3,
  "info": { "depth": 1, "multipv": 1, "score": { "cp": 99 }, "pv": ["e2e4"], "nodes": 1,
            "policy": [{ "uci": "e2e4", "p": 0.5022 }, { "uci": "d2d4", "p": 0.2334 }, { "uci": "c2c4", "p": 0.0497 }, …] } }
{ "type": "bestmove", "sessionId": "play", "searchId": 3, "bestMove": { "move": "e2e4" }, "reason": "completed" }
```

- `analyze` without `nodes` on an engine with `maxNodes` runs exactly `maxNodes` nodes (Maia: 1); `nodes` above the engine's `maxNodes` or above `limits.maxNodes` is `limit_exceeded`. `depth`/`movetime` may be combined (whichever ends first). A checkmated/stalemated position gives `bestMove: null` and no `info`.
- `info.policy` (`PolicyEntry { uci, p }`, `p` as a fraction 0…1, most probable first, at most 10 entries, the server sends 5) is parsed from Lc0's `VerboseMoveStats` lines (`parseLc0MoveStats`/`topPolicy` in engine-core) and sent once per search as one more `info` (the last one, plus `policy`) right before `bestmove`. Other engines never send `policy`.
- Resources: one Lc0 process is ~2.4 MB on disk, ~16 MB RSS at rest, 2 threads; a 1-node move takes ~1 ms (p90 7 ms) on a warm process, the first move of a fresh process ≤ 100 ms (network load). All nine levels share one process cap (`MAIA_MAX_PROCESSES`, default 3; registry `group: "maia"`): at the cap the least recently used idle Maia process is replaced, when all are busy `analyze` gets `no_capacity`. Maia sessions count against the same per-connection/per-IP session caps and need the access token like every analysis; the fair-play lock (`forbidden` while playing in a room) applies too.
- `MAIA=off` disables the nine entries; they are also disabled (one warning) when the binary or a weights file is missing. `/health/detail` lists them with `group: "maia"` and `processGroups.maia {processes, max}`.

---

## 3. Features in Detail

### Evaluation bar

- Vertical bar beside the board, white share from the bottom, animated transitions.
- Shows numeric eval (`+0.3`, `-1.7`, `M4`), always from White's perspective, flips with the board.

### Live analysis panel

- Engine selector (per backend), depth/time control, MultiPV 1–5, threads/hash (server mode).
- Each line: eval, depth, moves in SAN; click a line to preview it on the board; hover shows arrow.
- Multiple engines can run simultaneously and are shown as separate tabs/columns.

### PGN import & navigation

- Drop a `.pgn` file or paste text; multi-game files show a picker.
- Move list (main line, no variations yet); keyboard navigation (←/→/Home/End); FEN copy.

### Play vs engine

- Play tab: pick colour, strength (Elo presets) and thinking time; promotion dialog, takeback, resign, rematch, "Review this game". Live analysis and Review are paused during a game; loading a position or PGN aborts it.

### Play a friend via link

- Friend tab: pick a nickname, time control (presets, custom or no clock) and colour, then "Create link" and send the link (`https://play.daisychess.org/#/room/<id>`) to your friend. No account and no server token needed.
- Your friend opens the link, picks a nickname and joins; the game starts. Anyone opening the link after both seats are taken watches.
- The server runs the rules and the clocks (shown in the player bars; the first move of each side is untimed). Draw offers, resign, abort before both have moved, and "Claim victory" when the opponent stays disconnected for 60 s. A reload or a lost connection re-attaches to your seat (the seat secret stays in this browser's localStorage).
- Engines, review and explorer are locked while you play (fair play); the game is reviewed automatically afterwards. "Play again" creates a new link with colours swapped.

### Openings trainer

- Openings tab: search the ~3,900 named openings and variations by name or ECO code (e.g. "Italian", "B90"); each entry shows how many sub-variations it has.
- **Browse**: the line move by move (click a move to see the position on the board, with the move list, opening name and review working as for an imported game) and the named branches at that move.
- **Drill**: choose White, Black or both (alternating) and start. The app plays the book moves of the other side (main lines more often, side lines now and then). Your book moves are confirmed ("Book: <variation>"); a move outside the book is checked by the engine (same engine choice as the review: server when configured, else the browser): within 0.3 pawns of the best move it is "Not book, but fine" and the line ends out of book, otherwise you see the eval loss, the best move and its line on the board and in text, and "Try again". At the end: moves right first try, mistakes, and Repeat / Next variation / Play on vs engine.
- Spaced repetition (stored only in this browser, localStorage `daisychess.trainer`): a variation drilled without a mistake comes back after 1, 2.5, 6 … days; one with a mistake is due again at once. "Due" filters the due variations, "Train due" starts the earliest. The live analysis is paused during a drill, and no drill runs during live, friend or engine games (starting one ends the drill).

### Puzzles

- Puzzles tab: tactics from the lichess puzzle database (CC0; 302,770 curated puzzles in 171 static shards at `/puzzles/v1/`, plus a 6,000-puzzle starter bundled in the app so it works offline). Solve by moving on the board or by typing the move in SAN; wrong move shows "Try again", with hint, "Show solution" and "Analyse" (opens the position in the analysis board). The first attempt of a puzzle is rated: a Glicko-2 puzzle rating (stored only in this browser, localStorage) picks puzzles near your level.
- Filters by theme and by opening family/variation; "Puzzles from this opening" in the Openings tab opens the Puzzles tab with that opening filtered.
- Daily puzzle (same for everyone, rated on the first attempt of the day) with a streak and a 30-day strip; Puzzle Rush (3 or 5 minutes, three strikes, best scores kept).
- Offline: Filters has "Keep puzzles for offline use" to cache shards around your rating on the device; with `/puzzles/v1/` unreachable the app falls back to the bundled starter.
- Your mistakes (stage 2): puzzles made from the mistakes in your own reviewed games. Every reviewed game is noted in a local ledger (IndexedDB `daisychess-puzzles`, at most 500 games) with the side you played (from the game source, the PGN names matched against Settings → Puzzles "My names", the lichess login and the import usernames; otherwise asked once). "Find puzzles in my games" takes the reviews (local cache; the server review store only when a token is set), lets the engine check each of your mistakes (multipv 2; the puzzle is kept only if the best move is clearly better, e.g. a missed mate) and stores it with a spaced-repetition schedule. "Train due" solves the due ones (unrated, a correct first try pushes the next review out, a miss brings it back at once); each puzzle has "Open game" (jumps to the ply) and delete. Search can be cancelled and pauses during human games. Everything stays on the device (`docs/PRIVACY.md`).
- Attribution: puzzles are from the lichess.org puzzle database, CC0 (see `THIRD_PARTY_NOTICES.md`). Requests for the static files carry no identifier (`docs/PRIVACY.md`).

### Endgames

- **Puzzles:** the Puzzles filters have an "Endgames" select (pawn, knight, bishop, rook, queen and queen-and-rook endings); the offline starter has a floor of endgame puzzles for every theme (ADR-025 section 5).
- **Tablebase in analysis and review (M32, ADR-025):** for positions with up to 7 pieces and no castling rights the analysis board shows the exact result (a "Tablebase" panel with the moves ranked as win, draw or loss, the eval bar reads `TB`, `M14` or 100/50/0), and the review marks a move that throws away a win or a draw ("throws away the win") with a `TB` badge and a line on the move card. Sources, in order: the tables on the device (the basic endgames, 801 kB in the app, plus the optional rook endgames download of 20.9 MB in Settings → Endgames), then the lichess tablebase. Setting "Tablebase lookups": **lichess** (default), **On this device only**, **Off**. **Privacy:** with the default, positions with 7 pieces or fewer are sent to `tablebase.lichess.ovh` (lichess sees the position and your IP address, nothing else); "On this device only" and "Off" send nothing; the rook download comes from play.daisychess.org. Nothing is looked up during live, room or engine games.
- **Tour stop:** the guided review also stops where the game enters an endgame (family text, the result from the tablebase when known) with the buttons "Endgame puzzles" and "Train this endgame".
- **Endgame trainer (Endgames tab):** a course of lessons (K+Q vs K, K+R vs K, pawn endings, rook endings, ...) played against a perfect tablebase opponent, with hint, take-back, a mistake budget and spaced repetition; progress stays in the browser. The basic lessons work offline on the bundled tables; the rook lessons need the 20.9 MB download (or lichess online). With the tablebase setting "Off" the trainer still works on the local tables and never calls lichess.

### Online import

- Import tab: fetch recent games of a user from the lichess and chess.com public APIs.

### Engine access

- Settings tab: server access token (sent as `hello.token`; the server enforces it with `ACCESS_TOKEN`). The token is stored per device. Without it the UI says "No server access token on this device — enter it in Settings"; with a stored token the server refused it: "Server access token was rejected — check it in Settings"; only real connection failures say "Server unreachable". Those messages carry an "Open Settings" button that focuses the token field. **Setup link:** "Copy link for another device" (enabled when a token is stored) copies `https://<origin>/#setup-token=<token>`; opening it on another device stores the token there, removes the fragment from the address bar and shows "Server access token saved on this device". Anyone with the link can use your engine server: open it once, then delete it from your messages. Opt-in full-strength browser build (`wasm:full`, ~99 MB, one-time download confirmation).

### Game review

- Batch-analyze every position at configurable depth (server mode recommended).
- Per-move classification and accuracy %, eval graph over the game, "key moments" list.
- Export the annotated PGN.
- **Guided review (M31, ADR-024):** after a review the tour walks through the game and _waits_ at the stops that matter: where the game leaves the opening book (the opening, a short description of its family and typical plans, and the book alternatives with "Show book move") and at your own mistakes and blunders ("Stops at White's mistakes · Switch" picks the side; it is guessed from your names, the game ledger or the board orientation). A mistake card gives a one-line explanation from fixed rules over the position, for example "Nd5 hangs the knight on d5: cxd5 takes it.", the better move, the Maia hint when available and a steppable "Best line ◀ ▶" (keys `[` and `]`) on the board. Next / Enter / Space / → continue, Skip jumps to the next stop, Escape stops. The explanations are rules, not engine insight: they name a hung piece, a missed mate or fork, a lost exchange, and say nothing when no rule fits.
- **"Played like ≈ 1500" (M31, ADR-024 section 5):** under each side's accuracy the review shows what rating the moves resemble. With a Maia-capable server the estimate compares each scored move with what Maia 1100 to 1900 would play (up to 30 undecided, non-book, non-forced moves per side) and shows a likelihood band ("played like ≈ 1540, 1400 to 1700"); without one it falls back to a table from accuracy to rating per speed class ("approximate", muted while a Maia run is under way). It is an estimate from a small sample of one game, not a rating: on a short game or a few positions the band is wide, and the numbers are on the lichess scale, not FIDE or chess.com. It appears only for games with at least 10 scored moves per side, never for the engine's side of a Play-tab game, is written to the stored review record (`elo`) and named in the tour's finish text.
- Where it runs (Settings → "Review engine", ADR-014): **Auto** (default) reviews on the engine server when it is reachable and the access token is accepted, otherwise in the browser; **Browser** always uses the WASM engine (no network); **Server** always tries the server first. On the server the review gets its own session with the server's maximum threads (`MAX_THREADS`) and is released when the run ends. If the server is unreachable, refuses the token, is busy (session cap) or drops mid-review, the rest of the review runs in the browser (already analysed positions are kept) and the Review tab shows "Server unavailable (reason) — reviewing in the browser" (in Auto a missing/wrong token falls back silently). The progress line says where it runs ("Reviewing on server (Stockfish 19, 8 threads)…").
- Review cache (ADR-016): finished reviews are stored in the browser (IndexedDB `daisychess-reviews`, in memory only in private mode), keyed by the start position and the moves (headers do not matter). Loading a game that was reviewed before shows its review at once ("Loaded from cache (reviewed 25 Oct, deep, server)") without running an engine; Start with the same or a weaker preset is disabled ("Already reviewed (deep)"); Deep after Fast runs but reuses every position the Fast run already searched to depth 18 or more. Settings → "Review cache" shows the number of stored reviews and clears them.
- Server review store (ADR-017): when the engine server offers it (`capabilities.reviewStore`), a game not found in the local cache is looked up on the server and, if someone has reviewed it before, shown at once ("Loaded from server (reviewed 25 Oct, deep)") and cached locally. Reviews finished with the access token set are uploaded silently, as are the analysed positions, so a Deep review on an iPad reuses the Fast positions a laptop searched. Reading needs no token; the store keeps only moves and evaluations (no headers or names) and is capped on disk (`REVIEW_STORE_MAX_BYTES`, default 5 GB, least recently used reviews dropped first). Settings → "Review cache" shows "Server: N reviews · X GB of Y GB". "Browser" as review engine never contacts the server.
- Clock times (M22-1): games with `[%clk h:mm:ss(.f)]` / `[%emt …]` comments (lichess exports are requested with `clocks=true`; chess.com PGNs carry `%clk`) keep per-move remaining and spent time; the missing value is derived from the `TimeControl` header (`spent = before − after + increment`), daily games (`1/86400`) are treated as having no live clock. Outside live/engine/friend games the player bars show each side's static remaining time at the displayed move. The review shows "Used 0:42 (12% of remaining) · 0:18 left" per move, a clock graph under the eval graph, a per-player time summary (average, longest think, mistakes in time trouble) and a "time trouble" badge on mistakes/blunders made with less than max(10% of the initial time, 30 s) left; the guided tour appends "(in time trouble)". All of it is derived from the loaded game at render time — the engine review and the cached/stored review records are unchanged — and the annotated PGN export writes `%clk` back.

### Customization

- Board colors (presets + custom picker), piece sets (Cburnett, Letters), coordinates on/off, highlight style, sound on/off, dark/light mode.
- Stored in `localStorage`.

---

## 3a. Run a community node

A **node** lends the engines of one machine (Stockfish, optionally Lc0 with the Maia nets) to a DaisyChess **hub** (ADR-020). It only connects _out_ to the hub over one WebSocket: no open port, no domain, no TLS certificate, works behind NAT.

- **Private node:** only the people you give a player token (`dc1_…`) in the portal can use it. A token can list several of your nodes and optionally fall back to the pool.
- **Pool node:** you also donate part of the machine to strangers (`NODE_POOL=on` plus the pool switch in the portal). The hub spot-checks pool results; nodes whose answers disagree are removed from the pool, and a repeat offender is banned from it.

1. Open the operator portal at `/portal/` of the hub (<https://play.daisychess.org/portal/>), log in with lichess, create a node and copy its node token (`dcn_<id>_<secret>`, shown once).
2. Run the node:

```bash
git clone https://github.com/refaustria/daisychess && cd daisychess
cp docker/node.env.example docker/.env.node      # set NODE_TOKEN, limits, NODE_POOL (HUB_URL: wss://hub.daisychess.org/link)
docker compose -f docker/docker-compose.node.yml --env-file docker/.env.node up -d
docker compose -f docker/docker-compose.node.yml logs -f node    # "link: registered with the hub"
```

3. Create player tokens in the portal; the setup link or QR code puts a token into the web app (Settings).

**Hardware.** Minimum 1 CPU and 512 MB; 2+ CPUs and 1 GB recommended. Each concurrent search uses `MAX_THREADS` cores and about `MAX_HASH_MB + 80 MB` of RAM, so keep `MAX_SESSIONS x MAX_THREADS <= NODE_CPUS`. amd64 uses the Stockfish universal binary, which picks the fastest instruction set at start (CPUs without AVX2 work, just slower); arm64 (Raspberry Pi 4/5, Apple Silicon, Graviton) is built in the image. Lc0 + Maia (human-like play) is optional: `MAIA=off` on very small machines. Details and sizing: [`deploy/README.md`](./deploy/README.md#run-a-community-node).

**Privacy.** Your node sees the positions (FEN) and search settings of the people who use it, but no IP addresses, names or accounts. Do not log or keep them. Read [`docs/PRIVACY.md`](./docs/PRIVACY.md) and [`docs/TERMS.md`](./docs/TERMS.md) first.

## 3b. Hub (self-hosting the community network)

The hub is `apps/server` with `ROLE=hub`: everything the standalone server does, plus the `/link` endpoint for nodes, token routing, the shared pool, spot-checks, a SQLite store for operators, nodes and tokens, and the operator portal API. The portal itself is the static SPA `apps/portal`, served under `/portal/`.

The public hub (ADR-021) runs the app and portal on **play.daisychess.org** (`PUBLIC_ORIGIN`) and takes node links on **wss://hub.daisychess.org/link** (`/link` on play.daisychess.org is an alias). Every URL is configurable (`PUBLIC_ORIGIN`, `ALLOWED_ORIGINS`, the nodes' `HUB_URL`), so a self-hosted hub uses its own names.

Required environment (all variables with defaults: [`apps/server/.env.example`](./apps/server/.env.example), section "ROLE=hub"):

```bash
ROLE=hub
PUBLIC_ORIGIN=https://hub.example.org
ALLOWED_ORIGINS=https://hub.example.org
HUB_ADMIN_LICHESS=your-lichess-name      # becomes administrator at first portal login
# HUB_STORE_PATH defaults to apps/server/data/hub.sqlite (not reproducible: back it up)
```

nginx must proxy `/link` (WebSocket, `limit_req`/`limit_conn`), `/api/portal/` and serve `/portal/` (static, own CSP); lichess login needs the loopback egress proxy on `127.0.0.1:8581` because the service unit has no outbound network (`deploy/nginx/lichess-egress.conf.snippet`). `ROLE=standalone` restores the plain server at any time. Deployment, backups and rollback: [`deploy/README.md`](./deploy/README.md) ("Hub runbook"); security model: [`docs/SECURITY.md`](./docs/SECURITY.md) section 6.

---

## 4. Milestones

| #   | Milestone        | Deliverable                                                                                |
| --- | ---------------- | ------------------------------------------------------------------------------------------ |
| M0  | Repo scaffold    | pnpm workspace, lint/format/test setup, CI (GitHub Actions), `engine-core` skeleton        |
| M1  | Play             | Board, legal moves, move list, flip/undo, FEN/PGN import, keyboard navigation              |
| M2  | Browser engine   | WASM Stockfish worker, `WasmEngineClient`, eval bar, MultiPV panel, arrows                 |
| M3  | Server engine    | `apps/server`, engine pool, WebSocket protocol, `RemoteEngineClient`, backend switch in UI |
| M4  | Game review      | Batch analysis, move classification, accuracy, eval graph, annotated PGN export            |
| M5  | Engines & themes | Engine registry (browser + server), multi-engine comparison, theming UI                    |
| M6  | Polish & deploy  | COOP/COEP hosting, Docker image, docs, performance pass, accessibility                     |

Each milestone is broken into GitHub issues by the orchestrator before any implementation starts.

---

## 5. Working Model for Claude Code

> **For Claude Code:** this repository is run by an orchestrating Claude Code session that acts as project manager only. It does not implement features itself; it plans, delegates to sub-agents, reviews and integrates. See [`CLAUDE.md`](./CLAUDE.md).

The Claude Code session in this repo is the **project manager / orchestrator**. Its job:

1. Keep the plan (milestones → issues) current and in `docs/PLAN.md`.
2. Break work into well-scoped tasks with acceptance criteria.
3. Delegate every implementation task to a sub-agent; never write feature code in the orchestrator session.
4. Review returned work (diff, tests, lint), request fixes, then integrate and commit.
5. Record decisions in `docs/DECISIONS.md` (ADR style).

### Agent tiers and model routing

| Tier        | Model                                   | Use for                                                                                                           |
| ----------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `worker`    | Claude Sonnet 5.5 (`claude-sonnet-5-5`) | Regular tasks: components, tests, styling, docs, small bug fixes, scripts                                         |
| `senior`    | Claude Opus 5.5 (`claude-opus-5-5`)     | Hard tasks: engine pool & concurrency, WebSocket protocol, WASM worker integration, performance work, tricky bugs |
| `architect` | Claude Fable 5.1 (`claude-fable-5-1`)   | Architecture, cross-cutting design, protocol decisions, security review, anything the senior tier failed on twice |

Routing rules:

- Default to `worker`. Escalate to `senior` when the task touches concurrency, process management, engine protocols, or performance.
- Use `architect` for any task that changes interfaces in `packages/engine-core`, the WebSocket protocol, or the repo structure — and for unblocking tasks after two failed attempts.
- One task per agent run; agents receive the task description, acceptance criteria, relevant file paths and the coding conventions below. They return a summary, the diff, and test results.

Sub-agent definitions live in `.claude/agents/` (one file per tier with its model set). See `CLAUDE.md` for the exact prompts and conventions.

### Definition of Done (every task)

- Code compiles, `pnpm lint` and `pnpm test` pass.
- New behavior has tests (unit for `engine-core`, component tests for UI, integration for server).
- No console errors; no new `any` types without justification.
- Commit message follows Conventional Commits.

---

## 6. Development

Requirements: Node >= 20, pnpm. Ports: web dev server **5180**, engine server **8580** (ADR-001); Docker publishes the UI on 8080.

```bash
pnpm install
pnpm fetch-engines  # downloads native Stockfish 19 (NNUE embedded, checksum-verified) and the Maia nets into ./engines
pnpm build-lc0      # builds Lc0 (CPU/Eigen, no AVX needed) into ./engines/lc0 for the Maia engines (ADR-019); needs meson, ninja, g++, libeigen3-dev, zlib1g-dev
pnpm dev:web        # http://localhost:5180 (browser mode works without the server)
pnpm dev:server     # http://127.0.0.1:8580 (/ws, /health); needs the engines above
pnpm lint           # eslint + typecheck of all packages
pnpm test           # Vitest, all packages
pnpm e2e            # Playwright (builds the web app, serves it on :4180); first run: pnpm --filter @daisychess/web exec playwright install chromium
pnpm build
```

Server configuration is read from the environment (see `apps/server/.env.example`; no `.env` auto-loading, use `node --env-file`):

| Variable                                                                                                                                                                         | Default                                                             | Meaning                                                                                                                                                 |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT` / `HOST`                                                                                                                                                                  | `8580` / `127.0.0.1`                                                | listen address                                                                                                                                          |
| `ALLOWED_ORIGINS`                                                                                                                                                                | same host as the request                                            | comma-separated `scheme://host[:port]` allowed to open `/ws`, or `*` (ADR-008); production sets `https://play.daisychess.org`                           |
| `MAX_SESSIONS`                                                                                                                                                                   | `4`                                                                 | global cap on leased engine instances                                                                                                                   |
| `MAX_SESSIONS_PER_IP`                                                                                                                                                            | unset                                                               | per-client-address cap, must not exceed `MAX_SESSIONS`                                                                                                  |
| `MAX_SESSIONS_PER_CONNECTION`, `MAX_DEPTH`, `MAX_MULTIPV`, `MAX_THREADS`, `MAX_HASH_MB`, `MAX_MOVETIME_MS`                                                                       | see `.env.example`                                                  | per-request limits announced in `welcome.limits`                                                                                                        |
| `ENGINE_IDLE_MS`, `SESSION_IDLE_MS`                                                                                                                                              | `300000`, `600000`                                                  | idle timeouts                                                                                                                                           |
| `ENGINES_CONFIG`                                                                                                                                                                 | `apps/server/engines.json`                                          | engine registry                                                                                                                                         |
| `LOG_LEVEL`                                                                                                                                                                      | `info`                                                              | pino level                                                                                                                                              |
| `ACCESS_TOKEN`                                                                                                                                                                   | unset (public)                                                      | shared token for analysis (ADR-010); without it clients are restricted to rooms (ADR-013)                                                               |
| `ROOM_MAX_ROOMS`, `ROOM_MAX_SPECTATORS`, `ROOM_CREATE_PER_IP`, `ROOM_CREATE_WINDOW_MS`, `ROOM_WAITING_TTL_MS`, `ROOM_FINISHED_TTL_MS`, `ROOM_IDLE_TTL_MS`, `ROOM_CLAIM_GRACE_MS` | `200`, `10`, `10`, `600000`, `900000`, `600000`, `7200000`, `60000` | room limits and lifetimes (ADR-013)                                                                                                                     |
| `REVIEW_STORE`                                                                                                                                                                   | `on`                                                                | `off` disables the server-side review store (ADR-017); `welcome.capabilities.reviewStore` is then false                                                 |
| `REVIEW_STORE_PATH`                                                                                                                                                              | `apps/server/data/reviews.sqlite`                                   | SQLite file of the review store (directory created; needs a writable path — see `deploy/README.md`)                                                     |
| `REVIEW_STORE_MAX_BYTES`                                                                                                                                                         | `5000000000` (5 GB)                                                 | disk cap of the review store; least recently used positions, then reviews, are evicted down to 90 %                                                     |
| `REVIEW_PUT_PER_IP_PER_DAY`                                                                                                                                                      | `500`                                                               | review/position writes per client address and UTC day (`reason: quota`)                                                                                 |
| `MAX_NODES`                                                                                                                                                                      | `10000`                                                             | cap on `analyze.nodes` (ADR-019), announced as `limits.maxNodes`                                                                                        |
| `MAIA`                                                                                                                                                                           | `on`                                                                | `off` disables the Lc0 + Maia engines (registry group `maia`, ADR-019); they are also off when `engines/lc0/lc0` or a net in `engines/maia/` is missing |
| `MAIA_MAX_PROCESSES`                                                                                                                                                             | `3`                                                                 | total Lc0 processes of all Maia levels (~16 MB RSS each)                                                                                                |

### Deployment

- Production (nginx + Let's Encrypt, systemd unit, COOP/COEP): [`deploy/README.md`](./deploy/README.md).
- Docker (server mode in one command):

```bash
docker compose -f docker/docker-compose.yml up --build -d   # web UI + /ws + /health on http://localhost:8080
docker compose -f docker/docker-compose.yml down
```

`server` (`docker/server.Dockerfile`) runs Node 22 with Stockfish fetched at build time (`STOCKFISH_VERSION` / `STOCKFISH_ARCH` build args) as non-root under `tini`; port 8580 is only reachable inside the compose network. `web` (`docker/web.Dockerfile`, `docker/nginx.web.conf`) serves the build with COOP/COEP headers and proxies `/ws` and `/health`. Configure with `docker/server.env`; the registry is `docker/engines.docker.json`.

---

## 7. Licenses

Stockfish and Fairy-Stockfish are GPLv3; shipping their binaries or WASM builds makes this project GPLv3 as well. `chessground` is GPLv3, `chess.js` is BSD-2. This repository is licensed under **GPL-3.0-or-later** (see `LICENSE`; bundled and downloaded components are listed in `THIRD_PARTY_NOTICES.md`).
