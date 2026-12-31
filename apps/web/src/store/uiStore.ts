import { create } from 'zustand';

/**
 * The side-panel tabs. The ids are a public interface (ADR-027): `#/tab/<id>` links on
 * daisychess.org open them, so renaming one needs an alias in `parseTabHash` (tabs/tabLink.ts).
 */
export const TAB_IDS = [
  'moves',
  'play',
  'openings',
  'puzzles',
  'endgames',
  'live',
  'friend',
  'import',
  'review',
  'explorer',
  'settings',
] as const;

export type TabId = (typeof TAB_IDS)[number];

/** True when `value` is exactly one of {@link TAB_IDS} (case-sensitive). */
export function isTabId(value: string): value is TabId {
  return (TAB_IDS as readonly string[]).includes(value);
}

/** Mode shown in the Puzzles tab (mirrored by the panel for the phone action bar, M29-6). */
export type PuzzleMode = 'puzzles' | 'rush' | 'mistakes';

interface UiStore {
  /** Active side-panel tab (lets panels switch tabs, e.g. Play → Review). */
  activeTab: TabId;
  setActiveTab(tab: TabId): void;
  /**
   * Counts tabs opened from outside the tab bar by a link (`#/tab/<id>`, ADR-027); the App
   * scrolls the panel into view when it changes. 0 = none yet.
   */
  tabLinkRequest: number;
  /** Opens `tab` as a link does: like {@link setActiveTab}, plus a request to reveal the panel. */
  openTabFromLink(tab: TabId): void;
  /** The mode the Puzzles tab currently shows (set by the panel; read by the phone action bar). */
  puzzleMode: PuzzleMode;
  setPuzzleMode(mode: PuzzleMode): void;
  /** Set by {@link openServerTokenSettings}: the Settings token field focuses itself, then clears it. */
  focusServerToken: boolean;
  /** Opens the Settings tab and asks its server token field to take focus. */
  openServerTokenSettings(): void;
  clearFocusServerToken(): void;
  /** One-time notice (e.g. "Server access token saved on this device"); null = none. */
  notice: string | null;
  showNotice(text: string): void;
  dismissNotice(): void;
}

export const useUiStore = create<UiStore>()((set) => ({
  activeTab: 'moves',
  setActiveTab: (activeTab) => set({ activeTab }),
  tabLinkRequest: 0,
  openTabFromLink: (activeTab) => set((s) => ({ activeTab, tabLinkRequest: s.tabLinkRequest + 1 })),
  puzzleMode: 'puzzles',
  setPuzzleMode: (puzzleMode) => set({ puzzleMode }),
  focusServerToken: false,
  openServerTokenSettings: () => set({ activeTab: 'settings', focusServerToken: true }),
  clearFocusServerToken: () => set({ focusServerToken: false }),
  notice: null,
  showNotice: (notice) => set({ notice }),
  dismissNotice: () => set({ notice: null }),
}));
