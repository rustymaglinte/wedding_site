import fs from 'node:fs';
import path from 'node:path';
import express, { Router } from 'express';
import type { Env } from '../../config/env';
import type { PublicService } from '../public/public.service';

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

interface PageMeta {
  title: string;
  description: string;
  url?: string;
  image?: string;
}

/** Replaces <title> and the description meta, and adds OpenGraph/Twitter tags. */
export function injectMeta(html: string, meta: PageMeta): string {
  const title = escapeHtml(meta.title);
  const description = escapeHtml(meta.description);
  const tags = [
    `<meta property="og:type" content="website" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    meta.url && `<meta property="og:url" content="${escapeHtml(meta.url)}" />`,
    meta.image && `<meta property="og:image" content="${escapeHtml(meta.image)}" />`,
    `<meta name="twitter:card" content="${meta.image ? 'summary_large_image' : 'summary'}" />`,
  ]
    .filter(Boolean)
    .join('\n    ');

  return html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace(
      /<meta name="description"[^>]*>/,
      `<meta name="description" content="${description}" />`,
    )
    .replace('</head>', `    ${tags}\n  </head>`);
}

function absoluteUrl(base: string | undefined, url: string): string | undefined {
  if (/^https?:\/\//.test(url)) return url;
  return base ? new URL(url, base).toString() : undefined;
}

/**
 * Serves the built SPA. Wedding pages (/w/:slug) get per-wedding link-preview
 * tags so shared links render nicely in Messenger, WhatsApp, etc.
 * Returns null when no build is present (e.g. in development, where Vite serves the SPA).
 */
export function createSpaRouter(env: Env, service: PublicService): Router | null {
  if (!env.WEB_DIST_DIR) return null;
  const distDir = path.resolve(env.WEB_DIST_DIR);
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) return null;

  const indexHtml = fs.readFileSync(indexPath, 'utf8');
  const router = Router();

  router.use(
    // Vite fingerprints files in /assets, so they can be cached forever.
    '/assets',
    express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y' }),
  );
  router.use(express.static(distDir, { index: false, maxAge: '1h' }));

  // Invite links (/w/:slug/rsvp?code=…) get the same preview as the wedding page.
  router.get('/w/:slug{/rsvp}', async (req, res, next) => {
    try {
      const wedding = await service.getWeddingPreview(req.params.slug);
      if (!wedding) {
        res.status(404).type('html').send(indexHtml);
        return;
      }
      const names = `${wedding.partner1} & ${wedding.partner2}`;
      const firstEvent = wedding.events[0];
      const when = firstEvent
        ? ` on ${firstEvent.startsAt.toLocaleDateString('en-US', { dateStyle: 'long', timeZone: wedding.timezone })} at ${firstEvent.venue}`
        : '';
      const html = injectMeta(indexHtml, {
        title: `${names} — Wedding`,
        description: `Join ${names}${when}. View details and RSVP.`,
        url: env.PUBLIC_URL ? new URL(req.originalUrl, env.PUBLIC_URL).toString() : undefined,
        image: wedding.heroImage ? absoluteUrl(env.PUBLIC_URL, wedding.heroImage.url) : undefined,
      });
      res.type('html').send(html);
    } catch (err) {
      next(err);
    }
  });

  // Client-side routing fallback for everything else that isn't the API or auth.
  router.get(/^\/(?!api\/|auth\/).*/, (_req, res) => {
    res.type('html').send(indexHtml);
  });

  return router;
}
