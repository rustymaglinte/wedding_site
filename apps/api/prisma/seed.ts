/**
 * Development/demo seed: an agency admin plus the "Angelina & Brad" demo site,
 * matching the design reference (staging: rustymaglinte.com/wedding1).
 *
 * Idempotent: re-running replaces the demo wedding. Refuses to run in production.
 * Run with: npm run db:seed -w @wedding/api
 */
import 'dotenv/config';
import { createPrisma } from '../src/lib/prisma';

if (process.env.NODE_ENV === 'production') {
  console.error('Refusing to seed demo data in production.');
  process.exit(1);
}

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) throw new Error('DATABASE_URL is not set');
const db = createPrisma(databaseUrl);

const SLUG = 'angelina-brad';
const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? 'admin@example.com';

/** Demo invite codes, fixed so they can be used in docs and manual testing. */
const DEMO_CODES = {
  carpio: 'ANGB-2345',
  dymon: 'BRAD-6789',
  friends: 'CTHD-2727',
} as const;

// The demo wedding is always on 31 December of the current year, 9:00 in Rome,
// so the demo never shows a date in the past (until New Year's Eve, at least).
const YEAR = new Date().getFullYear();
const CEREMONY_START = new Date(Date.UTC(YEAR, 11, 31, 8, 0)); // 09:00 CET = 08:00 UTC
const RSVP_DEADLINE = new Date(Date.UTC(YEAR, 11, 24, 22, 59)); // 24 Dec, 23:59 CET

async function main() {
  await db.user.upsert({
    where: { email: ADMIN_EMAIL },
    create: { email: ADMIN_EMAIL, name: 'Agency Admin', role: 'ADMIN' },
    update: { role: 'ADMIN' },
  });

  await db.wedding.deleteMany({ where: { slug: SLUG } });

  const wedding = await db.wedding.create({
    data: {
      slug: SLUG,
      partner1: 'Angelina',
      partner2: 'Brad',
      headline: 'Witness the union of',
      status: 'PUBLISHED',
      theme: { preset: 'ivory' },
      timezone: 'Europe/Rome',
      rsvpDeadline: RSVP_DEADLINE,
      mealOptions: ['Beef', 'Fish', 'Vegetarian'],
    },
  });

  const media = (url: string, alt: string, width: number, height: number) =>
    db.mediaAsset.create({ data: { weddingId: wedding.id, url, alt, width, height } });

  const hero = await media(
    '/images/weddingBG5.webp',
    'A white flower resting on soft ivory fabric',
    1600,
    1067,
  );
  const rose = await media('/images/weddingBG6.webp', 'A pale rose in soft focus', 1600, 1067);
  const couple1 = await media(
    '/images/couple1.webp',
    'Angelina and Brad in wedding attire, sitting close on a beach at night',
    1600,
    1067,
  );
  const couple2 = await media(
    '/images/couple2.webp',
    'Silhouette of the couple kissing by the water at sunset, a bicycle beside them',
    1600,
    1067,
  );
  const couple3 = await media(
    '/images/couple3.webp',
    'The couple embracing beneath a sprawling tree on a rocky shoreline',
    1600,
    1067,
  );
  const proposal = await media(
    '/images/beach-proposal.webp',
    'Brad on one knee proposing to Angelina on the beach at sunset',
    612,
    408,
  );

  await db.wedding.update({
    where: { id: wedding.id },
    data: { heroImageId: hero.id, entourageImageId: rose.id },
  });

  await db.event.create({
    data: {
      weddingId: wedding.id,
      name: 'Ceremony',
      startsAt: CEREMONY_START,
      venue: "St. Peter's Basilica",
      address: 'Piazza San Pietro, 00120 Vatican City',
      mapUrl: 'https://maps.google.com/?q=St.+Peter%27s+Basilica',
      sortOrder: 0,
    },
  });

  await db.storyBlock.create({
    data: {
      weddingId: wedding.id,
      title: 'Where it all began...',
      body:
        "It all began on June 2, 2020. I was my best friend Sophie's maid of honor and he was " +
        "Ben's best man. He just kept on eyeing me like food at the reception. Then he " +
        'eventually asked for my number afterwards. Everything else is history. 😁',
      sortOrder: 0,
      images: {
        create: [couple1, couple2, couple3].map((m, i) => ({ mediaId: m.id, sortOrder: i })),
      },
    },
  });
  await db.storyBlock.create({
    data: {
      weddingId: wedding.id,
      title: 'I said YES to forever!',
      body: '',
      sortOrder: 1,
      images: { create: { mediaId: proposal.id } },
    },
  });

  const party: [title: string, members: [name: string, role: string, photo: string][]][] = [
    [
      'The Bridesmaids',
      [
        ['Trixie Smith', 'Maid of Honor', 'woman4'],
        ['Jacky Zhang', 'Workmate', 'woman3'],
        ['Lily Baker', 'Cousin', 'woman2'],
        ['Sophie Swann', 'High school best friend', 'woman1'],
      ],
    ],
    [
      'The Groomsmen',
      [
        ['Lucas Sanders', 'Best Man', 'man1'],
        ['Fredd Chan', 'High school friend', 'man4'],
        ['Ben Swann', 'High school friend', 'man3'],
        ['Jake Hall', 'Childhood best friend', 'man2'],
      ],
    ],
  ];

  for (const [groupIndex, [title, members]] of party.entries()) {
    const group = await db.partyGroup.create({
      data: { weddingId: wedding.id, title, sortOrder: groupIndex },
    });
    for (const [i, [name, role, photo]] of members.entries()) {
      const asset = await media(`/images/${photo}.webp`, `Portrait of ${name}`, 1600, 1067);
      await db.partyMember.create({
        data: { groupId: group.id, name, role, photoId: asset.id, sortOrder: i },
      });
    }
  }

  const entourage: [title: string, names: string[]][] = [
    [
      'To Stand as Principal Witnesses to our Vows',
      ['Mr. Leonardo Carpio', 'Mrs. Kate Carpio', 'Mr. Will Blacksmith', 'Mrs. Jada Blacksmith'],
    ],
    [
      'To Assist us in our Needs',
      [
        'Mr. Matt Dymon',
        'Ms. Emily Blur',
        'Mr. Cris Fret',
        'Ms. Amanda Fried',
        'Mr. Robert Soapy, Jr.',
        'Ms. Zoe Albana',
      ],
    ],
    [
      'To Guide us in our Way Ahead',
      ['Jimmel Camel', 'Kate Islet', 'Stephen Albert', 'Scarlet Honson'],
    ],
    ['To Carry our Symbol of Love', ['Michael Jason']],
    ['To Carry our Symbol of Treasures', ['Celine Crayon']],
    ['To Carry our Symbol of Faith', ['Sylvester Talon']],
  ];

  for (const [index, [title, names]] of entourage.entries()) {
    await db.entourageGroup.create({
      data: {
        weddingId: wedding.id,
        title,
        sortOrder: index,
        members: { create: names.map((name, i) => ({ name, sortOrder: i })) },
      },
    });
  }

  const invitations = [
    {
      householdName: 'The Carpio Family',
      code: DEMO_CODES.carpio,
      guests: ['Leonardo Carpio', 'Kate Carpio'],
    },
    {
      householdName: 'Matt Dymon',
      code: DEMO_CODES.dymon,
      guests: ['Matt Dymon'],
      allowPlusOne: true,
    },
    {
      householdName: 'Emily Blur & Zoe Albana',
      code: DEMO_CODES.friends,
      guests: ['Emily Blur', 'Zoe Albana'],
    },
  ];

  for (const { guests, ...invitation } of invitations) {
    await db.invitation.create({
      data: {
        ...invitation,
        weddingId: wedding.id,
        guests: { create: guests.map((name) => ({ name })) },
      },
    });
  }

  console.log(`Seeded admin ${ADMIN_EMAIL} and wedding /w/${SLUG} (31 Dec ${YEAR})`);
  console.log(`Demo invite codes: ${Object.values(DEMO_CODES).join(', ')}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
