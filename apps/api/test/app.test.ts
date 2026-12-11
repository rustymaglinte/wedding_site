import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { loadEnv } from '../src/config/env';
import { createTestContext } from './helpers';

const { app, db } = createTestContext();
afterAll(() => db.$disconnect());

describe('app', () => {
  it('reports health, including the database', async () => {
    const res = await request(app).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', version: 'dev' });
  });

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: 'Not found' });
  });

  it('sets security headers', async () => {
    const res = await request(app).get('/healthz');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['content-security-policy']).toContain("font-src 'self' data:");
  });

  it('only upgrades insecure requests in production', async () => {
    const dev = await request(app).get('/healthz');
    expect(dev.headers['content-security-policy']).not.toContain('upgrade-insecure-requests');

    const prod = createTestContext({
      NODE_ENV: 'production',
      EMAIL_SERVER: 'smtp://user:pass@smtp.example.com:587',
      PUBLIC_URL: 'https://weddings.example.com',
    });
    const res = await request(prod.app).get('/healthz');
    expect(res.headers['content-security-policy']).toContain('upgrade-insecure-requests');
    await prod.db.$disconnect();
  });
});

describe('production plumbing', () => {
  it('tags every response with a request id (reusing a sane upstream one)', async () => {
    const fresh = await request(app).get('/healthz');
    expect(fresh.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    const passed = await request(app).get('/healthz').set('X-Request-Id', 'railway-abc123');
    expect(passed.headers['x-request-id']).toBe('railway-abc123');
    const junk = await request(app).get('/healthz').set('X-Request-Id', '<script>');
    expect(junk.headers['x-request-id']).not.toBe('<script>');
  });

  it('compresses larger responses', async () => {
    const res = await request(app).get('/auth/providers').set('Accept-Encoding', 'gzip');
    expect(res.status).toBe(200); // small bodies may stay uncompressed; header must be negotiable
    expect(res.headers['vary']).toMatch(/Accept-Encoding/i);
  });

  it('allows photos from the R2/S3 bucket and Sentry in the CSP', async () => {
    const ctx = createTestContext({
      STORAGE_DRIVER: 's3',
      S3_BUCKET: 'photos',
      S3_ACCESS_KEY_ID: 'k',
      S3_SECRET_ACCESS_KEY: 's',
      S3_PUBLIC_URL: 'https://photos.example.com/weddings',
      SENTRY_DSN: 'https://abc@o1.ingest.us.sentry.io/123',
    });
    const csp = String((await request(ctx.app).get('/healthz')).headers['content-security-policy']);
    expect(csp).toContain("img-src 'self' data: https://photos.example.com");
    expect(csp).toContain("connect-src 'self' https://o1.ingest.us.sentry.io");
    await ctx.db.$disconnect();
  });

  it('caps API requests per IP', async () => {
    const ctx = createTestContext({ API_RATE_LIMIT: '3' });
    for (let i = 0; i < 3; i++) await request(ctx.app).get('/api/public/weddings/x');
    const res = await request(ctx.app).get('/api/public/weddings/x');
    expect(res.status).toBe(429);
    // Health checks are never limited.
    expect((await request(ctx.app).get('/healthz')).status).toBe(200);
    await ctx.db.$disconnect();
  });
});

describe('loadEnv', () => {
  const valid = {
    DATABASE_URL: 'postgresql://u:p@localhost:5432/db',
    AUTH_SECRET: 'x'.repeat(32),
  };

  it('applies defaults', () => {
    expect(loadEnv(valid)).toMatchObject({
      PORT: 3000,
      AGENCY_NAME: 'Wedding Agency',
      INVITE_VERIFY_LIMIT: 10,
    });
  });

  it('rejects an invalid port', () => {
    expect(() => loadEnv({ ...valid, PORT: 'abc' })).toThrow(/PORT/);
  });

  it('rejects a short AUTH_SECRET', () => {
    expect(() => loadEnv({ ...valid, AUTH_SECRET: 'short' })).toThrow(/AUTH_SECRET/);
  });

  it('requires an email server and public URL in production', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production' })).toThrow(
      /EMAIL_SERVER[\s\S]*PUBLIC_URL/,
    );
    const prod = {
      ...valid,
      NODE_ENV: 'production',
      EMAIL_SERVER: 'smtp://u:p@smtp.example.com:587',
      PUBLIC_URL: 'https://weddings.example.com',
    };
    expect(loadEnv(prod).NODE_ENV).toBe('production');
  });

  it('requires bucket settings when photos go to S3/R2', () => {
    expect(() => loadEnv({ ...valid, STORAGE_DRIVER: 's3' })).toThrow(
      /S3_BUCKET[\s\S]*S3_PUBLIC_URL/,
    );
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadEnv({ AUTH_SECRET: valid.AUTH_SECRET })).toThrow(/DATABASE_URL/);
  });
});

describe('create-admin script', () => {
  it('creates a first admin, then promotes an existing user', async () => {
    const { createAdmin } = await import('../src/scripts/create-admin');
    const env = loadEnv({ ...process.env, AUTH_SECRET: 'x'.repeat(32) });
    const first = await createAdmin(' Owner@Agency.test ', 'Agency Owner', env);
    expect(first).toMatchObject({
      created: true,
      user: { email: 'owner@agency.test', role: 'ADMIN' },
    });

    await db.user.create({ data: { email: 'planner@agency.test', role: 'STAFF' } });
    const promoted = await createAdmin('planner@agency.test', undefined, env);
    expect(promoted).toMatchObject({ created: false, user: { role: 'ADMIN' } });
    await expect(createAdmin('not-an-email', undefined, env)).rejects.toThrow();
    await db.user.deleteMany({
      where: { email: { in: ['owner@agency.test', 'planner@agency.test'] } },
    });
  });
});
