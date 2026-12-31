// @vitest-environment jsdom
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { useUiStore } from '../store/uiStore';
import { dispatchAppUrl, resetAppUrl } from './appUrl';
import './installAppUrls';

afterAll(resetAppUrl);

describe('installAppUrls: tab links in the native app (ADR-027)', () => {
  beforeEach(() => useUiStore.setState({ activeTab: 'moves', tabLinkRequest: 0 }));

  it('a universal link with #/tab/<id> opens the tab and asks the App to reveal it', () => {
    expect(dispatchAppUrl('https://play.daisychess.org/#/tab/review')).toBe(1);
    expect(useUiStore.getState().activeTab).toBe('review');
    expect(useUiStore.getState().tabLinkRequest).toBe(1);
    expect(dispatchAppUrl('https://play.daisychess.org/#/tab/endgames/')).toBe(1);
    expect(useUiStore.getState().activeTab).toBe('endgames');
    expect(useUiStore.getState().tabLinkRequest).toBe(2);
  });

  it('an unknown id is not handled and changes nothing', () => {
    expect(dispatchAppUrl('https://play.daisychess.org/#/tab/nope')).toBe(0);
    expect(useUiStore.getState().activeTab).toBe('moves');
    expect(useUiStore.getState().tabLinkRequest).toBe(0);
  });
});
