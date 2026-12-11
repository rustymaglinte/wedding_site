import { randomBytes } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { createApp } from '../src/app';
import { loadEnv, type Env } from '../src/config/env';
import type { UserRole } from '../src/generated/prisma/client';
import { MemoryMailer } from '../src/lib/mailer';
import { createPrisma, type Db } from '../src/lib/prisma';

export const TEST_UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'wedding-uploads-'));

export function testEnv(overrides: Record<string, string> = {}): Env {
  return loadEnv({
    NODE_ENV: 'test',
    DATABASE_URL: process.env.DATABASE_URL,
    AUTH_SECRET: 'test-secret-that-is-at-least-32-characters-long',
    // High by default so the suite isn't throttled; the rate-limit test overrides it.
    INVITE_VERIFY_LIMIT: '1000',
    // Uploads go to a throwaway temp folder, never the repo.
    UPLOAD_DIR: TEST_UPLOAD_DIR,
    ...overrides,
  });
}

export function createTestContext(overrides: Record<string, string> = {}) {
  const env = testEnv(overrides);
  const db = createPrisma(env.DATABASE_URL);
  const mailer = new MemoryMailer();
  const app = createApp({ env, db, mailer });
  return { env, db, app, mailer };
}

/** Auth.js database-session cookie name over plain HTTP (tests aren't HTTPS). */
export const SESSION_COOKIE = 'authjs.session-token';

/**
 * Creates a user (if needed) and a session for them, returning a supertest agent
 * that sends the session cookie. Fast path for tests that aren't about sign-in itself.
 */
export async function signedInAgent(
  app: Parameters<typeof request.agent>[0],
  db: Db,
  { email, role = 'STAFF' }: { email: string; role?: UserRole },
) {
  const user = await db.user.upsert({
    where: { email },
    create: { email, role },
    update: { role },
  });
  const sessionToken = randomBytes(32).toString('hex');
  await db.session.create({
    data: { sessionToken, userId: user.id, expires: new Date(Date.now() + 86_400_000) },
  });
  const agent = request.agent(app);
  agent.set('Cookie', `${SESSION_COOKIE}=${sessionToken}`);
  return { agent, user };
}

/** Empties every application table (fast, keeps the schema and migrations). */
export async function resetDb(db: Db) {
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"public"."${t.tablename}"`).join(', ');
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

interface FixtureOptions {
  slug?: string;
  status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  rsvpDeadline?: Date | null;
  mealOptions?: string[];
}

/** A published wedding with two invitations: a couple (no plus-one) and a single (plus-one allowed). */
export async function createWeddingFixture(db: Db, opts: FixtureOptions = {}) {
  const slug = opts.slug ?? 'ana-ben';
  const prefix = slug === 'ana-ben' ? 'AAAA' : 'BBBB';
  const wedding = await db.wedding.create({
    data: {
      slug,
      partner1: 'Ana',
      partner2: 'Ben',
      status: opts.status ?? 'PUBLISHED',
      rsvpDeadline: opts.rsvpDeadline === undefined ? null : opts.rsvpDeadline,
      mealOptions: opts.mealOptions ?? ['Beef', 'Fish'],
      events: {
        create: {
          name: 'Ceremony',
          startsAt: new Date('2030-06-01T08:00:00Z'),
          venue: 'St. Mary <Chapel>',
        },
      },
      entourageGroups: {
        create: { title: 'Sponsors', members: { create: [{ name: 'Mr. X' }, { name: 'Mrs. Y' }] } },
      },
    },
  });

  const photo = await db.mediaAsset.create({
    data: {
      weddingId: wedding.id,
      url: '/images/us.webp',
      alt: 'Ana and Ben',
      width: 800,
      height: 600,
    },
  });
  await db.storyBlock.create({
    data: {
      weddingId: wedding.id,
      title: 'How we met',
      body: 'At a friend’s wedding.',
      images: { create: { mediaId: photo.id } },
    },
  });
  await db.partyGroup.create({
    data: {
      weddingId: wedding.id,
      title: 'The Bridesmaids',
      members: { create: { name: 'Ivy', role: 'Maid of Honor', photoId: photo.id } },
    },
  });

  const couple = await db.invitation.create({
    data: {
      weddingId: wedding.id,
      householdName: 'The Cruz Family',
      code: `${prefix}-2222`,
      guests: { create: [{ name: 'Carlo Cruz' }, { name: 'Dina Cruz' }] },
    },
    include: { guests: { orderBy: { createdAt: 'asc' } } },
  });

  const single = await db.invitation.create({
    data: {
      weddingId: wedding.id,
      householdName: 'Eli Santos',
      code: `${prefix}-3333`,
      allowPlusOne: true,
      guests: { create: [{ name: 'Eli Santos' }] },
    },
    include: { guests: true },
  });

  return { wedding, couple, single };
}
