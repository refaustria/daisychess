// @vitest-environment node
// Build-time host of the web build (ADR-026): DAISYCHESS_APP_HOST selects the instance
// (c.referee.at); unset, every value is the play.daisychess.org default.
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  APP_HOST,
  appHostFromEnv,
  buildCsp,
  C_REFEREE_CSP,
  C_REFEREE_HOST,
  PRODUCTION_CSP,
} from '../csp.config.mjs';
import { buildInfoDefines } from '../vite.config';
import { LICHESS_CLIENT_ID } from './lichess/auth';

const connect = (policy: string) =>
  policy
    .split('; ')
    .find((d) => d.startsWith('connect-src '))
    ?.split(' ') ?? [];

describe('appHostFromEnv', () => {
  it('defaults to play.daisychess.org when unset or empty', () => {
    expect(APP_HOST).toBe('play.daisychess.org');
    expect(appHostFromEnv({})).toBe(APP_HOST);
    expect(appHostFromEnv({ DAISYCHESS_APP_HOST: '' })).toBe(APP_HOST);
    expect(appHostFromEnv({ DAISYCHESS_APP_HOST: '  ' })).toBe(APP_HOST);
  });

  it('returns the configured host, trimmed and lower-cased', () => {
    expect(appHostFromEnv({ DAISYCHESS_APP_HOST: 'c.referee.at' })).toBe(C_REFEREE_HOST);
    expect(appHostFromEnv({ DAISYCHESS_APP_HOST: ' C.Referee.AT ' })).toBe('c.referee.at');
  });

  it.each([
    'https://c.referee.at',
    'c.referee.at:443',
    'c.referee.at/ws',
    '*.referee.at',
    'localhost',
    'c.referee.at;',
    "c.referee.at 'unsafe-inline'",
    'wss:',
  ])('rejects %j (it lands in a CSP and a client id)', (value) => {
    expect(() => appHostFromEnv({ DAISYCHESS_APP_HOST: value })).toThrow(/DAISYCHESS_APP_HOST/);
  });
});

describe('buildCsp host', () => {
  it('defaults to APP_HOST, so PRODUCTION_CSP is unchanged', () => {
    expect(buildCsp()).toBe(PRODUCTION_CSP);
    expect(buildCsp([], APP_HOST)).toBe(PRODUCTION_CSP);
    expect(connect(PRODUCTION_CSP)).toContain('wss://play.daisychess.org');
  });

  it('names only the given host in connect-src', () => {
    expect(C_REFEREE_CSP).toBe(buildCsp([], 'c.referee.at'));
    expect(connect(C_REFEREE_CSP)).toContain('wss://c.referee.at');
    expect(connect(C_REFEREE_CSP)).not.toContain('wss://play.daisychess.org');
    expect(buildCsp(['ws://127.0.0.1:*'], 'c.referee.at')).toContain(
      'wss://c.referee.at ws://127.0.0.1:*;',
    );
  });
});

describe('__APP_HOST__ (lichess client id)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('is play.daisychess.org in the default build (tests run with the default)', () => {
    expect(LICHESS_CLIENT_ID).toBe('play.daisychess.org');
    vi.stubEnv('DAISYCHESS_APP_HOST', '');
    expect(buildInfoDefines(false).__APP_HOST__).toBe('"play.daisychess.org"');
  });

  it('follows DAISYCHESS_APP_HOST in the web build', () => {
    vi.stubEnv('DAISYCHESS_APP_HOST', 'c.referee.at');
    expect(buildInfoDefines(false).__APP_HOST__).toBe('"c.referee.at"');
  });

  it('stays play.daisychess.org in the mobile build whatever the environment says', () => {
    vi.stubEnv('DAISYCHESS_APP_HOST', 'c.referee.at');
    expect(buildInfoDefines(true).__APP_HOST__).toBe('"play.daisychess.org"');
  });

  it('fails the build for an invalid host', () => {
    vi.stubEnv('DAISYCHESS_APP_HOST', 'https://evil.example');
    expect(() => buildInfoDefines(false)).toThrow(/bare host name/);
  });
});
