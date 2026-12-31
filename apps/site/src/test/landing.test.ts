// Search landing pages (ADR-027): metadata, structured data, sitemap and internal links.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  applyPartials,
  breadcrumbJsonLd,
  buildSitemap,
  homeJsonLd,
  jsonLdScript,
  renderFooter,
  renderHead,
} from '../../build/partials';
import { APP_URL, LANDING_PAGES, PAGES, REPO_URL, SITE_URL, canonicalUrl, pageByFile } from '../../site.config';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const source = (file: string) => readFileSync(join(root, file), 'utf8');
const home = pageByFile('index.html')!;

const EXPECTED_PATHS = [
  '/chess-game-review/',
  '/play-against-maia/',
  '/chess-endgame-trainer/',
  '/chess-puzzles-from-your-games/',
  '/self-hosted-chess-analysis/',
];

/** Parses every JSON-LD block of an HTML string. */
function jsonLdBlocks(html: string): unknown[] {
  const out: unknown[] = [];
  for (const m of html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    out.push(JSON.parse(m[1]!));
  }
  return out;
}

describe('landing pages: metadata', () => {
  it('lists the five landing pages', () => {
    expect(LANDING_PAGES.map((p) => p.path)).toEqual(EXPECTED_PATHS);
    for (const p of LANDING_PAGES) {
      expect(p.sitemap && p.index).toBe(true);
      expect(p.file).toBe(`${p.path.slice(1)}index.html`);
    }
  });

  it('has unique titles and descriptions within the length limits', () => {
    const indexed = PAGES.filter((p) => p.index);
    expect(new Set(indexed.map((p) => p.title)).size).toBe(indexed.length);
    expect(new Set(indexed.map((p) => p.description)).size).toBe(indexed.length);
    for (const p of [home, ...LANDING_PAGES]) {
      expect(p.title.length, p.title).toBeLessThanOrEqual(60);
      // Landing pages end with the brand; the home title keeps its existing "DaisyChess — ..." form.
      expect(p === home ? p.title.startsWith('DaisyChess') : p.title.endsWith('DaisyChess'), p.title).toBe(true);
      expect(p.description.length, p.description).toBeGreaterThanOrEqual(80);
      expect(p.description.length, p.description).toBeLessThanOrEqual(155);
    }
  });

  it('uses the search phrases in the home metadata and in each h1', () => {
    expect(home.title.toLowerCase()).toContain('free chess analysis');
    expect(home.description.toLowerCase()).toContain('game review');
    const phrases: Record<string, string> = {
      'chess-game-review': 'chess game review',
      'play-against-maia': 'play against maia',
      'chess-endgame-trainer': 'chess endgame trainer',
      'chess-puzzles-from-your-games': 'chess puzzles',
      'self-hosted-chess-analysis': 'self-hosted chess analysis',
    };
    for (const p of LANDING_PAGES) {
      const html = source(p.file);
      expect(html.match(/<h1[ >]/g), p.path).toHaveLength(1);
      const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/.exec(html)![1]!.toLowerCase();
      expect(h1, p.path).toContain(phrases[p.key]);
    }
  });
});

describe('landing pages: content', () => {
  it('has useful text, a breadcrumb directive, and no leftover placeholders', () => {
    for (const p of LANDING_PAGES) {
      const html = source(p.file);
      const text = html
        .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
        .replace(/<[^>]+>/g, ' ')
        .replace(/&[a-z]+;/g, ' ');
      const words = text.split(/\s+/).filter((w) => /\p{L}/u.test(w)).length;
      expect(words, p.path).toBeGreaterThanOrEqual(500);
      expect(words, p.path).toBeLessThanOrEqual(1100);
      expect(html, p.path).toContain('<!--#breadcrumb-->');
      expect(html.match(/<h3>/g)!.length, p.path).toBeGreaterThanOrEqual(3);
      const out = applyPartials(html, p);
      expect(out, p.path).not.toMatch(/<!--#|\{\{/);
    }
  });

  it('shares no paragraph between pages', () => {
    const seen = new Map<string, string>();
    for (const p of LANDING_PAGES) {
      for (const m of source(p.file).matchAll(/<p>([\s\S]*?)<\/p>/g)) {
        const para = m[1]!.replace(/\s+/g, ' ').trim();
        if (para.length < 40) continue;
        expect(seen.get(para), `${p.path} repeats a paragraph of ${seen.get(para)}`).toBeUndefined();
        seen.set(para, p.path);
      }
    }
  });

  it('links the app tabs exactly as agreed', () => {
    const tabs: Record<string, string> = {
      'chess-game-review': 'import',
      'play-against-maia': 'play',
      'chess-endgame-trainer': 'endgames',
      'chess-puzzles-from-your-games': 'puzzles',
    };
    for (const p of LANDING_PAGES) {
      const html = applyPartials(source(p.file), p);
      const tab = tabs[p.key];
      if (tab) expect(html, p.path).toContain(`href="${APP_URL}/#/tab/${tab}"`);
    }
    const selfHosted = applyPartials(source('self-hosted-chess-analysis/index.html'), LANDING_PAGES[4]!);
    expect(selfHosted).toContain(`href="${REPO_URL}"`);
    expect(selfHosted).toContain('deploy/README.md');
  });

  it('makes no claim the project cannot back up', () => {
    for (const p of LANDING_PAGES) {
      const html = source(p.file).toLowerCase();
      for (const bad of ['aggregaterating', 'testimonial', 'best chess', 'better than stockfish', 'better than chess.com', 'better than lichess', 'app store', 'users love', '5 stars']) {
        expect(html, `${p.path}: ${bad}`).not.toContain(bad);
      }
    }
  });
});

describe('structured data', () => {
  it('escapes HTML-significant characters in JSON-LD and round-trips', () => {
    const data = { name: '</script><!-- & <b>', sep: 'a\u2028b\u2029c' };
    const script = jsonLdScript(data);
    const inner = script.slice(script.indexOf('>') + 1, script.lastIndexOf('</script>'));
    expect(inner).not.toMatch(/[<>&\u2028\u2029]/);
    expect(script.match(/<\/script>/g)).toHaveLength(1);
    expect(JSON.parse(inner)).toEqual(data);
  });

  it('puts WebSite, Organization and WebApplication on the home page', () => {
    const blocks = jsonLdBlocks(renderHead(home));
    expect(blocks).toHaveLength(1);
    const graph = (blocks[0] as { '@graph': Record<string, unknown>[] })['@graph'];
    const byType = Object.fromEntries(graph.map((n) => [n['@type'] as string, n]));
    expect(Object.keys(byType).sort()).toEqual(['Organization', 'WebApplication', 'WebSite']);
    expect(byType.Organization).toMatchObject({
      name: 'DaisyChess',
      url: `${SITE_URL}/`,
      sameAs: [REPO_URL],
    });
    expect(String(byType.Organization!.logo)).toMatch(new RegExp(`^${SITE_URL}/.+\\.png$`));
    expect(byType.WebApplication).toMatchObject({ isAccessibleForFree: true, offers: { price: '0' } });
    expect(JSON.stringify(homeJsonLd())).not.toMatch(/aggregateRating|ratingValue|"review"/i);
  });

  it('puts a BreadcrumbList on every landing page and on no other page', () => {
    for (const p of PAGES) {
      const blocks = jsonLdBlocks(renderHead(p));
      if (!LANDING_PAGES.includes(p)) {
        if (p.key !== 'home') expect(blocks, p.path).toHaveLength(0);
        continue;
      }
      expect(blocks, p.path).toEqual([breadcrumbJsonLd(p)]);
      const items = (blocks[0] as { itemListElement: { position: number; item: string }[] }).itemListElement;
      expect(items.map((i) => i.item)).toEqual([`${SITE_URL}/`, canonicalUrl(p)]);
      expect(items.map((i) => i.position)).toEqual([1, 2]);
    }
  });

  it('keeps the rendered HTML free of inline executable script', () => {
    for (const p of [home, ...LANDING_PAGES]) {
      const html = applyPartials(source(p.file), p);
      const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].map((m) => m[1]);
      for (const attrs of inline) expect(attrs).toContain('type="application/ld+json"');
    }
  });
});

describe('sitemap and links', () => {
  it('contains every landing page, with no invented lastmod', () => {
    const xml = buildSitemap(PAGES);
    for (const p of LANDING_PAGES) expect(xml).toContain(`<loc>${canonicalUrl(p)}</loc>`);
    expect(xml).not.toContain('lastmod');
  });

  it('links every landing page from at least two other pages besides the footer', () => {
    for (const target of LANDING_PAGES) {
      const linkers = PAGES.filter(
        (p) => p.file !== target.file && source(p.file).includes(`href="${target.path}"`),
      );
      expect(linkers.length, `${target.path} linked from ${linkers.map((l) => l.path)}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('links the landing pages from the home page and from /features/', () => {
    for (const file of ['index.html', 'features/index.html']) {
      for (const p of LANDING_PAGES) expect(source(file), `${file} -> ${p.path}`).toContain(`href="${p.path}"`);
    }
  });

  it('links every landing page from the footer, and not from the main navigation', () => {
    const footer = renderFooter();
    for (const p of LANDING_PAGES) expect(footer).toContain(`href="${p.path}"`);
    const header = applyPartials('<!--#header-->', home);
    for (const p of LANDING_PAGES) expect(header).not.toContain(p.path);
  });
});
