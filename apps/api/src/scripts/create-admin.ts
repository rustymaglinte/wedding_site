/**
 * Creates (or promotes) an agency admin. Use once after the first deploy:
 *
 *   npm run admin:create -w @wedding/api -- you@youragency.com "Your Name"
 *
 * On Railway: open the service's shell, or run it as a one-off command.
 * Then sign in at PUBLIC_URL/login with that email.
 */
import { loadEnv } from '../config/env';
import { createPrisma } from '../lib/prisma';
import { z } from 'zod';

export async function createAdmin(email: string, name?: string, env = loadEnv()) {
  const address = z.string().trim().toLowerCase().email().parse(email);
  const db = createPrisma(env.DATABASE_URL);
  try {
    const existing = await db.user.findUnique({ where: { email: address } });
    const user = await db.user.upsert({
      where: { email: address },
      create: { email: address, name: name?.trim() || null, role: 'ADMIN' },
      update: { role: 'ADMIN', ...(name?.trim() && { name: name.trim() }) },
    });
    return { user, created: !existing };
  } finally {
    await db.$disconnect();
  }
}

if (process.argv[1]?.endsWith('create-admin.js') || process.argv[1]?.endsWith('create-admin.ts')) {
  const [email, ...nameParts] = process.argv.slice(2);
  if (!email) {
    console.error('Usage: npm run admin:create -w @wedding/api -- <email> ["Full Name"]');
    process.exit(1);
  }
  createAdmin(email, nameParts.join(' '))
    .then(({ user, created }) => {
      console.log(
        `${created ? 'Created' : 'Promoted'} admin ${user.email}. Sign in at /login with this email.`,
      );
    })
    .catch((err: unknown) => {
      console.error('Failed:', err instanceof Error ? err.message : err);
      process.exit(1);
    });
}
