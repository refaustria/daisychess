// Content-Security-Policy for the DaisyChess SPA (docs/SECURITY.md, "Content-Security-Policy").
// Single source of truth: vite.config.ts sends it from `vite preview`, and
// `node scripts/check-csp.mjs` verifies that the nginx configs (deploy/nginx, docker) carry
// exactly PRODUCTION_CSP. Plain ESM so the check script runs on Node 20 without a TS loader.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** `'sha256-…'` sources for every inline <script> (no attributes) in the given HTML. */
export function inlineScriptHashes(html) {
  return [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    (m) =>
      `'sha256-${createHash('sha256')
        .update(m[1] ?? '')
        .digest('base64')}'`,
  );
}

/** Public host of the app (ADR-021); the default of every build and of PRODUCTION_CSP. */
export const APP_HOST = 'play.daisychess.org';

/**
 * Host of the second, independent standalone instance (ADR-026): its own vhost
 * (deploy/nginx/c.referee.at.conf) sends {@link C_REFEREE_CSP}.
 */
export const C_REFEREE_HOST = 'c.referee.at';

/** A bare DNS host name (no scheme, port, path or wildcard). */
const HOST_RE = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,62}$/;

/**
 * Build-time host of the web build (ADR-026): `DAISYCHESS_APP_HOST` (e.g. `c.referee.at`) or
 * {@link APP_HOST} when unset or empty. It names the lichess OAuth client id (`__APP_HOST__`,
 * vite.config.ts) and the engine WebSocket in the `vite preview` policy; the production header
 * itself comes from the vhost's nginx map. Throws for anything that is not a bare host name.
 * @param {Record<string, string | undefined>} [env]
 */
export function appHostFromEnv(env = process.env) {
  const host = (env.DAISYCHESS_APP_HOST ?? '').trim().toLowerCase();
  if (!host) return APP_HOST;
  if (!HOST_RE.test(host)) {
    throw new Error(`DAISYCHESS_APP_HOST must be a bare host name (e.g. c.referee.at), got ${host}`);
  }
  return host;
}

const indexHtml = readFileSync(new URL('./index.html', import.meta.url), 'utf8');

/**
 * Production policy of the app served from `host` (default {@link APP_HOST}); `extraConnect`
 * appends connect-src sources (used for e2e and the mobile meta policy only).
 * @param {string[]} [extraConnect]
 * @param {string} [host]
 */
export function buildCsp(extraConnect = [], host = APP_HOST) {
  return [
    "default-src 'self'",
    // Only inline script: the static theme bootstrap in index.html, allowed by hash.
    // 'wasm-unsafe-eval': WebAssembly compilation in the Stockfish worker. No 'unsafe-eval'.
    ["script-src 'self'", ...inlineScriptHashes(indexHtml), "'wasm-unsafe-eval'"].join(' '),
    // Engine worker and Emscripten pthread workers load from same-origin URLs (no blob:).
    "worker-src 'self'",
    // Stylesheets only. React style props and chessground write through the CSSOM, which
    // style-src does not govern, so no 'unsafe-inline'.
    "style-src 'self'",
    // Piece sets and chessground board SVGs are data: URIs.
    "img-src 'self' data:",
    "font-src 'self'",
    // Engine server WebSocket (same origin), the online game import APIs, the lichess opening explorer
    // and the lichess tablebase (ADR-025 §2; also in the mobile meta policy, which derives from this).
    [
      `connect-src 'self' https://lichess.org https://explorer.lichess.org https://api.chess.com https://tablebase.lichess.ovh wss://${host}`,
      ...extraConnect,
    ].join(' '),
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

export const PRODUCTION_CSP = buildCsp();

/** The policy of the c.referee.at instance (ADR-026): PRODUCTION_CSP with its own WebSocket host. */
export const C_REFEREE_CSP = buildCsp([], C_REFEREE_HOST);

/**
 * Directives a `<meta http-equiv="Content-Security-Policy">` cannot carry (CSP3 §3.3: they are
 * ignored there and the browser logs an error for each).
 */
const META_UNSUPPORTED = ['frame-ancestors', 'report-uri', 'sandbox'];

/**
 * The policy for a `<meta http-equiv>` (the mobile build, ADR-022, has no server to send the
 * header): `policy` minus the directives a meta element cannot carry. Defaults to PRODUCTION_CSP,
 * so the app enforces the same sources as play.daisychess.org.
 */
export function metaCsp(policy = PRODUCTION_CSP) {
  return policy
    .split(';')
    .map((d) => d.trim())
    .filter((d) => d && !META_UNSUPPORTED.includes(d.split(/\s+/)[0] ?? ''))
    .join('; ');
}

/**
 * Loopback engine server of the CI native smoke (M26-2): `ws://127.0.0.1:<port>/ws` or
 * `ws://localhost:<port>/ws`. Nothing else is accepted, so a store build cannot widen its policy.
 */
const SMOKE_SERVER_URL = /^ws:\/\/(?:127\.0\.0\.1|localhost):\d{1,5}\/ws$/;

/**
 * Self-hosted hubs (ADR-022 §4, M26-3): `hub=` setup links and `settings.remoteUrl` can point the
 * app at any `wss://` server, so the mobile policy allows secure WebSockets to any host. Only the
 * app's meta policy has it; the web/nginx policy (PRODUCTION_CSP) is unchanged.
 */
export const MOBILE_HUB_SOURCE = 'wss:';

/**
 * Puzzle data (ADR-023 §5): the apps fetch `https://play.daisychess.org/puzzles/v1/` (shards and
 * index.json) from their own origin. Only the app's meta policy needs it; the web app fetches the
 * same files from its own origin ('self'), so PRODUCTION_CSP is unchanged.
 */
export const MOBILE_PUZZLES_SOURCE = `https://${APP_HOST}`;

/**
 * Origins of the mobile app WebViews (ADR-022 §4): Android serves the bundle from
 * `https://app.daisychess.org`, iOS from `capacitor://app.daisychess.org`. nginx echoes exactly
 * these in Access-Control-Allow-Origin for the puzzle data (`$daisychess_app_cors` in
 * deploy/nginx/daisychess-common.conf, verified by scripts/check-csp.mjs).
 */
export const MOBILE_APP_ORIGINS = ['https://app.daisychess.org', 'capacitor://app.daisychess.org'];

/**
 * The meta policy of the mobile bundle (`vite build --mode mobile`, checked by
 * `apps/mobile/scripts/check-dist.mjs`): {@link metaCsp} with `wss:` ({@link MOBILE_HUB_SOURCE})
 * and the puzzle host ({@link MOBILE_PUZZLES_SOURCE}) added to connect-src, plus — only in a CI smoke build
 * (`VITE_MOBILE_SMOKE=1`) with `VITE_MOBILE_SMOKE_SERVER_URL` set — that loopback server's origin
 * in connect-src. Throws for any other smoke server URL.
 * @param {Record<string, string | undefined>} [env]
 */
export function mobileMetaCsp(env = process.env) {
  const url = env.VITE_MOBILE_SMOKE === '1' ? env.VITE_MOBILE_SMOKE_SERVER_URL : undefined;
  if (url && !SMOKE_SERVER_URL.test(url)) {
    throw new Error(`VITE_MOBILE_SMOKE_SERVER_URL must be ws://127.0.0.1:<port>/ws, got ${url}`);
  }
  return metaCsp(
    buildCsp([
      MOBILE_HUB_SOURCE,
      MOBILE_PUZZLES_SOURCE,
      ...(url ? [url.slice(0, -'/ws'.length)] : []),
    ]),
  );
}

/** hub.daisychess.org serves no documents, only /link (WebSocket) and /health (JSON). */
export const HUB_CSP = "default-src 'none'; frame-ancestors 'none'";

/**
 * Where `vite preview` appends CSP violation reports; e2e/csp-violations.ts fails the run on any.
 * Per E2E_PORT, so concurrent Playwright runs (playwright.config.ts) do not share the file.
 */
export const CSP_REPORT_FILE = fileURLToPath(
  new URL(
    `./node_modules/.cache/daisychess/csp-violations-${process.env.E2E_PORT ?? '4180'}.jsonl`,
    import.meta.url,
  ),
);
