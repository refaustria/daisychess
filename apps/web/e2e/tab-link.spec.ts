import { expect, test, type Page } from '@playwright/test';

// M34-2 (ADR-027): `#/tab/<TabId>` opens the app on that side-panel tab. The fragment is removed
// after use; unknown ids change nothing. Phones must show the panel itself, not only select the tab.

const VIEWPORTS = [
  { name: 'desktop', viewport: { width: 1280, height: 800 }, touch: false, phone: false },
  { name: 'phone', viewport: { width: 390, height: 844 }, touch: true, phone: true },
  // Narrow single-column layout (landscape phone): the page scrolls, the panel is below the board.
  { name: 'phone landscape', viewport: { width: 844, height: 390 }, touch: true, phone: false },
] as const;

async function errorsOf(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

for (const vp of VIEWPORTS) {
  test.describe(`tab links, ${vp.name}`, () => {
    test.use({ viewport: vp.viewport, hasTouch: vp.touch });

    test.beforeEach(async ({ page }) => {
      await page.route('**/puzzles/v1/**', (route) => route.fulfill({ status: 404, body: '' }));
    });

    test('#/tab/review opens the Review panel and removes the fragment', async ({ page }) => {
      const errors = await errorsOf(page);
      await page.goto('/?ref=site#/tab/review');
      await expect(page.locator('cg-board')).toBeVisible();
      await expect(page.getByRole('tab', { name: 'Review' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      const panel = page.getByTestId('review-panel');
      await expect(panel).toBeVisible();
      await expect(panel).toBeInViewport();
      await expect.poll(() => page.evaluate(() => location.hash)).toBe('');
      expect(await page.evaluate(() => location.search)).toBe('?ref=site');
      // A tab chosen by hand afterwards does not write the URL.
      await page.getByRole('tab', { name: 'Play' }).click();
      expect(new URL(page.url()).hash).toBe('');
      expect(errors).toEqual([]);
    });

    test('#/tab/endgames opens the Endgames panel (a "More" tab on phones)', async ({ page }) => {
      const errors = await errorsOf(page);
      await page.goto('/#/tab/endgames');
      await expect(page.locator('cg-board')).toBeVisible();
      if (vp.phone) {
        await expect(page.getByRole('button', { name: 'More, Endgames open' })).toBeVisible();
      } else {
        const tab = page.getByRole('tab', { name: 'Endgames' });
        await expect(tab).toHaveAttribute('aria-selected', 'true');
        await expect(tab).toBeInViewport({ ratio: 1 });
      }
      const course = page.getByTestId('endgames-course');
      await expect(course).toBeVisible();
      await expect(course).toBeInViewport();
      await expect.poll(() => page.evaluate(() => location.hash)).toBe('');

      // A later link in the same page (hashchange) switches again, keeping the game.
      await page.evaluate(() => (location.hash = '#/tab/review'));
      await expect(page.getByTestId('review-panel')).toBeInViewport();
      await expect.poll(() => page.evaluate(() => location.hash)).toBe('');
      expect(errors).toEqual([]);
    });

    test('an unknown id keeps the default tab and raises no error', async ({ page }) => {
      const errors = await errorsOf(page);
      await page.goto('/#/tab/nope');
      await expect(page.locator('cg-board')).toBeVisible();
      const first = vp.phone ? 'Analysis' : 'Moves';
      await expect(page.getByRole('tab', { name: first })).toHaveAttribute('aria-selected', 'true');
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
      expect(errors).toEqual([]);
    });
  });
}
