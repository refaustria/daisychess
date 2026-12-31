// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { TAB_IDS, useUiStore } from '../store/uiStore';
import {
  consumeTabLink,
  installTabRoute,
  MIN_VISIBLE_PX,
  parseTabHash,
  revealTabPanel,
  type TabLinkEnv,
} from './tabLink';

describe('parseTabHash', () => {
  it('accepts every TabId, with and without a trailing slash', () => {
    for (const id of TAB_IDS) {
      expect(parseTabHash(`#/tab/${id}`)).toBe(id);
      expect(parseTabHash(`#/tab/${id}/`)).toBe(id);
    }
  });

  it('rejects unknown ids (case-sensitive, no prototype keys)', () => {
    for (const h of [
      '#/tab/nope',
      '#/tab/Review',
      '#/tab/REVIEW',
      '#/tab/toString',
      '#/tab/constructor',
      '#/tab/__proto__',
      '#/tab/review%20',
      '#/tab/%72eview',
    ])
      expect(parseTabHash(h)).toBeNull();
  });

  it('rejects malformed hashes', () => {
    for (const h of [
      '',
      '#',
      '#/tab',
      '#/tab/',
      '#/tab//',
      '#/tab/review//',
      '#/tab/review/x',
      '#/tab/review?x=1',
      '#/tab/review#x',
      '#tab/review',
      '/tab/review',
      '#/tabs/review',
      ' #/tab/review',
      '#/TAB/review',
    ])
      expect(parseTabHash(h)).toBeNull();
  });

  it('never matches room or setup hashes', () => {
    expect(parseTabHash('#/room/abcdefgh12345678')).toBeNull();
    expect(parseTabHash('#/room/review')).toBeNull();
    expect(parseTabHash('#setup-token=abc')).toBeNull();
    expect(parseTabHash('#setup-token=abc&hub=wss%3A%2F%2Fh')).toBeNull();
  });
});

function env(hash: string, search = '?code=1&x=2', state: unknown = { keep: 1 }) {
  const replaceState = vi.fn();
  const open = vi.fn();
  const e: TabLinkEnv = {
    location: { hash, pathname: '/sub/', search },
    history: { state, replaceState },
    open,
  };
  return { e, replaceState, open };
}

describe('consumeTabLink', () => {
  it('opens the tab and removes only the fragment (path, query, history.state kept)', () => {
    const state = { keep: 1 };
    const { e, replaceState, open } = env('#/tab/review', '?code=1&x=2', state);
    expect(consumeTabLink(e)).toBe('review');
    expect(open).toHaveBeenCalledWith('review');
    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(replaceState).toHaveBeenCalledWith(state, '', '/sub/?code=1&x=2');
  });

  it('works without a query', () => {
    const { e, replaceState } = env('#/tab/endgames/', '');
    expect(consumeTabLink(e)).toBe('endgames');
    expect(replaceState).toHaveBeenCalledWith({ keep: 1 }, '', '/sub/');
  });

  it('unknown, malformed, room and setup hashes: no tab change, URL untouched', () => {
    for (const h of ['#/tab/nope', '#/tab/', '', '#/room/abcdefgh12345678', '#setup-token=t']) {
      const { e, replaceState, open } = env(h);
      expect(consumeTabLink(e)).toBeNull();
      expect(open).not.toHaveBeenCalled();
      expect(replaceState).not.toHaveBeenCalled();
    }
  });

  it('still opens the tab when history.replaceState throws', () => {
    const { e, open } = env('#/tab/play');
    e.history.replaceState = () => {
      throw new Error('SecurityError');
    };
    expect(consumeTabLink(e)).toBe('play');
    expect(open).toHaveBeenCalledWith('play');
  });
});

describe('installTabRoute (page load and hashchange)', () => {
  let off: (() => void) | undefined;

  beforeEach(() => {
    history.replaceState({ app: 'state' }, '', '/?q=1');
    useUiStore.setState({ activeTab: 'moves', tabLinkRequest: 0 });
  });

  afterEach(() => {
    off?.();
    off = undefined;
    history.replaceState(null, '', '/');
  });

  it('opens the tab of the hash at install and removes the fragment', () => {
    history.replaceState({ app: 'state' }, '', '/?q=1#/tab/review');
    off = installTabRoute();
    expect(useUiStore.getState().activeTab).toBe('review');
    expect(useUiStore.getState().tabLinkRequest).toBe(1);
    expect(location.hash).toBe('');
    expect(location.pathname + location.search).toBe('/?q=1');
    expect(history.state).toEqual({ app: 'state' });
  });

  it('follows hash changes and stops after uninstall', () => {
    off = installTabRoute();
    expect(useUiStore.getState().tabLinkRequest).toBe(0);
    location.hash = '#/tab/endgames';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(useUiStore.getState().activeTab).toBe('endgames');
    expect(location.hash).toBe('');
    // The same link again (the fragment was removed, so this is a real change).
    useUiStore.getState().setActiveTab('moves');
    location.hash = '#/tab/endgames';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(useUiStore.getState().activeTab).toBe('endgames');
    expect(useUiStore.getState().tabLinkRequest).toBe(2);

    off();
    off = undefined;
    location.hash = '#/tab/settings';
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    expect(useUiStore.getState().activeTab).toBe('endgames');
    expect(location.hash).toBe('#/tab/settings');
  });

  it('an unknown id changes nothing and throws nothing', () => {
    history.replaceState(null, '', '/?q=1#/tab/nope');
    expect(() => (off = installTabRoute())).not.toThrow();
    expect(useUiStore.getState().activeTab).toBe('moves');
    expect(useUiStore.getState().tabLinkRequest).toBe(0);
    expect(location.hash).toBe('#/tab/nope');
  });

  it('leaves room hashes to the room route', () => {
    const open = vi.fn();
    history.replaceState(null, '', '/#/room/abcdefgh12345678');
    off = installTabRoute(open);
    expect(open).not.toHaveBeenCalled();
    expect(location.hash).toBe('#/room/abcdefgh12345678');
  });

  it('a tab change by hand never writes the URL', () => {
    off = installTabRoute();
    const spy = vi.spyOn(history, 'replaceState');
    const push = vi.spyOn(history, 'pushState');
    useUiStore.getState().setActiveTab('review');
    useUiStore.getState().openTabFromLink('play');
    expect(spy).not.toHaveBeenCalled();
    expect(push).not.toHaveBeenCalled();
    expect(location.href).toBe(`${location.origin}/?q=1`);
    spy.mockRestore();
    push.mockRestore();
  });
});

function rectEl(top: number, height: number): HTMLElement {
  const el = document.createElement('div');
  el.getBoundingClientRect = () =>
    ({ top, bottom: top + height, height, left: 0, right: 100, width: 100 }) as DOMRect;
  el.scrollIntoView = vi.fn();
  return el;
}

describe('revealTabPanel', () => {
  it('does nothing without a panel', () => {
    expect(revealTabPanel({ tabs: null, panel: null, scroller: null, viewportHeight: 800 })).toBe(
      false,
    );
  });

  it('desktop / visible panel: no scroll', () => {
    const tabs = rectEl(300, 30);
    const panel = rectEl(330, 400);
    expect(revealTabPanel({ tabs, panel, scroller: null, viewportHeight: 800 })).toBe(false);
    expect(tabs.scrollIntoView).not.toHaveBeenCalled();
  });

  it('narrow layout with the panel below the fold: scrolls the tab row to the top', () => {
    const tabs = rectEl(700, 30);
    const panel = rectEl(730, 400);
    expect(revealTabPanel({ tabs, panel, scroller: null, viewportHeight: 800 })).toBe(true);
    expect(tabs.scrollIntoView).toHaveBeenCalledWith({ block: 'start', inline: 'nearest' });
  });

  it('narrow layout scrolled past the tab row: scrolls back to it', () => {
    const tabs = rectEl(-50, 30);
    const panel = rectEl(-20, 400);
    expect(revealTabPanel({ tabs, panel, scroller: null, viewportHeight: 800 })).toBe(true);
    expect(tabs.scrollIntoView).toHaveBeenCalled();
  });

  it(`counts a panel with less than ${MIN_VISIBLE_PX}px on screen as hidden`, () => {
    const tabs = rectEl(600, 30);
    expect(
      revealTabPanel({
        tabs,
        panel: rectEl(800 - MIN_VISIBLE_PX, 400),
        scroller: null,
        viewportHeight: 800,
      }),
    ).toBe(false);
    expect(
      revealTabPanel({
        tabs,
        panel: rectEl(801 - MIN_VISIBLE_PX, 400),
        scroller: null,
        viewportHeight: 800,
      }),
    ).toBe(true);
  });

  it('phone: scrolls the side region so that the panel starts at its top', () => {
    const scroller = rectEl(400, 300);
    scroller.scrollTop = 40;
    // Panel starts 250px into the region: less than MIN_VISIBLE_PX of it is visible.
    const panel = rectEl(650, 500);
    expect(revealTabPanel({ tabs: null, panel, scroller, viewportHeight: 800 })).toBe(true);
    expect(scroller.scrollTop).toBe(40 + 250);
  });

  it('phone: panel scrolled above the region comes back; a visible panel stays', () => {
    const scroller = rectEl(400, 300);
    scroller.scrollTop = 500;
    expect(
      revealTabPanel({ tabs: null, panel: rectEl(300, 900), scroller, viewportHeight: 800 }),
    ).toBe(true);
    expect(scroller.scrollTop).toBe(400);
    expect(
      revealTabPanel({ tabs: null, panel: rectEl(450, 500), scroller, viewportHeight: 800 }),
    ).toBe(false);
    expect(scroller.scrollTop).toBe(400);
  });
});
