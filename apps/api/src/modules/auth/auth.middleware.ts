import { getSession, type ExpressAuthConfig } from '@auth/express';
import type { RequestHandler } from 'express';
import type { UserRole } from '../../generated/prisma/client';
import { forbidden, unauthorized } from '../../lib/errors';
import type { Db } from '../../lib/prisma';
import type { SessionUser } from './auth.config';

declare module 'express-serve-static-core' {
  interface Request {
    /** Set by `loadUser` when the request carries a valid session. */
    user?: SessionUser;
  }
}

/** Resolves the Auth.js session (if any) onto `req.user`. Never rejects the request. */
export function loadUser(authConfig: ExpressAuthConfig): RequestHandler {
  return async (req, _res, next) => {
    // Skip the session lookup unless an Auth.js session cookie is present
    // (also matches the __Secure- prefixed name used over HTTPS).
    if (!req.headers.cookie?.includes('authjs.session-token')) return next();
    const session = await getSession(req, authConfig);
    const user = session?.user as Partial<SessionUser> | undefined;
    if (user?.id && user.email && user.role) {
      req.user = { id: user.id, email: user.email, name: user.name ?? null, role: user.role };
    }
    next();
  };
}

export const requireUser: RequestHandler = (req, _res, next) => {
  if (!req.user) throw unauthorized('Please sign in');
  next();
};

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (req, _res, next) => {
    if (!req.user) throw unauthorized('Please sign in');
    if (!roles.includes(req.user.role)) throw forbidden();
    next();
  };
}

export const isStaff = (role: UserRole) => role === 'ADMIN' || role === 'STAFF';

/**
 * Staff can access every wedding; couples (CLIENT) only weddings they're members of.
 * With `ownerOnly`, viewers (e.g. parents) are refused: only staff and OWNER members pass.
 * Reads the wedding id from `req.params[param]`.
 */
export function requireWeddingAccess(
  db: Db,
  { param = 'weddingId', ownerOnly = false }: { param?: string; ownerOnly?: boolean } = {},
): RequestHandler {
  return async (req, _res, next) => {
    if (!req.user) throw unauthorized('Please sign in');
    if (isStaff(req.user.role)) return next();
    const weddingId = String(req.params[param]);
    const member = await db.weddingMember.findUnique({
      where: { weddingId_userId: { weddingId, userId: req.user.id } },
      select: { role: true },
    });
    if (!member) throw forbidden();
    if (ownerOnly && member.role !== 'OWNER') {
      throw forbidden('Only the couple can make changes. Ask them or your planner.');
    }
    next();
  };
}

/**
 * CSRF defence in depth for cookie-authenticated API writes: browsers always
 * send Origin on cross-site POST/PUT/PATCH/DELETE, so reject any that don't
 * match our host. (Session cookies are also SameSite=Lax.)
 */
export const requireSameOrigin: RequestHandler = (req, _res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const origin = req.get('origin');
  if (!origin) return next(); // non-browser clients (curl, tests) don't send Origin
  let host: string;
  try {
    host = new URL(origin).host;
  } catch {
    throw forbidden('Invalid origin');
  }
  if (host !== req.get('host')) throw forbidden('Cross-site request blocked');
  next();
};
