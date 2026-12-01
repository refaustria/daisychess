export function inlineScriptHashes(html: string): string[];
/** The app policy for `host` (default {@link APP_HOST}). */
export function buildCsp(extraConnect?: string[], host?: string): string;
export const PRODUCTION_CSP: string;
export function metaCsp(policy?: string): string;
/** `wss:`, added to connect-src of the mobile meta policy (self-hosted hubs, M26-3). */
export const MOBILE_HUB_SOURCE: string;
/** `https://play.daisychess.org`, added to connect-src of the mobile meta policy (puzzle data, ADR-023). */
export const MOBILE_PUZZLES_SOURCE: string;
/** App WebView origins (ADR-022 §4), echoed by nginx's `$daisychess_app_cors` map. */
export const MOBILE_APP_ORIGINS: string[];
export function mobileMetaCsp(env?: Record<string, string | undefined>): string;
export const CSP_REPORT_FILE: string;
export const APP_HOST: string;
/** `c.referee.at`, the second standalone instance (ADR-026). */
export const C_REFEREE_HOST: string;
/** The app policy of the c.referee.at instance (`wss://c.referee.at`). */
export const C_REFEREE_CSP: string;
/** `DAISYCHESS_APP_HOST` or {@link APP_HOST}; throws for anything but a bare host name. */
export function appHostFromEnv(env?: Record<string, string | undefined>): string;
export const HUB_CSP: string;
