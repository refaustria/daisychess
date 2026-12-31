/**
 * Tab links (ADR-027): `https://play.daisychess.org/#/tab/<TabId>` opens the app on that side-panel
 * tab. The fragment is an entry point only: it is removed after use (history.replaceState, path,
 * query and history.state kept), and tab changes never write the URL. Room links (`#/room/…`),
 * setup links (`#setup-token=…`) and the OAuth callback (query) are different URLs and are
 * untouched.
 */
import { isTabId, useUiStore, type TabId } from '../store/uiStore';

const ROUTE = /^#\/tab\/([^/?#]+)\/?$/;

/** The tab of a `#/tab/<id>[/]` hash when `<id>` is exactly a {@link TabId}, else null. */
export function parseTabHash(hash: string): TabId | null {
  const m = ROUTE.exec(hash);
  if (!m) return null;
  const id = m[1]!;
  return isTabId(id) ? id : null;
}

export interface TabLinkEnv {
  location: Pick<Location, 'hash' | 'pathname' | 'search'>;
  history: Pick<History, 'state' | 'replaceState'>;
  /** Opens the tab (default: {@link useUiStore}'s `openTabFromLink`). */
  open(tab: TabId): void;
}

/**
 * Opens the tab of a `#/tab/<id>` fragment and removes the fragment. Returns the tab, or null when
 * the hash is no (valid) tab link; then nothing changes (an unknown id is left alone, no error).
 */
export function consumeTabLink(env: TabLinkEnv): TabId | null {
  const tab = parseTabHash(env.location.hash);
  if (tab === null) return null;
  env.open(tab);
  try {
    const { pathname, search } = env.location;
    env.history.replaceState(env.history.state, '', `${pathname}${search}`);
  } catch {
    /* history unavailable: the tab is open anyway */
  }
  return tab;
}

const openFromLink = (tab: TabId): void => useUiStore.getState().openTabFromLink(tab);

/**
 * Follows `#/tab/<id>` on install (page load) and on every hash change. Returns the uninstall
 * function. Without a browser location (tests, SSR) it does nothing.
 */
export function installTabRoute(open: (tab: TabId) => void = openFromLink): () => void {
  const check = () => {
    const { location, history } = globalThis;
    if (!location || !history) return;
    consumeTabLink({ location, history, open });
  };
  check();
  globalThis.addEventListener?.('hashchange', check);
  return () => globalThis.removeEventListener?.('hashchange', check);
}

/** Less of the panel than this (px) on screen counts as "not visible". */
export const MIN_VISIBLE_PX = 120;

export interface RevealTargets {
  /** The tab row above the panel (desktop and narrow layouts; null on phones). */
  tabs: HTMLElement | null;
  /** The tab panel (`#tabpanel-main`). */
  panel: HTMLElement | null;
  /** Phone portrait: the side region, the only scrolling element (null elsewhere). */
  scroller: HTMLElement | null;
  /** Height of the visual viewport (window.innerHeight). */
  viewportHeight: number;
}

/**
 * After a tab link: brings the panel on screen as if the user had scrolled to the tabs and chosen
 * it by hand. Phones scroll the side region so that the panel starts at its top; narrow layouts
 * (single column, the page scrolls) scroll the tab row to the top of the page. Nothing moves when
 * enough of the panel is already visible (the desktop layout never scrolls). Returns whether it
 * scrolled.
 */
export function revealTabPanel({ tabs, panel, scroller, viewportHeight }: RevealTargets): boolean {
  if (!panel) return false;
  const p = panel.getBoundingClientRect();
  if (scroller) {
    const s = scroller.getBoundingClientRect();
    const visible = p.top >= s.top && p.top <= s.bottom - Math.min(MIN_VISIBLE_PX, s.height);
    if (visible) return false;
    scroller.scrollTop += p.top - s.top;
    return true;
  }
  const anchor = tabs ?? panel;
  const a = anchor.getBoundingClientRect();
  if (a.top >= 0 && p.top <= viewportHeight - MIN_VISIBLE_PX) return false;
  anchor.scrollIntoView?.({ block: 'start', inline: 'nearest' });
  return true;
}
