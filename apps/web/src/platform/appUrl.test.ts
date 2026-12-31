import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  appLinkHash,
  dispatchAppUrl,
  handleOpenedUrl,
  installAppUrlRouting,
  registerAppUrlHandler,
  registerBuiltinAppUrlHandlers,
  resetAppUrl,
  roomHashOfUrl,
  setupHashOfUrl,
  tabOfUrl,
} from './appUrl';

afterEach(resetAppUrl);

describe('registerAppUrlHandler / dispatchAppUrl', () => {
  it('matches string prefixes case-insensitively and matcher functions', () => {
    const cb = vi.fn();
    const fn = vi.fn();
    registerAppUrlHandler('org.daisychess.app://lichess-callback', cb);
    registerAppUrlHandler((u) => u.endsWith('!'), fn);
    expect(dispatchAppUrl('Org.DaisyChess.App://lichess-callback?code=1')).toBe(1);
    expect(cb).toHaveBeenCalledWith('Org.DaisyChess.App://lichess-callback?code=1');
    expect(dispatchAppUrl('x!')).toBe(1);
    expect(dispatchAppUrl('daisychess://other')).toBe(0);
  });

  it('runs every matching handler, survives throwing handlers and can unregister', () => {
    const a = vi.fn(() => {
      throw new Error('boom');
    });
    const b = vi.fn();
    registerAppUrlHandler('x:', a);
    const off = registerAppUrlHandler('x:', b);
    expect(dispatchAppUrl('x:1')).toBe(2);
    expect(b).toHaveBeenCalledTimes(1);
    off();
    expect(dispatchAppUrl('x:1')).toBe(1);
  });

  it('a throwing matcher does not match', () => {
    registerAppUrlHandler(() => {
      throw new Error('x');
    }, vi.fn());
    expect(dispatchAppUrl('x')).toBe(0);
  });
});

describe('url classification', () => {
  it('extracts the fragment only for the claimed origin', () => {
    expect(appLinkHash('https://play.daisychess.org/#/room/abc')).toBe('#/room/abc');
    expect(appLinkHash('https://play.daisychess.org/')).toBe('');
    expect(appLinkHash('https://play.daisychess.org.evil.example/#x')).toBeNull();
    expect(appLinkHash('https://evil.example/#x')).toBeNull();
    expect(appLinkHash('http://play.daisychess.org/#x')).toBeNull();
  });

  it('recognises setup and room links', () => {
    expect(setupHashOfUrl('https://play.daisychess.org/#setup-token=t')).toBe('#setup-token=t');
    expect(setupHashOfUrl('daisychess://setup?token=t&hub=wss%3A%2F%2Fh.example%2Fws')).toBe(
      '#setup-token=t&hub=wss%3A%2F%2Fh.example%2Fws',
    );
    expect(setupHashOfUrl('https://evil.example/#setup-token=t')).toBeNull();
    expect(roomHashOfUrl('https://play.daisychess.org/#/room/abcdefgh12345678')).toBe(
      '#/room/abcdefgh12345678',
    );
    expect(roomHashOfUrl('https://play.daisychess.org/#/room/short')).toBeNull();
    expect(roomHashOfUrl('https://evil.example/#/room/abc')).toBeNull();
  });

  it('recognises tab links', () => {
    expect(tabOfUrl('https://play.daisychess.org/#/tab/review')).toBe('review');
    expect(tabOfUrl('https://play.daisychess.org#/tab/settings')).toBe('settings');
    expect(tabOfUrl('https://play.daisychess.org/#/tab/Review')).toBeNull();
    expect(tabOfUrl('https://play.daisychess.org/#/room/abcdefgh12345678')).toBeNull();
    expect(tabOfUrl('https://play.daisychess.org/')).toBeNull();
    expect(tabOfUrl('https://evil.example/#/tab/review')).toBeNull();
  });
});

describe('built-in routes', () => {
  it('routes setup links and valid room links, leaves lichess-callback alone', () => {
    const routes = { setup: vi.fn(), room: vi.fn(), tab: vi.fn() };
    registerBuiltinAppUrlHandlers(routes);
    const lichess = vi.fn();
    registerAppUrlHandler('org.daisychess.app://lichess-callback', lichess);

    expect(dispatchAppUrl('https://play.daisychess.org/#setup-token=t')).toBe(1);
    expect(routes.setup).toHaveBeenCalledWith('#setup-token=t');
    expect(dispatchAppUrl('daisychess://setup?token=t')).toBe(1);
    expect(routes.setup).toHaveBeenLastCalledWith('#setup-token=t');

    const roomUrl = 'https://play.daisychess.org/#/room/abcdefgh12345678_-X';
    expect(dispatchAppUrl(roomUrl)).toBe(1);
    expect(routes.room).toHaveBeenCalledWith('#/room/abcdefgh12345678_-X');

    expect(dispatchAppUrl('org.daisychess.app://lichess-callback?code=c&state=s')).toBe(1);
    expect(lichess).toHaveBeenCalledTimes(1);
    expect(routes.setup).toHaveBeenCalledTimes(2);
    expect(routes.tab).not.toHaveBeenCalled();
  });

  it('routes universal links with #/tab/<id> to the tab route only (ADR-027)', () => {
    const routes = { setup: vi.fn(), room: vi.fn(), tab: vi.fn() };
    registerBuiltinAppUrlHandlers(routes);
    expect(dispatchAppUrl('https://play.daisychess.org/#/tab/review')).toBe(1);
    expect(routes.tab).toHaveBeenCalledWith('review');
    expect(dispatchAppUrl('https://play.daisychess.org/?utm=x#/tab/endgames/')).toBe(1);
    expect(routes.tab).toHaveBeenLastCalledWith('endgames');
    // Unknown ids, other origins and the scheme are not tab links.
    expect(dispatchAppUrl('https://play.daisychess.org/#/tab/nope')).toBe(0);
    expect(dispatchAppUrl('https://evil.example/#/tab/review')).toBe(0);
    expect(dispatchAppUrl('daisychess://tab/review')).toBe(0);
    expect(routes.tab).toHaveBeenCalledTimes(2);
    expect(routes.room).not.toHaveBeenCalled();
    expect(routes.setup).not.toHaveBeenCalled();
  });

  it('ignores unknown URLs', () => {
    registerBuiltinAppUrlHandlers({ setup: vi.fn(), room: vi.fn(), tab: vi.fn() });
    expect(dispatchAppUrl('https://play.daisychess.org/portal/')).toBe(0);
    expect(dispatchAppUrl('https://example.com/#setup-token=t')).toBe(0);
  });
});

describe('handleOpenedUrl', () => {
  it('drops an immediate repeat but not a later one', () => {
    const fn = vi.fn();
    registerAppUrlHandler('x:', fn);
    expect(handleOpenedUrl('x:1', 1000)).toBe(1);
    expect(handleOpenedUrl('x:1', 1500)).toBe(0);
    expect(handleOpenedUrl('x:2', 1600)).toBe(1);
    expect(handleOpenedUrl('x:2', 4000)).toBe(1);
  });
});

describe('installAppUrlRouting', () => {
  it('is a no-op outside the native app', async () => {
    await expect(installAppUrlRouting()).resolves.toBeUndefined();
  });
});
