import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import {
  INVITE_CODE_PATTERN,
  type AdminInvitationDto,
  type InvitationListDto,
} from '@wedding/shared';
import { createTestContext, createWeddingFixture, resetDb, signedInAgent } from './helpers';

const { app, db } = createTestContext();

let staff: Awaited<ReturnType<typeof signedInAgent>>['agent'];

beforeEach(async () => {
  await resetDb(db);
  ({ agent: staff } = await signedInAgent(app, db, { email: 'staff@agency.test', role: 'STAFF' }));
});
afterAll(() => db.$disconnect());

describe('weddings', () => {
  it('creates a draft wedding and lists it with stats', async () => {
    const res = await staff
      .post('/api/admin/weddings')
      .send({ slug: ' Mia-and-Leo ', partner1: 'Mia', partner2: 'Leo', timezone: 'Asia/Manila' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      slug: 'mia-and-leo',
      status: 'DRAFT',
      theme: { preset: 'ivory' },
    });

    const list = await staff.get('/api/admin/weddings');
    expect(list.body).toEqual([
      expect.objectContaining({
        slug: 'mia-and-leo',
        stats: { invitations: 0, guests: 0, responded: 0, attending: 0, declined: 0, pending: 0 },
      }),
    ]);
    // Drafts aren't public yet.
    expect((await request(app).get('/api/public/weddings/mia-and-leo')).status).toBe(404);
  });

  it('validates slugs and timezones, and keeps slugs unique', async () => {
    const bad = await staff
      .post('/api/admin/weddings')
      .send({ slug: 'Bad Slug!', partner1: 'A', partner2: 'B', timezone: 'Mars/Base' });
    expect(bad.status).toBe(400);
    expect(bad.body.details.map((d: { path: string }) => d.path).sort()).toEqual([
      'slug',
      'timezone',
    ]);

    await staff.post('/api/admin/weddings').send({ slug: 'taken', partner1: 'A', partner2: 'B' });
    const dup = await staff
      .post('/api/admin/weddings')
      .send({ slug: 'taken', partner1: 'C', partner2: 'D' });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toMatch(/already used/);
  });

  it('updates details and publishes', async () => {
    const { body: wedding } = await staff
      .post('/api/admin/weddings')
      .send({ slug: 'mia-leo', partner1: 'Mia', partner2: 'Leo' });
    const res = await staff.patch(`/api/admin/weddings/${wedding.id}`).send({
      status: 'PUBLISHED',
      headline: 'Together with their families',
      rsvpDeadline: '2030-05-01T15:59:00.000Z',
      mealOptions: ['Chicken', 'Vegetarian'],
    });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'PUBLISHED',
      rsvpDeadline: '2030-05-01T15:59:00.000Z',
      mealOptions: ['Chicken', 'Vegetarian'],
    });
    expect((await request(app).get('/api/public/weddings/mia-leo')).status).toBe(200);

    const cleared = await staff
      .patch(`/api/admin/weddings/${wedding.id}`)
      .send({ rsvpDeadline: null });
    expect(cleared.body.rsvpDeadline).toBeNull();
  });

  it('404s for unknown weddings', async () => {
    expect((await staff.get('/api/admin/weddings/nope')).status).toBe(404);
    expect((await staff.patch('/api/admin/weddings/nope').send({ headline: 'x' })).status).toBe(
      404,
    );
  });
});

describe('invitations', () => {
  const base = (weddingId: string) => `/api/admin/weddings/${weddingId}/invitations`;

  it('creates an invitation with a generated code that guests can use', async () => {
    const { wedding } = await createWeddingFixture(db);
    const res = await staff.post(base(wedding.id)).send({
      householdName: 'The Reyes Family',
      guests: ['Jose Reyes', 'Ana Reyes'],
      allowPlusOne: false,
      email: 'Reyes@Example.com',
    });
    expect(res.status).toBe(201);
    const invitation = res.body as AdminInvitationDto;
    expect(invitation.code).toMatch(INVITE_CODE_PATTERN);
    expect(invitation).toMatchObject({ email: 'reyes@example.com', status: 'pending' });
    expect(invitation.guests.map((g) => g.name)).toEqual(['Jose Reyes', 'Ana Reyes']);

    const verify = await request(app)
      .post('/api/public/weddings/ana-ben/invitations/verify')
      .send({ code: invitation.code });
    expect(verify.status).toBe(200);
    expect(verify.body.householdName).toBe('The Reyes Family');
  });

  it('accepts a pre-printed code but refuses duplicates', async () => {
    const { wedding } = await createWeddingFixture(db);
    const res = await staff
      .post(base(wedding.id))
      .send({ householdName: 'Kim', guests: ['Kim'], code: 'kymm-2345' });
    expect(res.body.code).toBe('KYMM-2345');
    const dup = await staff
      .post(base(wedding.id))
      .send({ householdName: 'Other', guests: ['Other'], code: 'KYMM-2345' });
    expect(dup.status).toBe(409);
  });

  it('imports a guest list all-or-nothing', async () => {
    const { wedding } = await createWeddingFixture(db); // already has AAAA-2222 and AAAA-3333
    const before = await db.invitation.count();

    const ok = await staff.post(`${base(wedding.id)}/import`).send({
      rows: [
        { householdName: 'Cruz', guests: ['Leo Cruz', 'Mae Cruz'] },
        { householdName: 'Tan', guests: ['Bea Tan'], allowPlusOne: true, email: '' },
      ],
    });
    expect(ok.status).toBe(201);
    expect(ok.body.created).toBe(2);
    expect(await db.invitation.count()).toBe(before + 2);

    // One bad row (code already used) → nothing from this batch is saved.
    const bad = await staff.post(`${base(wedding.id)}/import`).send({
      rows: [
        { householdName: 'Lim', guests: ['Ken Lim'] },
        { householdName: 'Go', guests: ['Ty Go'], code: 'AAAA-2222' },
      ],
    });
    expect(bad.status).toBe(409);
    expect(bad.body.error).toMatch(/Row 2 \(Go\)/);
    expect(await db.invitation.count()).toBe(before + 2);

    const dupInBatch = await staff.post(`${base(wedding.id)}/import`).send({
      rows: [
        { householdName: 'X', guests: ['X'], code: 'XXXX-2345' },
        { householdName: 'Y', guests: ['Y'], code: 'XXXX-2345' },
      ],
    });
    expect(dupInBatch.status).toBe(400);
  });

  it('edits guests without losing existing answers', async () => {
    const { wedding, couple } = await createWeddingFixture(db);
    const [carlo, dina] = couple.guests;
    await db.rsvp.create({ data: { guestId: carlo!.id, attending: true, mealChoice: 'Beef' } });

    const res = await staff.patch(`${base(wedding.id)}/${couple.id}`).send({
      householdName: 'The Cruz-Santos Family',
      guests: [{ id: carlo!.id, name: 'Carlo J. Cruz' }, { name: 'Baby Cruz' }], // Dina removed
    });
    expect(res.status).toBe(200);
    const guests = (res.body as AdminInvitationDto).guests;
    expect(guests.map((g) => g.name)).toEqual(['Carlo J. Cruz', 'Baby Cruz']);
    expect(guests[0]!.rsvp).toMatchObject({ attending: true, mealChoice: 'Beef' });
    expect(await db.guest.findUnique({ where: { id: dina!.id } })).toBeNull();
  });

  it('refuses guest ids from another invitation', async () => {
    const { wedding, couple, single } = await createWeddingFixture(db);
    const res = await staff
      .patch(`${base(wedding.id)}/${couple.id}`)
      .send({ guests: [{ id: single.guests[0]!.id, name: 'Hijack' }] });
    expect(res.status).toBe(400);
  });

  it('removes an existing plus-one when plus-ones are turned off', async () => {
    const { wedding, single } = await createWeddingFixture(db);
    await db.guest.create({ data: { invitationId: single.id, name: 'Date', isPlusOne: true } });
    const res = await staff.patch(`${base(wedding.id)}/${single.id}`).send({ allowPlusOne: false });
    expect(res.body.guests.map((g: { name: string }) => g.name)).toEqual(['Eli Santos']);
  });

  it('regenerates a code; the old one stops working', async () => {
    const { wedding, couple } = await createWeddingFixture(db);
    const res = await staff.post(`${base(wedding.id)}/${couple.id}/regenerate-code`);
    expect(res.body.code).not.toBe('AAAA-2222');
    expect(res.body.code).toMatch(INVITE_CODE_PATTERN);
    const old = await request(app)
      .post('/api/public/weddings/ana-ben/invitations/verify')
      .send({ code: 'AAAA-2222' });
    expect(old.status).toBe(404);
  });

  it('summarises replies, statuses and meals', async () => {
    const { wedding, couple, single } = await createWeddingFixture(db);
    const [carlo, dina] = couple.guests;
    await db.rsvp.create({ data: { guestId: carlo!.id, attending: true, mealChoice: 'Beef' } });
    await db.rsvp.create({ data: { guestId: dina!.id, attending: false } });

    const { body } = (await staff.get(base(wedding.id))) as { body: InvitationListDto };
    expect(body.stats).toEqual({
      invitations: 2,
      guests: 3,
      responded: 1,
      attending: 1,
      declined: 1,
      pending: 1,
    });
    expect(body.meals).toEqual({ Beef: 1 });
    const status = Object.fromEntries(body.invitations.map((i) => [i.id, i.status]));
    expect(status).toEqual({ [couple.id]: 'partial', [single.id]: 'pending' });
  });

  it('keeps invitations scoped to their wedding', async () => {
    const { couple } = await createWeddingFixture(db);
    const { wedding: other } = await createWeddingFixture(db, { slug: 'other' });
    expect(
      (await staff.patch(`${base(other.id)}/${couple.id}`).send({ householdName: 'x' })).status,
    ).toBe(404);
    expect((await staff.delete(`${base(other.id)}/${couple.id}`)).status).toBe(404);
    expect(await db.invitation.findUnique({ where: { id: couple.id } })).not.toBeNull();
  });

  it('exports a CSV with codes, links and answers (formula-safe)', async () => {
    const { wedding, couple } = await createWeddingFixture(db);
    await db.rsvp.create({
      data: {
        guestId: couple.guests[0]!.id,
        attending: true,
        mealChoice: 'Fish',
        dietaryNotes: 'nuts',
      },
    });
    await db.invitationMessage.create({
      data: { invitationId: couple.id, body: '=HYPERLINK("x")' },
    });

    const res = await staff.get(`${base(wedding.id)}.csv`);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(
      /attachment; filename="?guest-list-\d{4}-\d{2}-\d{2}\.csv/,
    );
    const lines = res.text
      .replace(/^\uFEFF/, '')
      .trim()
      .split('\r\n');
    expect(lines[0]).toBe(
      'household,guests,plus_one_allowed,email,code,invite_link,status,attending,not_attending,meals,dietary_notes,messages',
    );
    const cruz = lines.find((l) => l.startsWith('The Cruz Family'))!;
    expect(cruz).toContain('AAAA-2222');
    expect(cruz).toMatch(/http:\/\/127\.0\.0\.1:\d+\/w\/ana-ben\/rsvp\?code=AAAA-2222/);
    expect(cruz).toContain('Carlo Cruz: Fish');
    expect(cruz).toContain(`"'=HYPERLINK(""x"")"`); // neutralised formula
  });
});

describe('couple access', () => {
  it('adds a couple as a CLIENT who can then see only their wedding', async () => {
    const { wedding } = await createWeddingFixture(db);
    await createWeddingFixture(db, { slug: 'other' });

    const res = await staff
      .post(`/api/admin/weddings/${wedding.id}/members`)
      .send({ email: 'Ana@Couple.test', name: 'Ana' });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      role: 'OWNER',
      user: { email: 'ana@couple.test', lastSignInAt: null },
    });

    const user = await db.user.findUniqueOrThrow({ where: { email: 'ana@couple.test' } });
    expect(user.role).toBe('CLIENT');

    const { agent: couple } = await signedInAgent(app, db, {
      email: 'ana@couple.test',
      role: 'CLIENT',
    });
    const me = await couple.get('/api/admin/me');
    expect(me.body.weddings).toEqual([expect.objectContaining({ slug: 'ana-ben', role: 'OWNER' })]);

    const dup = await staff
      .post(`/api/admin/weddings/${wedding.id}/members`)
      .send({ email: 'ana@couple.test' });
    expect(dup.status).toBe(409);

    const members = await staff.get(`/api/admin/weddings/${wedding.id}/members`);
    expect(members.body[0].user.lastSignInAt).not.toBeNull();
    expect(
      (await staff.delete(`/api/admin/weddings/${wedding.id}/members/${res.body.id}`)).status,
    ).toBe(204);
    expect((await couple.get(`/api/admin/weddings/${wedding.id}`)).status).toBe(403);
  });
});

describe('agency team (admin only)', () => {
  it('adds staff, protects the last admin, and prevents self-lockout', async () => {
    const { agent: boss, user: bossUser } = await signedInAgent(app, db, {
      email: 'boss@agency.test',
      role: 'ADMIN',
    });

    const created = await boss
      .post('/api/admin/users')
      .send({ email: 'New@Agency.test', role: 'STAFF' });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({ email: 'new@agency.test', role: 'STAFF' });
    expect((await boss.post('/api/admin/users').send({ email: 'new@agency.test' })).status).toBe(
      409,
    );

    const selfDemote = await boss.patch(`/api/admin/users/${bossUser.id}`).send({ role: 'STAFF' });
    expect(selfDemote.status).toBe(400);
    expect((await boss.delete(`/api/admin/users/${bossUser.id}`)).status).toBe(400);

    // Promote the new person; with two admins, one may demote the other.
    await boss.patch(`/api/admin/users/${created.body.id}`).send({ role: 'ADMIN' });
    const { agent: second, user: secondUser } = await signedInAgent(app, db, {
      email: 'new@agency.test',
      role: 'ADMIN',
    });
    expect(
      (await second.patch(`/api/admin/users/${bossUser.id}`).send({ role: 'STAFF' })).status,
    ).toBe(200);
    // The remaining admin can't remove themselves, so there's always at least one.
    expect((await second.delete(`/api/admin/users/${secondUser.id}`)).status).toBe(400);
    expect(await db.user.count({ where: { role: 'ADMIN' } })).toBe(1);

    // Deleting a user removes their sessions too.
    expect((await second.delete(`/api/admin/users/${bossUser.id}`)).status).toBe(204);
    expect(await db.session.count({ where: { userId: bossUser.id } })).toBe(0);
  });
});

describe('custom domains', () => {
  it('saves a normalised domain, uses it in exported links, and keeps domains unique', async () => {
    const { wedding } = await createWeddingFixture(db);
    const { wedding: other } = await createWeddingFixture(db, { slug: 'other' });

    const res = await staff
      .patch(`/api/admin/weddings/${wedding.id}`)
      .send({ customDomain: 'https://AnaAndBen.com/' });
    expect(res.status).toBe(200);
    expect(res.body.customDomain).toBe('anaandben.com');

    const csv = await staff.get(`/api/admin/weddings/${wedding.id}/invitations.csv`);
    expect(csv.text).toContain('https://anaandben.com/rsvp?code=AAAA-2222');

    const dup = await staff
      .patch(`/api/admin/weddings/${other.id}`)
      .send({ customDomain: 'anaandben.com' });
    expect(dup.status).toBe(409);
    expect(
      (await staff.patch(`/api/admin/weddings/${wedding.id}`).send({ customDomain: 'nope' }))
        .status,
    ).toBe(400);

    const cleared = await staff
      .patch(`/api/admin/weddings/${wedding.id}`)
      .send({ customDomain: null });
    expect(cleared.body.customDomain).toBeNull();
  });

  it('refuses the agency’s own domain', async () => {
    const ctx = createTestContext({ PUBLIC_URL: 'https://weddings.agency.test' });
    const { agent } = await signedInAgent(ctx.app, ctx.db, { email: 'x@agency.test' });
    const { wedding } = await createWeddingFixture(ctx.db, { slug: 'own' });
    const res = await agent
      .patch(`/api/admin/weddings/${wedding.id}`)
      .send({ customDomain: 'weddings.agency.test' });
    expect(res.status).toBe(409);
    expect(res.body.error).toMatch(/agency’s own domain/);
    await ctx.db.$disconnect();
  });
});
