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
    expect(res.body).toEqual({ status: 'ok' });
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
    });
    const res = await request(prod.app).get('/healthz');
    expect(res.headers['content-security-policy']).toContain('upgrade-insecure-requests');
    await prod.db.$disconnect();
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

  it('requires an email server in production (sign-in links)', () => {
    expect(() => loadEnv({ ...valid, NODE_ENV: 'production' })).toThrow(/EMAIL_SERVER/);
    expect(
      loadEnv({ ...valid, NODE_ENV: 'production', EMAIL_SERVER: 'smtp://u:p@smtp.example.com:587' })
        .NODE_ENV,
    ).toBe('production');
  });

  it('requires DATABASE_URL', () => {
    expect(() => loadEnv({ AUTH_SECRET: valid.AUTH_SECRET })).toThrow(/DATABASE_URL/);
  });
});
