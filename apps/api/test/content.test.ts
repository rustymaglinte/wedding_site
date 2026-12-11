import fs from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import sharp from 'sharp';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { AdminMediaDto, WeddingContentDto } from '@wedding/shared';
import {
  TEST_UPLOAD_DIR,
  createTestContext,
  createWeddingFixture,
  resetDb,
  signedInAgent,
} from './helpers';

const { app, db } = createTestContext();
let staff: Awaited<ReturnType<typeof signedInAgent>>['agent'];

beforeEach(async () => {
  await resetDb(db);
  ({ agent: staff } = await signedInAgent(app, db, { email: 'staff@agency.test' }));
});
afterAll(async () => {
  await db.$disconnect();
  fs.rmSync(TEST_UPLOAD_DIR, { recursive: true, force: true });
});

/** A real JPEG with EXIF (incl. GPS-style data) and a 90° rotation flag. */
async function photo(width = 3000, height = 2000) {
  return sharp({ create: { width, height, channels: 3, background: '#a87' } })
    .jpeg()
    .withExif({
      IFD0: { Make: 'Phone' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '14/1 35/1 0/1' }, // IFD3 = GPS
    })
    .withMetadata({ orientation: 6 }) // "rotate 90°", as phones store portrait shots
    .toBuffer();
}

const C = (weddingId: string) => `/api/admin/weddings/${weddingId}`;

describe('photos', () => {
  it('uploads, resizes, rotates and strips metadata', async () => {
    const { wedding } = await createWeddingFixture(db);
    const original = await photo();
    expect((await sharp(original).metadata()).exif).toBeDefined(); // sanity: input has GPS data
    const res = await staff
      .post(`${C(wedding.id)}/media`)
      .attach('file', original, { filename: 'Beach_sunset-2024.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(201);
    const media = res.body as AdminMediaDto;
    // Rotated by EXIF orientation 6 (portrait), then fit within 2000px.
    expect([media.width, media.height]).toEqual([1333, 2000]);
    expect(media.alt).toBe('Beach sunset 2024');
    expect(media.url).toMatch(new RegExp(`^/uploads/weddings/${wedding.id}/[a-f0-9]{24}\\.webp$`));

    const file = path.join(TEST_UPLOAD_DIR, media.url.replace('/uploads/', ''));
    const meta = await sharp(fs.readFileSync(file)).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.exif).toBeUndefined(); // location and camera data removed

    // Served publicly with long-lived caching.
    const served = await request(app).get(media.url);
    expect(served.status).toBe(200);
    expect(served.headers['cache-control']).toContain('immutable');
  });

  it('rejects files that aren’t real images, and oversized ones', async () => {
    const { wedding } = await createWeddingFixture(db);
    const fake = await staff
      .post(`${C(wedding.id)}/media`)
      .attach('file', Buffer.from('<?php evil(); ?>'), {
        filename: 'x.jpg',
        contentType: 'image/jpeg',
      });
    expect(fake.status).toBe(400);
    expect(fake.body.error).toMatch(/isn’t a supported photo/);

    const pdf = await staff.post(`${C(wedding.id)}/media`).attach('file', Buffer.from('%PDF-1.4'), {
      filename: 'x.pdf',
      contentType: 'application/pdf',
    });
    expect(pdf.status).toBe(400);

    const huge = await staff
      .post(`${C(wedding.id)}/media`)
      .attach('file', Buffer.alloc(16 * 1024 * 1024), {
        filename: 'big.jpg',
        contentType: 'image/jpeg',
      });
    expect(huge.status).toBe(413);
    expect(await db.mediaAsset.count({ where: { storageKey: { not: null } } })).toBe(0);
  });

  it('is staff-only', async () => {
    const { wedding } = await createWeddingFixture(db);
    const { agent: couple, user } = await signedInAgent(app, db, {
      email: 'c@x.test',
      role: 'CLIENT',
    });
    await db.weddingMember.create({ data: { weddingId: wedding.id, userId: user.id } });
    const res = await couple
      .post(`${C(wedding.id)}/media`)
      .attach('file', await photo(10, 10), { filename: 'a.jpg', contentType: 'image/jpeg' });
    expect(res.status).toBe(403);
    expect((await request(app).get(`${C(wedding.id)}/media`)).status).toBe(401);
  });

  it('lists where photos are used, edits alt text, and deletes everywhere', async () => {
    const { wedding } = await createWeddingFixture(db); // fixture photo is used in story + party
    await staff
      .patch(C(wedding.id))
      .send({ heroImageId: (await db.mediaAsset.findFirstOrThrow()).id });

    const list = (await staff.get(`${C(wedding.id)}/media`)).body as AdminMediaDto[];
    expect(list[0]!.usedIn).toEqual(['Hero', 'Story: How we met', 'Bridal party: Ivy']);

    const alt = await staff
      .patch(`${C(wedding.id)}/media/${list[0]!.id}`)
      .send({ alt: 'Ana and Ben laughing' });
    expect(alt.body.alt).toBe('Ana and Ben laughing');

    expect((await staff.delete(`${C(wedding.id)}/media/${list[0]!.id}`)).status).toBe(204);
    const pub = (await request(app).get('/api/public/weddings/ana-ben')).body;
    expect(pub.heroImage).toBeNull();
    expect(pub.story[0].images).toEqual([]);
    expect(pub.party[0].members[0].photo).toBeNull();
  });

  it('deletes photo files when a wedding is deleted', async () => {
    const { wedding } = await createWeddingFixture(db);
    const { body: uploaded } = await staff
      .post(`${C(wedding.id)}/media`)
      .attach('file', await photo(40, 30), { filename: 'a.jpg', contentType: 'image/jpeg' });
    const file = path.join(
      TEST_UPLOAD_DIR,
      (uploaded as AdminMediaDto).url.replace('/uploads/', ''),
    );
    expect(fs.existsSync(file)).toBe(true);

    const { agent: admin } = await signedInAgent(app, db, {
      email: 'boss@agency.test',
      role: 'ADMIN',
    });
    expect((await admin.delete(C(wedding.id))).status).toBe(204);
    expect(fs.existsSync(file)).toBe(false);
  });

  it('refuses another wedding’s photos as hero or in content', async () => {
    const { wedding } = await createWeddingFixture(db);
    const { wedding: other } = await createWeddingFixture(db, { slug: 'other' });
    const foreign = await db.mediaAsset.findFirstOrThrow({ where: { weddingId: other.id } });

    expect((await staff.patch(C(wedding.id)).send({ heroImageId: foreign.id })).status).toBe(400);
    const story = await staff
      .put(`${C(wedding.id)}/content/story`)
      .send({ blocks: [{ title: 'Hi', body: '', imageIds: [foreign.id] }] });
    expect(story.status).toBe(400);
    expect(story.body.error).toMatch(/don’t belong/);
  });
});

describe('content sections', () => {
  it('saves events: edit, add, reorder, delete', async () => {
    const { wedding } = await createWeddingFixture(db);
    const { body: before } = (await staff.get(`${C(wedding.id)}/content`)) as {
      body: WeddingContentDto;
    };
    const ceremony = before.events[0]!;

    const res = await staff.put(`${C(wedding.id)}/content/events`).send({
      events: [
        {
          name: 'Reception',
          startsAt: '2030-06-01T10:00:00.000Z',
          endsAt: '2030-06-01T14:00:00.000Z',
          venue: 'Garden Hall',
          address: '',
          mapUrl: '',
        },
        { ...ceremony, venue: 'St. Mary Chapel' },
      ],
    });
    expect(res.status).toBe(200);
    const events = (res.body as WeddingContentDto).events;
    expect(events.map((e) => e.name)).toEqual(['Reception', 'Ceremony']);
    expect(events[1]).toMatchObject({ id: ceremony.id, venue: 'St. Mary Chapel' });
    expect(events[0]).toMatchObject({ address: null, mapUrl: null });

    // Public site follows the new order.
    const pub = (await request(app).get('/api/public/weddings/ana-ben')).body;
    expect(pub.events.map((e: { name: string }) => e.name)).toEqual(['Reception', 'Ceremony']);

    const emptied = await staff.put(`${C(wedding.id)}/content/events`).send({ events: [] });
    expect(emptied.body.events).toEqual([]);
  });

  it('validates events', async () => {
    const { wedding } = await createWeddingFixture(db);
    const res = await staff.put(`${C(wedding.id)}/content/events`).send({
      events: [
        {
          name: 'X',
          startsAt: '2030-06-01T10:00:00Z',
          endsAt: '2030-06-01T09:00:00Z',
          venue: 'Y',
          mapUrl: 'javascript:alert(1)',
        },
      ],
    });
    expect(res.status).toBe(400);
    expect(res.body.details.map((d: { path: string }) => d.path).sort()).toEqual([
      'events.0.endsAt',
      'events.0.mapUrl',
    ]);
  });

  it('saves story blocks with ordered photos', async () => {
    const { wedding } = await createWeddingFixture(db);
    const p1 = await db.mediaAsset.findFirstOrThrow({ where: { weddingId: wedding.id } });
    const p2 = await db.mediaAsset.create({ data: { weddingId: wedding.id, url: '/x.webp' } });
    const { body: before } = (await staff.get(`${C(wedding.id)}/content`)) as {
      body: WeddingContentDto;
    };

    const res = await staff.put(`${C(wedding.id)}/content/story`).send({
      blocks: [
        { id: before.story[0]!.id, title: 'How we met', body: 'Updated', imageIds: [p2.id, p1.id] },
        { title: 'The proposal', body: '', imageIds: [] },
      ],
    });
    expect(res.status).toBe(200);
    expect(res.body.story).toEqual([
      expect.objectContaining({
        id: before.story[0]!.id,
        body: 'Updated',
        imageIds: [p2.id, p1.id],
      }),
      expect.objectContaining({ title: 'The proposal', imageIds: [] }),
    ]);
  });

  it('saves the bridal party, keeping member ids and photos', async () => {
    const { wedding } = await createWeddingFixture(db);
    const { body: before } = (await staff.get(`${C(wedding.id)}/content`)) as {
      body: WeddingContentDto;
    };
    const bridesmaids = before.party[0]!;
    const ivy = bridesmaids.members[0]!;

    const res = await staff.put(`${C(wedding.id)}/content/party`).send({
      groups: [
        { title: 'The Groomsmen', members: [{ name: 'Sam', role: 'Best Man' }] },
        {
          id: bridesmaids.id,
          title: 'The Bridesmaids',
          members: [
            { name: 'Joy', role: '' },
            { ...ivy, bio: 'Childhood friend' },
          ],
        },
      ],
    });
    expect(res.status).toBe(200);
    const party = (res.body as WeddingContentDto).party;
    expect(party.map((g) => g.title)).toEqual(['The Groomsmen', 'The Bridesmaids']);
    expect(party[1]!.members).toEqual([
      expect.objectContaining({ name: 'Joy', role: null }),
      expect.objectContaining({ id: ivy.id, photoId: ivy.photoId, bio: 'Childhood friend' }),
    ]);
  });

  it('refuses member ids from another group or wedding', async () => {
    const { wedding } = await createWeddingFixture(db);
    const { wedding: other } = await createWeddingFixture(db, { slug: 'other' });
    const foreignMember = await db.partyMember.findFirstOrThrow({
      where: { group: { weddingId: other.id } },
    });
    const res = await staff.put(`${C(wedding.id)}/content/party`).send({
      groups: [{ title: 'Hijack', members: [{ id: foreignMember.id, name: 'X' }] }],
    });
    expect(res.status).toBe(400);
    expect(await db.partyMember.findUnique({ where: { id: foreignMember.id } })).not.toBeNull();
  });

  it('saves sponsors as name lists', async () => {
    const { wedding } = await createWeddingFixture(db);
    const res = await staff.put(`${C(wedding.id)}/content/entourage`).send({
      groups: [
        { title: 'Principal Sponsors', members: ['Mr. A', 'Mrs. B'] },
        { title: 'Ring Bearer', members: ['Leo'] },
      ],
    });
    expect(res.body.entourage).toEqual([
      expect.objectContaining({ title: 'Principal Sponsors', members: ['Mr. A', 'Mrs. B'] }),
      expect.objectContaining({ title: 'Ring Bearer', members: ['Leo'] }),
    ]);
    expect(await db.entourageGroup.count({ where: { weddingId: wedding.id } })).toBe(2);
  });

  it('only accepts known themes', async () => {
    const { wedding } = await createWeddingFixture(db);
    expect(
      (await staff.patch(C(wedding.id)).send({ theme: { preset: 'sage' } })).body.theme,
    ).toEqual({
      preset: 'sage',
    });
    expect((await staff.patch(C(wedding.id)).send({ theme: { preset: 'neon' } })).status).toBe(400);
    expect((await request(app).get('/api/public/weddings/ana-ben')).body.theme).toEqual({
      preset: 'sage',
    });
  });

  it('is staff-only and scoped to the wedding', async () => {
    const { wedding } = await createWeddingFixture(db);
    const { agent: couple, user } = await signedInAgent(app, db, {
      email: 'c@x.test',
      role: 'CLIENT',
    });
    await db.weddingMember.create({ data: { weddingId: wedding.id, userId: user.id } });
    expect((await couple.put(`${C(wedding.id)}/content/events`).send({ events: [] })).status).toBe(
      403,
    );
    expect((await staff.put(`${C('nope')}/content/events`).send({ events: [] })).status).toBe(404);
    expect((await staff.put(`${C('nope')}/content/party`).send({ groups: [] })).status).toBe(404);
  });
});
