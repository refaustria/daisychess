import { beforeEach, describe, expect, it } from 'vitest';
import { isTabId, TAB_IDS, useUiStore } from './uiStore';

describe('TAB_IDS / isTabId', () => {
  it('lists eleven unique ids', () => {
    expect(TAB_IDS).toHaveLength(11);
    expect(new Set(TAB_IDS).size).toBe(TAB_IDS.length);
  });

  it('accepts exactly the listed ids', () => {
    for (const id of TAB_IDS) expect(isTabId(id)).toBe(true);
    for (const v of ['', 'Review', 'review ', 'tab', 'toString', '__proto__', 'length'])
      expect(isTabId(v)).toBe(false);
  });
});

describe('openTabFromLink', () => {
  beforeEach(() => useUiStore.setState({ activeTab: 'moves', tabLinkRequest: 0 }));

  it('sets the tab and counts the request; setActiveTab does not count', () => {
    useUiStore.getState().openTabFromLink('review');
    expect(useUiStore.getState()).toMatchObject({ activeTab: 'review', tabLinkRequest: 1 });
    useUiStore.getState().openTabFromLink('review');
    expect(useUiStore.getState().tabLinkRequest).toBe(2);
    useUiStore.getState().setActiveTab('play');
    expect(useUiStore.getState()).toMatchObject({ activeTab: 'play', tabLinkRequest: 2 });
  });
});
