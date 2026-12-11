import fs from 'node:fs';
import path from 'node:path';
import express, { Router, type Request, type Response } from 'express';
import type { Env } from '../../config/env';
import type { DomainResolver } from '../../lib/domains';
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

/** Settings the browser app reads at runtime from `<meta name="app-config">`. */
export interface ClientConfig {
  agencyName: string;
  environment: string;
  sentryDsn?: string;
  /** Set on a couple's custom domain: the wedding shown at "/". */
  siteSlug?: string;
  /** The agency's main site, e.g. for "sign in" links from custom domains. */
  primaryUrl?: string;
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

/** Adds the runtime config meta tag (JSON, HTML-escaped). */
export function injectConfig(html: string, config: ClientConfig): string {
  const meta = `<meta name="app-config" content="${escapeHtml(JSON.stringify(config))}" />`;
  return html.replace('</head>', `    ${meta}\n  </head>`);
}

function absoluteUrl(base: string | undefined, url: string): string | undefined {
  if (/^https?:\/\//.test(url)) return url;
  return base ? new URL(url, base).toString() : undefined;
}

/** Paths that belong to the agency's main domain, never a couple's custom domain. */
const AGENCY_PATHS = /^\/(admin|login|dashboard)(\/|$)/;

/**
 * Serves the built SPA.
 * - Wedding pages (/w/:slug) get per-wedding link-preview tags (Messenger, WhatsApp…).
 * - On a couple's custom domain, "/" and "/rsvp" show their wedding.
 * - HTML is never cached (deploys apply immediately); fingerprinted assets cache for a year.
 * Returns null when no build is present (development, where Vite serves the SPA).
 */
export function createSpaRouter(
  env: Env,
  service: PublicService,
  domains: DomainResolver,
): Router | null {
  if (!env.WEB_DIST_DIR) return null;
  const distDir = path.resolve(env.WEB_DIST_DIR);
  const indexPath = path.join(distDir, 'index.html');
  if (!fs.existsSync(indexPath)) return null;

  const indexHtml = fs.readFileSync(indexPath, 'utf8');
  const baseConfig: ClientConfig = {
    agencyName: env.AGENCY_NAME,
    environment: env.SENTRY_ENVIRONMENT ?? env.NODE_ENV,
    sentryDsn: env.SENTRY_DSN,
    primaryUrl: env.PUBLIC_URL,
  };
  const router = Router();

  router.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y' }),
  );
  router.use(express.static(distDir, { index: false, maxAge: '1h' }));

  const sendHtml = (res: Response, html: string, status = 200) =>
    res.status(status).set('Cache-Control', 'no-cache').type('html').send(html);

  async function renderWedding(req: Request, res: Response, slug: string, siteSlug?: string) {
    const config = { ...baseConfig, siteSlug };
    const wedding = await service.getWeddingPreview(slug);
    if (!wedding) return sendHtml(res, injectConfig(indexHtml, config), 404);

    const names = `${wedding.partner1} & ${wedding.partner2}`;
    const firstEvent = wedding.events[0];
    const when = firstEvent
      ? ` on ${firstEvent.startsAt.toLocaleDateString('en-US', { dateStyle: 'long', timeZone: wedding.timezone })} at ${firstEvent.venue}`
      : '';
    // Previews use the address people actually shared (custom domain or main site).
    const origin = siteSlug ? `https://${req.hostname}` : env.PUBLIC_URL;
    const html = injectMeta(injectConfig(indexHtml, config), {
      title: `${names} — Wedding`,
      description: `Join ${names}${when}. View details and RSVP.`,
      url: origin ? new URL(req.originalUrl, origin).toString() : undefined,
      image: wedding.heroImage ? absoluteUrl(origin, wedding.heroImage.url) : undefined,
    });
    sendHtml(res, html);
  }

  // A couple's own domain.
  router.use(async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    const siteSlug = await domains.slugForHost(req.get('host'));
    if (!siteSlug) return next();

    if (AGENCY_PATHS.test(req.path) && env.PUBLIC_URL) {
      return res.redirect(302, new URL(req.originalUrl, env.PUBLIC_URL).toString());
    }
    const old = /^\/w\/([^/]+)(\/rsvp)?\/?$/.exec(req.path);
    if (old && old[1] === siteSlug) {
      const query = req.originalUrl.slice(req.path.length);
      return res.redirect(301, `${old[2] ?? '/'}${query}`);
    }
    if (req.path === '/' || req.path === '/rsvp')
      return renderWedding(req, res, siteSlug, siteSlug);
    next();
  });

  // Invite links (/w/:slug/rsvp?code=…) get the same preview as the wedding page.
  router.get('/w/:slug{/rsvp}', (req, res) => renderWedding(req, res, req.params.slug));

  // Client-side routing fallback for everything else that isn't the API or auth.
  router.get(/^\/(?!api\/|auth\/).*/, (_req, res) =>
    sendHtml(res, injectConfig(indexHtml, baseConfig)),
  );

  return router;
}
