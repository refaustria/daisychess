import '@daisychess/ui-theme/base.css';
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { AnalysisPanel } from './components/Analysis/AnalysisPanel';
import { PreviewBanner } from './components/Analysis/PreviewBanner';
import { analysisShapes, reviewShapes } from './components/Analysis/shapes';
import { Board } from './components/Board/Board';
import { Controls, useBoardKeys } from './components/Controls/Controls';
import { EngineToggle } from './components/EngineToggle/EngineToggle';
import { ConnectedEvalBar } from './components/EvalBar/EvalBar';
import { ImportPanel } from './components/Import/ImportPanel';
import { AccountChip } from './components/LichessAccount/AccountChip';
import { ThemeToggle } from './components/ThemeToggle/ThemeToggle';
import { MoveList } from './components/MoveList/MoveList';
import { Notice } from './components/Notice/Notice';
import { PlayIndicator } from './components/Play/PlayIndicator';
import { BottomTabs, OptionsButton, phoneTabLabelId } from './components/PhoneLayout/PhoneChrome';
import { usePhoneLayout } from './components/PhoneLayout/usePhoneLayout';
import { PlayerBar, useBoardPlayers } from './components/PlayerBar/PlayerBar';
import { usePlayMovableColor } from './components/Play/usePlayBoard';
import { installAutoReview } from './review/autoReview';
import { installReviewTour, setEndgameTrainHandler, useTourStore } from './review/tourStore';
import { installRoomRoute } from './room/roomStore';
import { installTabRoute, revealTabPanel } from './tabs/tabLink';
import { useRoomStatus } from './room/useRoomStatus';
import { useReviewStore } from './review/reviewStore';
import { selectPrimary, useAnalysisStore } from './store/analysisStore';
import { usePreviewStore } from './store/previewStore';
import { useDrillArrows, useDrillMovableColor } from './components/Openings/useDrillBoard';
import { usePuzzleMovableColor, usePuzzleShapes } from './components/Puzzles/usePuzzleBoard';
import { useEndgameMovableColor, useEndgameShapes } from './components/Endgames/useEndgameBoard';
import { openEndgames } from './endgames/navigate';
import { TAB_IDS, useUiStore, type TabId } from './store/uiStore';
import {
  currentFen,
  gameStatus,
  isCheck,
  turn,
  useGameStore,
  type GameState,
} from './store/gameStore';
import styles from './App.module.css';

const PlayPanel = lazy(() =>
  import('./components/Play/PlayPanel').then((m) => ({ default: m.PlayPanel })),
);
const OpeningsPanel = lazy(() =>
  import('./components/Openings/OpeningsPanel').then((m) => ({ default: m.OpeningsPanel })),
);
const PuzzlesPanel = lazy(() =>
  import('./components/Puzzles/PuzzlesPanel').then((m) => ({ default: m.PuzzlesPanel })),
);
const EndgamesPanel = lazy(() =>
  import('./components/Endgames/EndgamesPanel').then((m) => ({ default: m.EndgamesPanel })),
);
const LivePanel = lazy(() =>
  import('./components/Live/LivePanel').then((m) => ({ default: m.LivePanel })),
);
const FriendPanel = lazy(() =>
  import('./components/Room/FriendPanel').then((m) => ({ default: m.FriendPanel })),
);
const ReviewPanel = lazy(() =>
  import('./components/Review/ReviewPanel').then((m) => ({ default: m.ReviewPanel })),
);
const ExplorerPanel = lazy(() =>
  import('./components/Explorer/ExplorerPanel').then((m) => ({ default: m.ExplorerPanel })),
);
// Phone portrait only (M29-6): the bar's store wiring stays out of the desktop bundle.
const ActionBar = lazy(() =>
  import('./components/PhoneLayout/ActionBar').then((m) => ({ default: m.ActionBar })),
);
const SettingsPanel = lazy(() =>
  import('./components/Settings/SettingsPanel').then((m) => ({ default: m.SettingsPanel })),
);

// One label per TabId (a Record, so a new id without a label does not compile); the row follows
// the TAB_IDS order.
const TAB_LABELS: Record<TabId, string> = {
  moves: 'Moves',
  play: 'Play',
  openings: 'Openings',
  puzzles: 'Puzzles',
  endgames: 'Endgames',
  live: 'Live',
  friend: 'Friend',
  import: 'Import',
  review: 'Review',
  explorer: 'Explorer',
  settings: 'Settings',
};

const TABS: { id: TabId; label: string }[] = TAB_IDS.map((id) => ({ id, label: TAB_LABELS[id] }));

/** Scrolls the tab row horizontally so that the tab `id` is fully visible. */
function revealTab(row: HTMLElement | null, id: TabId): void {
  const el = row?.querySelector<HTMLElement>(`#tab-${id}`);
  if (!row || !el) return;
  // The row is `position: relative`, so offsetLeft is relative to it.
  const left = el.offsetLeft;
  const right = left + el.offsetWidth;
  if (left < row.scrollLeft) row.scrollLeft = left;
  else if (right > row.scrollLeft + row.clientWidth) row.scrollLeft = right - row.clientWidth;
}

/** WAI-ARIA tabs: arrows/Home/End move focus and activate (automatic activation), roving tabindex. */
function onTabKeyDown(e: KeyboardEvent<HTMLElement>, tab: TabId, setTab: (t: TabId) => void) {
  const i = TABS.findIndex((t) => t.id === tab);
  let next: number;
  switch (e.key) {
    case 'ArrowRight':
      next = (i + 1) % TABS.length;
      break;
    case 'ArrowLeft':
      next = (i - 1 + TABS.length) % TABS.length;
      break;
    case 'Home':
      next = 0;
      break;
    case 'End':
      next = TABS.length - 1;
      break;
    default:
      return;
  }
  e.preventDefault();
  const id = TABS[next]!.id;
  setTab(id);
  document.getElementById(`tab-${id}`)?.focus();
}

export function statusText(s: GameState): string {
  const side = turn(s);
  switch (gameStatus(s)) {
    case 'checkmate':
      return `Checkmate — ${side === 'white' ? 'Black' : 'White'} wins`;
    case 'stalemate':
      return 'Stalemate — draw';
    case 'draw':
      return 'Draw';
    default:
      if (isCheck(s)) return 'Check!';
      return `${side === 'white' ? 'White' : 'Black'} to move`;
  }
}

/**
 * Board wired to the preview store and the arrows: the live engine's best move, or, while the
 * Review tab shows a review, the played and the best move of the displayed ply.
 */
function ConnectedBoard() {
  const previewFen = usePreviewStore((s) => s.fen);
  const hover = usePreviewStore((s) => s.hover);
  const gameFen = useGameStore(currentFen);
  const enabled = useAnalysisStore((s) => s.enabled);
  const terminal = useAnalysisStore((s) => s.terminal);
  const analysisFen = useAnalysisStore((s) => s.fen);
  // The best-move arrow comes from the primary (first enabled) engine.
  const best = useAnalysisStore((s) => selectPrimary(s).lines[0]?.pv[0]);
  const reviewing = useUiStore((s) => s.activeTab === 'review');
  const hasReview = useReviewStore((s) => s.summary !== undefined);
  const ply = useGameStore((s) => s.ply);
  // Only the details of the move that led to the displayed position (not of a stale game).
  const reviewed = useReviewStore((s) => {
    const d = s.moveDetails[ply];
    return d && d.fenAfter === gameFen ? d : undefined;
  });
  const lineArrow = usePreviewStore((s) => s.lineArrow);
  // Arrows of the tour's mistake stop; they go with the stop when the tour continues.
  const stopArrows = useTourStore((s) =>
    s.status === 'waiting' && s.card?.kind === 'mistake' ? s.card.explanation?.arrows : undefined,
  );
  const drillArrows = useDrillArrows();
  const puzzleShapes = usePuzzleShapes();
  const endgameShapes = useEndgameShapes();
  const otherShapes = useMemo(
    () =>
      puzzleShapes.length > 0
        ? puzzleShapes
        : drillArrows.length > 0
          ? drillArrows
          : reviewing && hasReview
            ? reviewShapes({
                previewing: previewFen !== null,
                move: reviewed,
                extra: stopArrows,
                lineArrow,
              })
            : analysisShapes({
                enabled,
                terminal: terminal !== null,
                previewing: previewFen !== null,
                inSync: analysisFen === gameFen,
                best,
                hover,
              }),
    [
      puzzleShapes,
      drillArrows,
      reviewing,
      hasReview,
      reviewed,
      stopArrows,
      lineArrow,
      enabled,
      terminal,
      previewFen,
      analysisFen,
      gameFen,
      best,
      hover,
    ],
  );
  // A running endgame lesson comes first in both chains (ADR-025 §6).
  const shapes = endgameShapes.length > 0 ? endgameShapes : otherShapes;
  const playMovable = usePlayMovableColor();
  const drillMovable = useDrillMovableColor();
  const puzzleMovable = usePuzzleMovableColor();
  const endgameMovable = useEndgameMovableColor();
  const trainerMovable =
    puzzleMovable !== undefined
      ? puzzleMovable
      : drillMovable !== undefined
        ? drillMovable
        : playMovable;
  const movableColor = endgameMovable !== undefined ? endgameMovable : trainerMovable;
  return <Board shapes={shapes} previewFen={previewFen} movableColor={movableColor} />;
}

/**
 * The board between the two player bars: the bottom bar is the side the board is oriented for,
 * flipping swaps them. Only this column re-renders while a live clock ticks (`children` keep
 * their identity).
 */
function BoardColumn({ children }: { children: ReactNode }) {
  const players = useBoardPlayers();
  const bottom = players.orientation;
  const top = bottom === 'white' ? 'black' : 'white';
  return (
    <div className={styles.boardCol}>
      <PlayerBar side={top} player={players[top]} position="top" />
      <div className={styles.boardRow}>{children}</div>
      <PlayerBar side={bottom} player={players[bottom]} position="bottom" />
    </div>
  );
}

export function App() {
  const state = useGameStore();
  const tab = useUiStore((s) => s.activeTab);
  const setTab = useUiStore((s) => s.setActiveTab);
  const roomStatus = useRoomStatus();
  const alert = roomStatus === null && (gameStatus(state) === 'checkmate' || isCheck(state));
  // Loading a game starts a fast review (settings.autoReview) and opens the Review tab.
  useEffect(() => installAutoReview(), []);
  // Guided tour through the moves once a review is done (settings.reviewTour).
  useEffect(() => installReviewTour(), []);
  // `#/room/<id>` links open the Friend tab (on load and on hash changes).
  useEffect(() => installRoomRoute(), []);
  // `#/tab/<id>` links from daisychess.org open that tab (ADR-027; on load and on hash changes).
  useEffect(() => installTabRoute(), []);
  // The tour's endgame card offers "Train this endgame" (opens the Endgames tab on the group).
  useEffect(() => {
    setEndgameTrainHandler(openEndgames);
    return () => setEndgameTrainHandler(undefined);
  }, []);
  const tabsRef = useRef<HTMLDivElement>(null);
  // Phone portrait: action bar under the board, bottom tab bar, "⋯" menu (M29-6).
  const phone = usePhoneLayout();
  // Phone + Puzzles tab (puzzles, rush, mistake training) or Endgames tab: the panel has its own
  // status line, so the general one is not rendered at all (no duplicate aria-live announcement).
  const hideStatus = phone && (tab === 'puzzles' || tab === 'endgames');
  useBoardKeys();
  // The tab row scrolls horizontally on narrow panels: keep the active tab visible (only the row
  // scrolls, never the page, unlike scrollIntoView).
  useEffect(() => revealTab(tabsRef.current, tab), [tab]);
  // A tab opened by a link: bring its panel on screen (phones, narrow layouts), after layout.
  const sideRef = useRef<HTMLElement>(null);
  const tabLinkRequest = useUiStore((s) => s.tabLinkRequest);
  useEffect(() => {
    if (tabLinkRequest === 0) return;
    const frame = requestAnimationFrame(() =>
      revealTabPanel({
        tabs: tabsRef.current,
        panel: document.getElementById('tabpanel-main'),
        scroller: phone ? sideRef.current : null,
        viewportHeight: window.innerHeight,
      }),
    );
    return () => cancelAnimationFrame(frame);
    // Only a new link request reveals; a layout change alone does not scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tabLinkRequest]);
  return (
    <div className={styles.app} data-layout={phone ? 'phone' : undefined}>
      <header className={styles.header}>
        <h1 className={styles.title}>
          <img className={styles.logo} src="/brand/daisy.svg" alt="" width={28} height={28} />
          DaisyChess
        </h1>
        <div className={styles.headerActions}>
          <AccountChip />
          <ThemeToggle />
          {phone && <OptionsButton />}
        </div>
      </header>
      <Notice />
      <main className={styles.main}>
        <BoardColumn>
          <ConnectedEvalBar />
          <div className={styles.boardWrap}>
            <p id="board-note" className={styles.srOnly}>
              The board is operated with the mouse or touch. Keyboard users: step through the game
              with the arrow keys, use the move list, the FEN field or the Import tab.
            </p>
            <ConnectedBoard />
            <PreviewBanner />
            <PlayIndicator />
          </div>
        </BoardColumn>
        {phone && (
          <Suspense fallback={<div className={styles.actionPlaceholder} />}>
            <ActionBar />
          </Suspense>
        )}
        <section
          ref={sideRef}
          className={styles.side}
          data-testid={phone ? 'phone-panel' : undefined}
        >
          {!phone && <EngineToggle />}
          {!hideStatus && (
            <p
              className={alert ? `${styles.status} ${styles.statusAlert}` : styles.status}
              data-testid="status"
              role="status"
              aria-live="polite"
            >
              {roomStatus ?? statusText(state)}
            </p>
          )}
          {!phone && <Controls />}
          <AnalysisPanel />
          {!phone && (
            <div ref={tabsRef} className={styles.tabs} role="tablist" aria-label="Game panels">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  id={`tab-${t.id}`}
                  aria-selected={tab === t.id}
                  aria-controls="tabpanel-main"
                  tabIndex={tab === t.id ? 0 : -1}
                  className={tab === t.id ? styles.tabActive : styles.tab}
                  onClick={() => setTab(t.id)}
                  onKeyDown={(e) => onTabKeyDown(e, tab, setTab)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
          <div
            className={styles.content}
            role="tabpanel"
            id="tabpanel-main"
            aria-labelledby={phone ? phoneTabLabelId(tab) : `tab-${tab}`}
          >
            {tab === 'moves' && <MoveList />}
            {tab === 'import' && (
              <ImportPanel
                onLoaded={() => {
                  // The auto review may already have switched to the Review tab.
                  if (useUiStore.getState().activeTab === 'import') setTab('moves');
                }}
              />
            )}
            <Suspense fallback={<p className={styles.loading}>Loading…</p>}>
              {tab === 'play' && <PlayPanel />}
              {tab === 'openings' && <OpeningsPanel />}
              {tab === 'puzzles' && <PuzzlesPanel />}
              {tab === 'endgames' && <EndgamesPanel />}
              {tab === 'live' && <LivePanel />}
              {tab === 'friend' && <FriendPanel />}
              {tab === 'review' && <ReviewPanel />}
              {tab === 'explorer' && <ExplorerPanel />}
              {tab === 'settings' && <SettingsPanel />}
            </Suspense>
          </div>
        </section>
      </main>
      {phone && <BottomTabs />}
    </div>
  );
}
