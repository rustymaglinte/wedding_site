import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { InvitationViewDto } from '@wedding/shared';
import { createTestContext, createWeddingFixture, resetDb, signedInAgent } from './helpers';

const { app, db } = createTestContext();

beforeEach(() => resetDb(db));
afterAll(() => db.$disconnect());

/** A supertest agent that has unlocked the given invitation (keeps the cookie). */
async function unlocked(code: string, slug = 'ana-ben') {
  const agent = request.agent(app);
  const res = await agent.post(`/api/public/weddings/${slug}/invitations/verify`).send({ code });
  expect(res.status).toBe(200);
  return { agent, view: res.body as InvitationViewDto };
}

const guestId = (view: InvitationViewDto, name: string) => {
  const guest = view.guests.find((g) => g.name === name);
  if (!guest) throw new Error(`guest ${name} not in view`);
  return guest.id;
};

describe('GET /api/public/weddings/:slug', () => {
  it('returns a published wedding with its content', async () => {
    await createWeddingFixture(db);
    const res = await request(app).get('/api/public/weddings/ana-ben');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      slug: 'ana-ben',
      partner1: 'Ana',
      rsvpOpen: true,
      events: [{ name: 'Ceremony', venue: 'St. Mary <Chapel>' }],
      story: [{ title: 'How we met', images: [{ url: '/images/us.webp', alt: 'Ana and Ben' }] }],
      party: [
        {
          title: 'The Bridesmaids',
          members: [{ name: 'Ivy', role: 'Maid of Honor', photo: { url: '/images/us.webp' } }],
        },
      ],
      entourage: [{ title: 'Sponsors', members: [{ name: 'Mr. X' }, { name: 'Mrs. Y' }] }],
    });
  });

  it('never exposes invitation data', async () => {
    await createWeddingFixture(db);
    const res = await request(app).get('/api/public/weddings/ana-ben');
    expect(JSON.stringify(res.body)).not.toMatch(/AAAA-2222|Cruz/);
  });

  it.each(['DRAFT', 'ARCHIVED'] as const)('hides %s weddings', async (status) => {
    await createWeddingFixture(db, { status });
    expect((await request(app).get('/api/public/weddings/ana-ben')).status).toBe(404);
  });

  it('lets signed-in staff preview a draft, but not couples or guests', async () => {
    await createWeddingFixture(db, { status: 'DRAFT' });
    const { agent: staff } = await signedInAgent(app, db, {
      email: 's@agency.test',
      role: 'STAFF',
    });
    const preview = await staff.get('/api/public/weddings/ana-ben');
    expect(preview.status).toBe(200);
    expect(preview.headers['cache-control']).toBe('private, no-store');

    const { agent: client } = await signedInAgent(app, db, { email: 'c@x.test', role: 'CLIENT' });
    expect((await client.get('/api/public/weddings/ana-ben')).status).toBe(404);
  });

  it('404s for an unknown slug', async () => {
    expect((await request(app).get('/api/public/weddings/nope')).status).toBe(404);
  });
});

describe('POST /invitations/verify', () => {
  it('unlocks an invitation and sets an httpOnly cookie', async () => {
    await createWeddingFixture(db);
    const res = await request(app)
      .post('/api/public/weddings/ana-ben/invitations/verify')
      .send({ code: ' aaaa-2222 ' }); // normalised: trimmed + upper-cased
    expect(res.status).toBe(200);
    expect(res.body.householdName).toBe('The Cruz Family');
    expect(res.body.guests).toHaveLength(2);
    const cookie = String(res.headers['set-cookie']);
    expect(cookie).toMatch(/wedding_invite=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
  });

  it('rejects a malformed code with 400', async () => {
    await createWeddingFixture(db);
    const res = await request(app)
      .post('/api/public/weddings/ana-ben/invitations/verify')
      .send({ code: 'hello' });
    expect(res.status).toBe(400);
    expect(res.body.details[0].path).toBe('code');
  });

  it('gives the same 404 for unknown codes and codes from another wedding', async () => {
    await createWeddingFixture(db);
    await createWeddingFixture(db, { slug: 'other' });
    const unknown = await request(app)
      .post('/api/public/weddings/ana-ben/invitations/verify')
      .send({ code: 'ZZZZ-9999' });
    const foreign = await request(app)
      .post('/api/public/weddings/ana-ben/invitations/verify')
      .send({ code: 'BBBB-2222' });
    expect(unknown.status).toBe(404);
    expect(foreign.status).toBe(404);
    expect(foreign.body).toEqual(unknown.body);
  });

  it('rate-limits repeated attempts per IP', async () => {
    const limited = createTestContext({ INVITE_VERIFY_LIMIT: '3' });
    await createWeddingFixture(db);
    const attempt = () =>
      request(limited.app)
        .post('/api/public/weddings/ana-ben/invitations/verify')
        .send({ code: 'ZZZZ-9999' });
    for (let i = 0; i < 3; i++) expect((await attempt()).status).toBe(404);
    const blocked = await attempt();
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toMatch(/too many/i);
    await limited.db.$disconnect();
  });
});

describe('GET/DELETE /invitation', () => {
  it('returns null when no invitation has been unlocked', async () => {
    await createWeddingFixture(db);
    const res = await request(app).get('/api/public/weddings/ana-ben/invitation');
    expect(res.status).toBe(200);
    expect(res.body).toBeNull();
  });

  it('returns the invitation for a verified guest', async () => {
    await createWeddingFixture(db);
    const { agent } = await unlocked('AAAA-2222');
    const res = await agent.get('/api/public/weddings/ana-ben/invitation');
    expect(res.status).toBe(200);
    expect(res.body.householdName).toBe('The Cruz Family');
  });

  it('does not accept a cookie from one wedding on another', async () => {
    await createWeddingFixture(db);
    await createWeddingFixture(db, { slug: 'other' });
    const { agent } = await unlocked('AAAA-2222');
    expect((await agent.get('/api/public/weddings/other/invitation')).body).toBeNull();
    // ...and it can't be used to RSVP there either.
    const put = await agent
      .put('/api/public/weddings/other/rsvp')
      .send({ responses: [{ guestId: 'x', attending: false }] });
    expect(put.status).toBe(401);
  });

  it('rejects a forged cookie', async () => {
    await createWeddingFixture(db);
    const res = await request(app)
      .get('/api/public/weddings/ana-ben/invitation')
      .set('Cookie', 'wedding_invite=eyJmYWtlIjp0cnVlfQ.bm9wZQ');
    expect(res.body).toBeNull();
  });

  it('logs the guest out', async () => {
    await createWeddingFixture(db);
    const { agent } = await unlocked('AAAA-2222');
    expect((await agent.delete('/api/public/weddings/ana-ben/invitation')).status).toBe(204);
    expect((await agent.get('/api/public/weddings/ana-ben/invitation')).body).toBeNull();
  });
});

describe('PUT /rsvp', () => {
  it('requires the invite cookie', async () => {
    await createWeddingFixture(db);
    const res = await request(app)
      .put('/api/public/weddings/ana-ben/rsvp')
      .send({ responses: [{ guestId: 'x', attending: false }] });
    expect(res.status).toBe(401);
  });

  it('records a household RSVP, message and response time', async () => {
    const { couple } = await createWeddingFixture(db);
    const { agent, view } = await unlocked('AAAA-2222');

    const res = await agent.put('/api/public/weddings/ana-ben/rsvp').send({
      responses: [
        { guestId: guestId(view, 'Carlo Cruz'), attending: true, mealChoice: 'Beef' },
        // Declining clears meal/dietary details; blank strings count as empty.
        { guestId: guestId(view, 'Dina Cruz'), attending: false, mealChoice: '', dietaryNotes: '' },
      ],
      message: 'Congratulations!',
    });

    expect(res.status).toBe(200);
    const byName = Object.fromEntries(
      (res.body as InvitationViewDto).guests.map((g) => [g.name, g.rsvp]),
    );
    expect(byName['Carlo Cruz']).toMatchObject({ attending: true, mealChoice: 'Beef' });
    expect(byName['Dina Cruz']).toMatchObject({ attending: false, mealChoice: null });
    expect(res.body.respondedAt).not.toBeNull();

    const messages = await db.invitationMessage.findMany({ where: { invitationId: couple.id } });
    expect(messages.map((m) => m.body)).toEqual(['Congratulations!']);
  });

  it('lets a guest change their answer', async () => {
    await createWeddingFixture(db);
    const { agent, view } = await unlocked('AAAA-2222');
    const submit = (attending: boolean) =>
      agent.put('/api/public/weddings/ana-ben/rsvp').send({
        responses: view.guests.map((g) => ({
          guestId: g.id,
          attending,
          mealChoice: attending ? 'Fish' : undefined,
        })),
      });

    await submit(true);
    const res = await submit(false);
    expect(res.status).toBe(200);
    expect(res.body.guests.every((g: { rsvp: { attending: boolean } }) => !g.rsvp.attending)).toBe(
      true,
    );
    expect(await db.rsvp.count()).toBe(2);
  });

  it('requires an answer for every invited guest', async () => {
    await createWeddingFixture(db);
    const { agent, view } = await unlocked('AAAA-2222');
    const res = await agent.put('/api/public/weddings/ana-ben/rsvp').send({
      responses: [{ guestId: guestId(view, 'Carlo Cruz'), attending: false }],
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/every guest/);
  });

  it("refuses to answer for another invitation's guests", async () => {
    const { single } = await createWeddingFixture(db);
    const { agent, view } = await unlocked('AAAA-2222');
    const res = await agent.put('/api/public/weddings/ana-ben/rsvp').send({
      responses: [
        { guestId: guestId(view, 'Carlo Cruz'), attending: false },
        { guestId: single.guests[0]!.id, attending: false },
      ],
    });
    expect(res.status).toBe(400);
    expect(await db.rsvp.count()).toBe(0);
  });

  it('validates meal choices for attending guests', async () => {
    await createWeddingFixture(db);
    const { agent, view } = await unlocked('AAAA-2222');
    const send = (mealChoice?: string) =>
      agent.put('/api/public/weddings/ana-ben/rsvp').send({
        responses: view.guests.map((g) => ({ guestId: g.id, attending: true, mealChoice })),
      });
    expect((await send()).body.error).toMatch(/choose a meal/);
    expect((await send('Pizza')).body.error).toMatch(/not one of the meal options/);
  });

  it('skips meal validation when the wedding offers no meal options', async () => {
    await createWeddingFixture(db, { mealOptions: [] });
    const { agent, view } = await unlocked('AAAA-2222');
    const res = await agent.put('/api/public/weddings/ana-ben/rsvp').send({
      responses: view.guests.map((g) => ({ guestId: g.id, attending: true })),
    });
    expect(res.status).toBe(200);
  });

  it('adds, renames and removes a plus-one', async () => {
    await createWeddingFixture(db);
    const { agent, view } = await unlocked('AAAA-3333');
    const eli = { guestId: guestId(view, 'Eli Santos'), attending: true, mealChoice: 'Fish' };
    const put = (body: object) => agent.put('/api/public/weddings/ana-ben/rsvp').send(body);

    let res = await put({ responses: [eli], plusOne: { name: 'Fe Reyes', mealChoice: 'Beef' } });
    expect(res.status).toBe(200);
    expect(res.body.guests).toHaveLength(2);
    expect(res.body.guests[1]).toMatchObject({
      name: 'Fe Reyes',
      isPlusOne: true,
      rsvp: { attending: true, mealChoice: 'Beef' },
    });

    res = await put({ responses: [eli], plusOne: { name: 'Gabby Lim', mealChoice: 'Fish' } });
    expect(res.body.guests.map((g: { name: string }) => g.name)).toEqual([
      'Eli Santos',
      'Gabby Lim',
    ]);

    res = await put({ responses: [eli], plusOne: null });
    expect(res.body.guests).toHaveLength(1);
    expect(await db.guest.count({ where: { isPlusOne: true } })).toBe(0);
  });

  it('rejects a plus-one when the invitation does not allow one', async () => {
    await createWeddingFixture(db);
    const { agent, view } = await unlocked('AAAA-2222');
    const res = await agent.put('/api/public/weddings/ana-ben/rsvp').send({
      responses: view.guests.map((g) => ({ guestId: g.id, attending: true, mealChoice: 'Beef' })),
      plusOne: { name: 'Sneaky', mealChoice: 'Beef' },
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toMatch(/does not include a plus-one/);
  });

  it('rejects a plus-one when nobody invited is attending', async () => {
    await createWeddingFixture(db);
    const { agent, view } = await unlocked('AAAA-3333');
    const res = await agent.put('/api/public/weddings/ana-ben/rsvp').send({
      responses: [{ guestId: guestId(view, 'Eli Santos'), attending: false }],
      plusOne: { name: 'Fe Reyes', mealChoice: 'Beef' },
    });
    expect(res.status).toBe(400);
  });

  it('closes RSVPs after the deadline', async () => {
    await createWeddingFixture(db, { rsvpDeadline: new Date(Date.now() - 60_000) });
    const { agent, view } = await unlocked('AAAA-2222');
    expect(view.rsvpOpen).toBe(false);
    const res = await agent.put('/api/public/weddings/ana-ben/rsvp').send({
      responses: view.guests.map((g) => ({ guestId: g.id, attending: false })),
    });
    expect(res.status).toBe(403);
    expect(res.body.error).toMatch(/deadline/);
  });

  it('returns 400 for malformed JSON', async () => {
    await createWeddingFixture(db);
    const { agent } = await unlocked('AAAA-2222');
    const res = await agent
      .put('/api/public/weddings/ana-ben/rsvp')
      .set('Content-Type', 'application/json')
      .send('{"responses": [');
    expect(res.status).toBe(400);
  });
});

describe('SPA serving with link previews', () => {
  const distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-dist-'));
  fs.writeFileSync(
    path.join(distDir, 'index.html'),
    '<html><head><meta name="description" content="x" /><title>App</title></head><body></body></html>',
  );
  const spa = createTestContext({ WEB_DIST_DIR: distDir, PUBLIC_URL: 'https://example.com' });

  afterAll(async () => {
    await spa.db.$disconnect();
    fs.rmSync(distDir, { recursive: true, force: true });
  });

  it('injects escaped per-wedding meta tags', async () => {
    await createWeddingFixture(db);
    const res = await request(spa.app).get('/w/ana-ben');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>Ana &amp; Ben — Wedding</title>');
    expect(res.text).toContain(
      '<meta property="og:url" content="https://example.com/w/ana-ben" />',
    );
    expect(res.text).toContain('St. Mary &lt;Chapel&gt;');
    expect(res.text).not.toContain('<Chapel>');
  });

  it('gives invite links the same preview', async () => {
    await createWeddingFixture(db);
    const res = await request(spa.app).get('/w/ana-ben/rsvp?code=AAAA-2222');
    expect(res.status).toBe(200);
    expect(res.text).toContain('<title>Ana &amp; Ben — Wedding</title>');
  });

  it('serves the app shell with 404 for unknown weddings', async () => {
    const res = await request(spa.app).get('/w/missing');
    expect(res.status).toBe(404);
    expect(res.text).toContain('<title>App</title>');
  });

  it('falls back to the app shell for client routes but not for the API', async () => {
    expect((await request(spa.app).get('/admin/weddings')).status).toBe(200);
    const api = await request(spa.app).get('/api/unknown');
    expect(api.status).toBe(404);
    expect(api.body).toEqual({ error: 'Not found' });
  });
});

describe('runtime config and custom domains', () => {
  const distDir = fs.mkdtempSync(path.join(os.tmpdir(), 'web-dist-'));
  fs.writeFileSync(
    path.join(distDir, 'index.html'),
    '<html><head><meta name="description" content="x" /><title>App</title></head><body></body></html>',
  );
  const site = createTestContext({
    WEB_DIST_DIR: distDir,
    PUBLIC_URL: 'https://weddings.agency.test',
    AGENCY_NAME: 'Bloom & Co',
    SENTRY_DSN: 'https://abc@o1.ingest.sentry.io/1',
  });

  afterAll(async () => {
    await site.db.$disconnect();
    fs.rmSync(distDir, { recursive: true, force: true });
  });

  const config = (html: string) => {
    const match = /<meta name="app-config" content="([^"]*)"/.exec(html);
    return JSON.parse(match![1]!.replace(/&quot;/g, '"').replace(/&amp;/g, '&')) as Record<
      string,
      unknown
    >;
  };

  it('hands runtime settings to the browser and never caches HTML', async () => {
    const res = await request(site.app).get('/admin');
    expect(res.headers['cache-control']).toBe('no-cache');
    expect(config(res.text)).toEqual({
      agencyName: 'Bloom & Co',
      environment: 'test',
      sentryDsn: 'https://abc@o1.ingest.sentry.io/1',
      primaryUrl: 'https://weddings.agency.test',
    });
  });

  it('serves a couple’s own domain at its root', async () => {
    const { wedding } = await createWeddingFixture(db);
    await db.wedding.update({ where: { id: wedding.id }, data: { customDomain: 'anaandben.com' } });

    const home = await request(site.app).get('/').set('Host', 'anaandben.com');
    expect(home.status).toBe(200);
    expect(home.text).toContain('<title>Ana &amp; Ben — Wedding</title>');
    expect(home.text).toContain('<meta property="og:url" content="https://anaandben.com/" />');
    expect(config(home.text).siteSlug).toBe('ana-ben');

    const rsvp = await request(site.app).get('/rsvp?code=AAAA-2222').set('Host', 'anaandben.com');
    expect(config(rsvp.text).siteSlug).toBe('ana-ben');

    // Old /w/ links move to the custom domain's root; agency pages go to the main domain.
    const old = await request(site.app)
      .get('/w/ana-ben/rsvp?code=AAAA-2222')
      .set('Host', 'anaandben.com');
    expect(old.status).toBe(301);
    expect(old.headers.location).toBe('/rsvp?code=AAAA-2222');
    const admin = await request(site.app).get('/admin/weddings').set('Host', 'anaandben.com');
    expect(admin.status).toBe(302);
    expect(admin.headers.location).toBe('https://weddings.agency.test/admin/weddings');

    // The agency's own domain is unaffected.
    const main = await request(site.app).get('/').set('Host', 'weddings.agency.test');
    expect(config(main.text).siteSlug).toBeUndefined();
  });

  it('ignores unknown and archived domains', async () => {
    const { wedding } = await createWeddingFixture(db, { status: 'ARCHIVED' });
    await db.wedding.update({ where: { id: wedding.id }, data: { customDomain: 'over.com' } });
    for (const host of ['over.com', 'nobody.com']) {
      const res = await request(site.app).get('/').set('Host', host);
      expect(config(res.text).siteSlug).toBeUndefined();
    }
  });
});
