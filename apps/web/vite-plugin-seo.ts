import type { Plugin } from 'vite';
import { APP_HOST } from './csp.config.mjs';

export const SEO_TITLE = 'DaisyChess – Free chess analysis, puzzles & play vs Maia';
export const SEO_DESCRIPTION =
  'Free, open-source chess without ads: Stockfish analysis in your browser, game review, puzzles, endgames and games against the human-like Maia engine.';
export const SEO_CANONICAL = `https://${APP_HOST}/`;
export const SEO_IMAGE = 'https://daisychess.org/og.png';

export const ROBOTS_TXT = 'User-agent: *\nAllow: /\nDisallow: /api/\nDisallow: /ws\n';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

/** Search metadata plus robots.txt for the default web host only (ADR-027). */
export function seoMetadata(opts: { mobile: boolean; host: string }): Plugin {
  const active = !opts.mobile && opts.host === APP_HOST;
  const meta = (attr: 'name' | 'property', key: string, content: string) => ({
    tag: 'meta',
    attrs: { [attr]: key, content },
    injectTo: 'head' as const,
  });
  return {
    name: 'daisychess:seo',
    apply: 'build',
    transformIndexHtml: {
      order: 'pre',
      handler: (html: string) => {
        if (!active) return html;
        return {
          html: html.replace(/<title>[^<]*<\/title>/, `<title>${esc(SEO_TITLE)}</title>`),
          tags: [
            meta('name', 'description', SEO_DESCRIPTION),
            {
              tag: 'link',
              attrs: { rel: 'canonical', href: SEO_CANONICAL },
              injectTo: 'head' as const,
            },
            meta('property', 'og:type', 'website'),
            meta('property', 'og:site_name', 'DaisyChess'),
            meta('property', 'og:title', SEO_TITLE),
            meta('property', 'og:description', SEO_DESCRIPTION),
            meta('property', 'og:url', SEO_CANONICAL),
            meta('property', 'og:image', SEO_IMAGE),
            meta('property', 'og:image:width', '1200'),
            meta('property', 'og:image:height', '630'),
            meta('name', 'twitter:card', 'summary_large_image'),
            meta('name', 'twitter:title', SEO_TITLE),
            meta('name', 'twitter:description', SEO_DESCRIPTION),
            meta('name', 'twitter:image', SEO_IMAGE),
          ],
        };
      },
    },
    generateBundle() {
      if (active) this.emitFile({ type: 'asset', fileName: 'robots.txt', source: ROBOTS_TXT });
    },
  };
}
