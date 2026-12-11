import type { ExpressAuthConfig } from '@auth/express';
import Google from '@auth/express/providers/google';
import Nodemailer from '@auth/express/providers/nodemailer';
import { PrismaAdapter } from '@auth/prisma-adapter';
import type { Env } from '../../config/env';
import type { UserRole } from '../../generated/prisma/client';
import { signInEmail, type Mailer } from '../../lib/mailer';
import type { Db } from '../../lib/prisma';

export const AUTH_BASE_PATH = '/auth';

/** Where the SPA shows "check your email". */
const CHECK_EMAIL_URL = '/login/check-email';

/**
 * The exact redirect Auth.js returns after emailing a link. Unknown emails get the
 * same one (see signIn), so responses are indistinguishable.
 */
const VERIFY_REQUEST_URL = `${AUTH_BASE_PATH}/verify-request?provider=nodemailer&type=email`;

export interface SessionUser {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
}

/**
 * Auth.js configuration.
 *
 * Sign-up is closed: only people the agency has added (staff, or couples given
 * access to a wedding) can sign in. Unknown emails get the same "check your
 * email" response as known ones, so the form can't be used to discover who has
 * an account, but no link is ever sent to them.
 */
export function createAuthConfig({
  env,
  db,
  mailer,
}: {
  env: Env;
  db: Db;
  mailer: Mailer;
}): ExpressAuthConfig {
  const providers: ExpressAuthConfig['providers'] = [
    Nodemailer({
      // Required by the provider's type; actual delivery goes through our Mailer.
      server: env.EMAIL_SERVER ?? 'smtp://localhost:25',
      from: env.EMAIL_FROM ?? `${env.AGENCY_NAME} <no-reply@localhost>`,
      maxAge: 24 * 60 * 60,
      async sendVerificationRequest({ identifier, url }) {
        await mailer.send({ to: identifier, ...signInEmail(url, env.AGENCY_NAME) });
      },
    }),
  ];

  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    providers.push(
      Google({
        clientId: env.GOOGLE_CLIENT_ID,
        clientSecret: env.GOOGLE_CLIENT_SECRET,
        // Staff/couples are pre-created by email; Google verifies email ownership,
        // so linking the Google account to that existing user is safe.
        allowDangerousEmailAccountLinking: true,
      }),
    );
  }

  return {
    basePath: AUTH_BASE_PATH,
    secret: env.AUTH_SECRET,
    trustHost: true, // behind Railway/Render's proxy and Vite's dev proxy
    useSecureCookies: env.NODE_ENV === 'production',
    // The adapter's types target the stock @prisma/client; ours is generated to a
    // custom path with identical model APIs.
    adapter: PrismaAdapter(db as unknown as Parameters<typeof PrismaAdapter>[0]),
    session: { strategy: 'database', maxAge: 30 * 24 * 60 * 60, updateAge: 24 * 60 * 60 },
    providers,
    pages: { signIn: '/login', verifyRequest: CHECK_EMAIL_URL, error: '/login' },
    callbacks: {
      async signIn({ user, account, email }) {
        const address = user.email?.toLowerCase();
        const known = address
          ? await db.user.findUnique({ where: { email: address }, select: { id: true } })
          : null;
        if (known) return true;
        // Unknown email: pretend we sent a link (no account enumeration).
        if (account?.type === 'email' && email?.verificationRequest) return VERIFY_REQUEST_URL;
        return false; // e.g. Google account with no matching user → AccessDenied
      },
      async session({ session, user }) {
        const { role, id } = user as typeof user & { role: UserRole };
        return { ...session, user: { ...session.user, id, role } };
      },
    },
  };
}
