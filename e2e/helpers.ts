import { randomBytes } from 'node:crypto';
import type { BrowserContext } from '@playwright/test';
import pg from 'pg';

const DATABASE_URL =
  process.env.DATABASE_URL ?? 'postgresql://wedding:wedding@localhost:5432/wedding';

export async function query<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]> {
  const client = new pg.Client({ connectionString: DATABASE_URL });
  await client.connect();
  try {
    return (await client.query(sql, params)).rows as T[];
  } finally {
    await client.end();
  }
}

/**
 * Signs the browser in as `email` by creating an Auth.js database session and
 * setting its cookie. (The emailed-link flow itself is covered by API tests.)
 */
export async function signIn(
  context: BrowserContext,
  baseURL: string,
  email: string,
  role: 'ADMIN' | 'STAFF' | 'CLIENT' = 'STAFF',
) {
  const [user] = await query<{ id: string }>(
    `INSERT INTO users (id, email, role, "createdAt", "updatedAt")
     VALUES ($1, $2, $3, now(), now())
     ON CONFLICT (email) DO UPDATE SET role = EXCLUDED.role
     RETURNING id`,
    [`e2e_${randomBytes(8).toString('hex')}`, email, role],
  );
  const token = randomBytes(32).toString('hex');
  await query(
    `INSERT INTO sessions ("sessionToken", "userId", expires, "createdAt", "updatedAt")
     VALUES ($1, $2, now() + interval '1 day', now(), now())`,
    [token, user!.id],
  );
  const { hostname } = new URL(baseURL);
  await context.addCookies([
    {
      name: 'authjs.session-token',
      value: token,
      domain: hostname,
      path: '/',
      httpOnly: true,
      sameSite: 'Lax',
    },
  ]);
}

/** Removes weddings created by a test (cascades to invitations, guests, replies). */
export async function deleteWedding(slug: string) {
  await query('DELETE FROM weddings WHERE slug = $1', [slug]);
}
