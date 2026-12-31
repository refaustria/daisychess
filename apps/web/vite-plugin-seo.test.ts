// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { APP_HOST } from './csp.config.mjs';
import { ROBOTS_TXT, SEO_DESCRIPTION, SEO_TITLE, seoMetadata } from './vite-plugin-seo';

const HTML = '<html><head><title>DaisyChess</title></head><body></body></html>';

type Handler = (html: string) => string | { html: string; tags: { attrs: object }[] };
function run(opts: { mobile: boolean; host: string }) {
  const p = seoMetadata(opts);
  const hook = p.transformIndexHtml as { handler: Handler };
  return hook.handler(HTML);
}

describe('seoMetadata', () => {
  it('limits length of title and description', () => {
    expect(SEO_TITLE.length).toBeLessThanOrEqual(60);
    expect(SEO_DESCRIPTION.length).toBeLessThanOrEqual(155);
    expect(SEO_TITLE).toContain('DaisyChess');
  });

  it('injects title and tags on the default host', () => {
    const r = run({ mobile: false, host: APP_HOST });
    expect(typeof r).toBe('object');
    const o = r as { html: string; tags: { attrs: Record<string, string> }[] };
    expect(o.html.match(/<title>/g)).toHaveLength(1);
    expect(o.html).toContain(SEO_TITLE.replace(/&/g, '&amp;'));
    const attrs = o.tags.map((t) => t.attrs);
    expect(attrs.filter((a) => a.name === 'description')).toHaveLength(1);
    expect(attrs.filter((a) => a.rel === 'canonical')).toHaveLength(1);
    expect(attrs.find((a) => a.property === 'og:image')?.content).toBe(
      'https://daisychess.org/og.png',
    );
  });

  it('leaves mobile and other hosts untouched', () => {
    expect(run({ mobile: true, host: APP_HOST })).toBe(HTML);
    expect(run({ mobile: false, host: 'c.referee.at' })).toBe(HTML);
  });

  it('emits robots.txt only on the default host', () => {
    const emitted: { fileName: string; source: string }[] = [];
    const ctx = { emitFile: (f: { fileName: string; source: string }) => emitted.push(f) };
    const gen = (o: { mobile: boolean; host: string }) =>
      (seoMetadata(o).generateBundle as unknown as (this: typeof ctx) => void).call(ctx);
    gen({ mobile: true, host: APP_HOST });
    gen({ mobile: false, host: 'c.referee.at' });
    expect(emitted).toHaveLength(0);
    gen({ mobile: false, host: APP_HOST });
    expect(emitted).toEqual([
      expect.objectContaining({ fileName: 'robots.txt', source: ROBOTS_TXT }),
    ]);
    expect(ROBOTS_TXT).toContain('Disallow: /api/');
    expect(ROBOTS_TXT).toContain('Disallow: /ws');
    expect(ROBOTS_TXT).not.toMatch(/Disallow: \/(assets|engines)/);
  });
});
