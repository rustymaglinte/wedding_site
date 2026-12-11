import type { Env } from '../config/env';
import type { Db } from './prisma';

/** Hostname without port, lower-cased: "Example.com:443" → "example.com". */
export const normalizeHost = (host: string | undefined) =>
  (host ?? '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');

/** The agency's own hostname (from PUBLIC_URL), where the admin and dashboards live. */
export function primaryHost(env: Env): string | null {
  return env.PUBLIC_URL ? normalizeHost(new URL(env.PUBLIC_URL).host) : null;
}

const TTL_MS = 60_000;

/**
 * Maps a request's Host to a wedding with that custom domain (paid upgrade).
 * Lookups are cached briefly so every request doesn't hit the database.
 */
export class DomainResolver {
  private readonly cache = new Map<string, { slug: string | null; expires: number }>();
  private readonly primary: string | null;

  constructor(
    private readonly db: Db,
    env: Env,
  ) {
    this.primary = primaryHost(env);
  }

  /** The wedding slug served on this host, or null for the agency's own domain(s). */
  async slugForHost(rawHost: string | undefined): Promise<string | null> {
    const host = normalizeHost(rawHost);
    if (!host || host === this.primary || host === 'localhost' || /^[\d.]+$/.test(host))
      return null;

    const cached = this.cache.get(host);
    if (cached && cached.expires > Date.now()) return cached.slug;

    const wedding = await this.db.wedding.findUnique({
      where: { customDomain: host },
      select: { slug: true, status: true },
    });
    const slug = wedding && wedding.status !== 'ARCHIVED' ? wedding.slug : null;
    this.cache.set(host, { slug, expires: Date.now() + TTL_MS });
    return slug;
  }

  /** Call after a wedding's domain or slug changes. */
  clear() {
    this.cache.clear();
  }
}
