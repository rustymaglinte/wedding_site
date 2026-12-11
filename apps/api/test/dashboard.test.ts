import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InvitationViewDto, MeDto } from '@wedding/shared';
import { createTestContext, createWeddingFixture, resetDb, signedInAgent } from './helpers';

const { app, db, mailer } = createTestContext();

beforeEach(async () => {
  await resetDb(db);
  mailer.sent.length = 0;
});
afterAll(() => db.$disconnect());

/** A wedding with an OWNER (the couple) and a VIEWER (a parent), each signed in. */
async function setup() {
  const fixture = await createWeddingFixture(db, { mealOptions: ['Beef', 'Fish'] });
  const owner = await signedInAgent(app, db, { email: 'ana@couple.test', role: 'CLIENT' });
  const viewer = await signedInAgent(app, db, { email: 'mom@family.test', role: 'CLIENT' });
  await db.weddingMember.create({
    data: { weddingId: fixture.wedding.id, userId: owner.user.id, role: 'OWNER' },
  });
  await db.weddingMember.create({
    data: { weddingId: fixture.wedding.id, userId: viewer.user.id, role: 'VIEWER' },
  });
  return { ...fixture, owner: owner.agent, viewer: viewer.agent };
}

const I = (weddingId: string) => `/api/admin/weddings/${weddingId}/invitations`;

describe('couple permissions', () => {
  it('lets the couple (OWNER) add, import, edit guests and issue new codes', async () => {
    const { wedding, couple, owner } = await setup();
    const add = await owner.post(I(wedding.id)).send({ householdName: 'Lim', guests: ['Ken Lim'] });
    expect(add.status).toBe(201);
    const imported = await owner
      .post(`${I(wedding.id)}/import`)
      .send({ rows: [{ householdName: 'Go', guests: ['Ty Go'] }] });
    expect(imported.status).toBe(201);
    expect(
      (await owner.patch(`${I(wedding.id)}/${couple.id}`).send({ householdName: 'Cruz' })).status,
    ).toBe(200);
    expect((await owner.post(`${I(wedding.id)}/${couple.id}/regenerate-code`)).status).toBe(200);
    expect((await owner.get(`${I(wedding.id)}.csv`)).status).toBe(200);
  });

  it('keeps deleting invitations and site content with the agency', async () => {
    const { wedding, couple, owner } = await setup();
    expect((await owner.delete(`${I(wedding.id)}/${couple.id}`)).status).toBe(403);
    expect(
      (await owner.patch(`/api/admin/weddings/${wedding.id}`).send({ headline: 'x' })).status,
    ).toBe(403);
    expect(
      (await owner.put(`/api/admin/weddings/${wedding.id}/content/events`).send({ events: [] }))
        .status,
    ).toBe(403);
    expect((await owner.get(`/api/admin/weddings/${wedding.id}/members`)).status).toBe(403);
  });

  it('makes VIEWERs read-only', async () => {
    const { wedding, couple, viewer } = await setup();
    expect((await viewer.get(I(wedding.id))).status).toBe(200);
    expect((await viewer.get(`${I(wedding.id)}.csv`)).status).toBe(200);
    const add = await viewer.post(I(wedding.id)).send({ householdName: 'X', guests: ['X'] });
    expect(add.status).toBe(403);
    expect(add.body.error).toMatch(/Only the couple/);
    expect(
      (await viewer.patch(`${I(wedding.id)}/${couple.id}`).send({ householdName: 'Y' })).status,
    ).toBe(403);
    expect((await viewer.post(`${I(wedding.id)}/${couple.id}/regenerate-code`)).status).toBe(403);
  });

  it('never reaches another couple’s wedding', async () => {
    const { owner } = await setup();
    const { wedding: other, couple: otherCouple } = await createWeddingFixture(db, {
      slug: 'other',
    });
    expect((await owner.get(I(other.id))).status).toBe(403);
    expect((await owner.post(I(other.id)).send({ householdName: 'X', guests: ['X'] })).status).toBe(
      403,
    );
    expect(
      (await owner.patch(`${I(other.id)}/${otherCouple.id}`).send({ householdName: 'X' })).status,
    ).toBe(403);
  });
});

describe('RSVP email notifications', () => {
  /** A guest unlocks AAAA-2222 (Carlo & Dina Cruz) and replies. */
  async function guestReplies(body: (view: InvitationViewDto) => object) {
    const guest = request.agent(app);
    const { body: view } = await guest
      .post('/api/public/weddings/ana-ben/invitations/verify')
      .send({ code: 'AAAA-2222' });
    const res = await guest.put('/api/public/weddings/ana-ben/rsvp').send(body(view));
    expect(res.status).toBe(200);
  }
  const reply = (attending: boolean, message?: string) => (view: InvitationViewDto) => ({
    responses: view.guests.map((g, i) => ({
      guestId: g.id,
      attending: attending && i === 0,
      mealChoice: attending && i === 0 ? 'Fish' : undefined,
      dietaryNotes: attending && i === 0 ? '<b>nuts</b>' : undefined,
    })),
    message,
  });

  it('emails each member who wants updates, with the answers and a dashboard link', async () => {
    await setup();
    await guestReplies(reply(true, 'See you there! <script>x</script>'));

    await vi.waitFor(() => expect(mailer.sent).toHaveLength(2));
    expect(mailer.sent.map((m) => m.to).sort()).toEqual(['ana@couple.test', 'mom@family.test']);
    const mail = mailer.sent[0]!;
    expect(mail.subject).toBe('New RSVP: The Cruz Family');
    expect(mail.text).toContain('Carlo Cruz: attending (Fish · dietary: <b>nuts</b>)');
    expect(mail.text).toContain('Dina Cruz: not attending');
    expect(mail.text).toContain('“See you there! <script>x</script>”');
    expect(mail.text).toContain('So far: 1 attending, 1 not attending, 1 awaiting a reply.');
    expect(mail.text).toMatch(/See all replies: http:\/\/127\.0\.0\.1:\d+\/dashboard\/\w+/);
    // Guest-entered text is escaped in the HTML version.
    expect(mail.html).toContain('&#60;script&#62;');
    expect(mail.html).not.toContain('<script>');
  });

  it('says when a household changes its reply', async () => {
    await setup();
    await guestReplies(reply(true));
    await vi.waitFor(() => expect(mailer.sent).toHaveLength(2));
    mailer.sent.length = 0;
    await guestReplies(reply(false));
    await vi.waitFor(() => expect(mailer.sent).toHaveLength(2));
    expect(mailer.sent[0]!.subject).toBe('Updated RSVP: The Cruz Family');
    expect(mailer.sent[0]!.text).toContain('The Cruz Family changed their reply');
  });

  it('respects each member’s preference', async () => {
    const { wedding, viewer } = await setup();
    const res = await viewer
      .patch(`/api/admin/weddings/${wedding.id}/membership`)
      .send({ notifyOnRsvp: false });
    expect(res.body).toEqual({ notifyOnRsvp: false });
    const me = (await viewer.get('/api/admin/me')).body as MeDto;
    expect(me.weddings[0]).toMatchObject({ notifyOnRsvp: false, role: 'VIEWER' });

    await guestReplies(reply(true));
    await vi.waitFor(() => expect(mailer.sent).toHaveLength(1));
    expect(mailer.sent[0]!.to).toBe('ana@couple.test');
  });

  it('only members can change their preference', async () => {
    const { wedding } = await createWeddingFixture(db);
    const { agent: stranger } = await signedInAgent(app, db, { email: 'x@y.test', role: 'CLIENT' });
    const res = await stranger
      .patch(`/api/admin/weddings/${wedding.id}/membership`)
      .send({ notifyOnRsvp: false });
    expect(res.status).toBe(404);
  });

  it('still records the RSVP if email delivery fails', async () => {
    await setup();
    const failing = createTestContext();
    vi.spyOn(failing.mailer, 'send').mockRejectedValue(new Error('SMTP down'));
    const guest = request.agent(failing.app);
    const { body: view } = await guest
      .post('/api/public/weddings/ana-ben/invitations/verify')
      .send({ code: 'AAAA-2222' });
    const res = await guest.put('/api/public/weddings/ana-ben/rsvp').send(reply(false)(view));
    expect(res.status).toBe(200);
    expect(await db.rsvp.count()).toBe(2);
    await vi.waitFor(() => expect(failing.mailer.send).toHaveBeenCalled());
    await failing.db.$disconnect();
  });

  it('sends nothing when nobody has dashboard access', async () => {
    await createWeddingFixture(db);
    await guestReplies(reply(true));
    await new Promise((r) => setTimeout(r, 200));
    expect(mailer.sent).toHaveLength(0);
  });
});
