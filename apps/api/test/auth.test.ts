import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, onTestFinished } from 'vitest';
import { SESSION_COOKIE, createTestContext, resetDb, signedInAgent } from './helpers';

const { app, db, mailer } = createTestContext();

beforeEach(async () => {
  await resetDb(db);
  mailer.sent.length = 0;
});
afterAll(() => db.$disconnect());

/** Asks Auth.js for a sign-in link the way the SPA does (JSON redirect mode). */
async function requestLink(agent: ReturnType<typeof request.agent>, email: string) {
  const { body } = await agent.get('/auth/csrf');
  return agent
    .post('/auth/signin/nodemailer')
    .set('X-Auth-Return-Redirect', '1')
    .type('form')
    .send({ email, csrfToken: body.csrfToken, callbackUrl: '/admin' });
}

describe('email sign-in (magic link)', () => {
  it('signs a known user in end to end', async () => {
    await db.user.create({ data: { email: 'planner@agency.test', role: 'STAFF' } });
    // One persistent server, so every request shares an origin (as a browser would).
    const server = app.listen(0);
    onTestFinished(() => void server.close());
    const agent = request.agent(server);

    const res = await requestLink(agent, 'Planner@Agency.test'); // case-insensitive
    expect(res.status).toBe(200);
    expect(new URL(res.body.url).pathname).toBe('/auth/verify-request');
    // ...which sends the browser on to the SPA's "check your email" screen.
    const verify = await agent.get(new URL(res.body.url).pathname + new URL(res.body.url).search);
    expect(verify.headers.location).toMatch(
      /\/login\/check-email\?provider=nodemailer&type=email$/,
    );

    expect(mailer.sent).toHaveLength(1);
    expect(mailer.last!.to).toBe('planner@agency.test');
    expect(mailer.last!.subject).toBe('Your sign-in link for Wedding Agency');
    const link = new URL(mailer.last!.text.match(/https?:\/\/\S+/)![0]);
    expect(link.pathname).toBe('/auth/callback/nodemailer');

    const callback = await agent.get(link.pathname + link.search);
    expect(callback.status).toBe(302);
    expect(callback.headers.location).toMatch(/\/admin$/);
    expect(String(callback.headers['set-cookie'])).toContain(`${SESSION_COOKIE}=`);

    const me = await agent.get('/api/admin/me');
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ email: 'planner@agency.test', role: 'STAFF' });

    const session = await agent.get('/auth/session');
    expect(session.body.user).toMatchObject({ email: 'planner@agency.test', role: 'STAFF' });

    // A link can only be used once.
    const reuse = await request(server).get(link.pathname + link.search);
    expect(reuse.headers.location).toMatch(/\/login\?error=Verification/);
  });

  it('gives unknown emails the same response but sends nothing (closed sign-up)', async () => {
    await db.user.create({ data: { email: 'known@agency.test', role: 'STAFF' } });
    const known = await requestLink(request.agent(app), 'known@agency.test');
    mailer.sent.length = 0;

    const res = await requestLink(request.agent(app), 'stranger@example.com');
    expect(res.status).toBe(known.status);
    // Indistinguishable (ignoring supertest's per-request port): no account enumeration.
    const path = (url: string) => new URL(url).pathname + new URL(url).search;
    expect(path(res.body.url)).toBe(path(known.body.url));
    expect(mailer.sent).toHaveLength(0);
    expect(await db.user.count()).toBe(1);
    expect(await db.verificationToken.count()).toBe(1); // only the known user's
  });

  it('only offers Google when it is configured', async () => {
    const { body } = await request(app).get('/auth/providers');
    expect(Object.keys(body)).toEqual(['nodemailer']);

    const withGoogle = createTestContext({
      GOOGLE_CLIENT_ID: 'id',
      GOOGLE_CLIENT_SECRET: 'secret',
    });
    const res = await request(withGoogle.app).get('/auth/providers');
    expect(Object.keys(res.body).sort()).toEqual(['google', 'nodemailer']);
    await withGoogle.db.$disconnect();
  });

  it('signs out and invalidates the session', async () => {
    const { agent } = await signedInAgent(app, db, { email: 'a@agency.test' });
    expect((await agent.get('/api/admin/me')).status).toBe(200);

    const { body } = await agent.get('/auth/csrf');
    await agent
      .post('/auth/signout')
      .set('X-Auth-Return-Redirect', '1')
      .type('form')
      .send({ csrfToken: body.csrfToken });
    expect(await db.session.count()).toBe(0);
  });

  it('rate-limits sign-in email requests', async () => {
    const limited = createTestContext();
    const agent = request.agent(limited.app);
    let last;
    for (let i = 0; i < 11; i++) last = await requestLink(agent, 'x@example.com');
    expect(last!.status).toBe(429);
    await limited.db.$disconnect();
  });
});

describe('admin API access control', () => {
  async function weddings() {
    const a = await db.wedding.create({
      data: { slug: 'couple-a', partner1: 'A', partner2: 'A2' },
    });
    const b = await db.wedding.create({
      data: { slug: 'couple-b', partner1: 'B', partner2: 'B2' },
    });
    return { a, b };
  }

  it('rejects anonymous requests', async () => {
    expect((await request(app).get('/api/admin/me')).status).toBe(401);
    expect((await request(app).get('/api/admin/weddings')).status).toBe(401);
  });

  it('rejects a forged or expired session cookie', async () => {
    const forged = await request(app)
      .get('/api/admin/me')
      .set('Cookie', `${SESSION_COOKIE}=not-a-real-session`);
    expect(forged.status).toBe(401);

    const { agent, user } = await signedInAgent(app, db, { email: 'old@agency.test' });
    await db.session.updateMany({ where: { userId: user.id }, data: { expires: new Date(0) } });
    expect((await agent.get('/api/admin/me')).status).toBe(401);
  });

  it('limits couples (CLIENT) to their own wedding', async () => {
    const { a, b } = await weddings();
    const { agent, user } = await signedInAgent(app, db, {
      email: 'couple@a.test',
      role: 'CLIENT',
    });
    await db.weddingMember.create({ data: { weddingId: a.id, userId: user.id, role: 'OWNER' } });

    const list = await agent.get('/api/admin/weddings');
    expect(list.body.map((w: { slug: string }) => w.slug)).toEqual(['couple-a']);
    expect((await agent.get(`/api/admin/weddings/${a.id}`)).status).toBe(200);
    expect((await agent.get(`/api/admin/weddings/${a.id}/invitations`)).status).toBe(200);
    expect((await agent.get(`/api/admin/weddings/${b.id}`)).status).toBe(403);
    expect((await agent.get(`/api/admin/weddings/${b.id}/invitations`)).status).toBe(403);
    expect((await agent.patch(`/api/admin/weddings/${a.id}`).send({ headline: 'x' })).status).toBe(
      403,
    );
    // Since Phase 4 the couple (OWNER) manages their own guest list…
    expect(
      (
        await agent
          .post(`/api/admin/weddings/${a.id}/invitations`)
          .send({ householdName: 'X', guests: ['X'] })
      ).status,
    ).toBe(201);
    // …but not another couple's.
    expect(
      (
        await agent
          .post(`/api/admin/weddings/${b.id}/invitations`)
          .send({ householdName: 'X', guests: ['X'] })
      ).status,
    ).toBe(403);
    expect((await agent.get(`/api/admin/weddings/${a.id}/members`)).status).toBe(403);
    expect((await agent.get('/api/admin/users')).status).toBe(403);
  });

  it('lets STAFF manage weddings but not the team', async () => {
    const { b } = await weddings();
    const { agent } = await signedInAgent(app, db, { email: 'staff@agency.test', role: 'STAFF' });
    expect((await agent.get('/api/admin/weddings')).body).toHaveLength(2);
    expect((await agent.patch(`/api/admin/weddings/${b.id}`).send({ headline: 'Hi' })).status).toBe(
      200,
    );
    expect((await agent.delete(`/api/admin/weddings/${b.id}`)).status).toBe(403);
    expect((await agent.get('/api/admin/users')).status).toBe(403);
  });

  it('lets ADMIN do everything', async () => {
    const { b } = await weddings();
    const { agent } = await signedInAgent(app, db, { email: 'boss@agency.test', role: 'ADMIN' });
    expect((await agent.get('/api/admin/users')).status).toBe(200);
    expect((await agent.delete(`/api/admin/weddings/${b.id}`)).status).toBe(204);
  });

  it('blocks cross-site writes', async () => {
    const { agent } = await signedInAgent(app, db, { email: 'staff@agency.test' });
    const res = await agent
      .post('/api/admin/weddings')
      .set('Origin', 'https://evil.example')
      .send({ slug: 'evil', partner1: 'E', partner2: 'V' });
    expect(res.status).toBe(403);
    expect(await db.wedding.count()).toBe(0);
  });
});
