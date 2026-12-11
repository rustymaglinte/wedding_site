import type { ExpressAuthConfig } from '@auth/express';
import { Router, type CookieOptions, type Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import {
  submitRsvpSchema,
  verifyInvitationSchema,
  type ApiErrorBody,
  type InvitationViewDto,
  type SubmitRsvpInput,
  type VerifyInvitationInput,
} from '@wedding/shared';
import type { Env } from '../../config/env';
import { unauthorized } from '../../lib/errors';
import { createSignedToken, verifySignedToken } from '../../lib/signed-token';
import { validateBody } from '../../middleware/validate';
import { isStaff, loadUser } from '../auth/auth.middleware';
import type { PublicService } from './public.service';

export const INVITE_COOKIE = 'wedding_invite';
const INVITE_TTL_SECONDS = 2 * 60 * 60; // 2 hours: long enough to fill the form.

interface InviteClaims {
  invitationId: string;
  slug: string;
}

type SlugParams = { slug: string };

export interface RsvpEvent {
  invitationId: string;
  view: InvitationViewDto;
  isUpdate: boolean;
  message?: string;
  baseUrl: string;
}

export function createPublicRouter(
  env: Env,
  service: PublicService,
  authConfig: ExpressAuthConfig,
  /** Called after a successful RSVP (e.g. to email the couple). Must not throw into the request. */
  onRsvp?: (event: RsvpEvent) => Promise<void>,
) {
  const router = Router({ mergeParams: true });

  const cookieOptions: CookieOptions = {
    httpOnly: true,
    secure: env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/public',
  };

  const tooMany = (message: string) => ({ error: message }) satisfies ApiErrorBody;

  // Guards invite-code guessing: few attempts per IP.
  const verifyLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: env.INVITE_VERIFY_LIMIT,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: tooMany('Too many attempts. Please wait a few minutes and try again.'),
  });

  // Looser limit on RSVP writes; they already require a valid invite cookie.
  const writeLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 30,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: tooMany('Too many requests. Please try again later.'),
  });

  /** The invitation id from a valid invite cookie for the wedding in the URL, if any. */
  function currentInvite(req: Request<SlugParams>): string | null {
    const token: unknown = req.cookies?.[INVITE_COOKIE];
    const claims =
      typeof token === 'string' ? verifySignedToken<InviteClaims>(token, env.AUTH_SECRET) : null;
    return claims && claims.slug === req.params.slug ? claims.invitationId : null;
  }

  function requireInvite(req: Request<SlugParams>): string {
    const invitationId = currentInvite(req);
    if (!invitationId) throw unauthorized('Please enter your invitation code first');
    return invitationId;
  }

  // Staff (signed in) can preview drafts and archived weddings.
  router.get('/weddings/:slug', loadUser(authConfig), async (req: Request<SlugParams>, res) => {
    const includeDrafts = req.user ? isStaff(req.user.role) : false;
    if (includeDrafts) res.set('Cache-Control', 'private, no-store');
    res.json(await service.getWedding(req.params.slug, { includeDrafts }));
  });

  router.post(
    '/weddings/:slug/invitations/verify',
    verifyLimiter,
    validateBody(verifyInvitationSchema),
    async (req: Request<SlugParams, unknown, VerifyInvitationInput>, res) => {
      const { invitationId, view } = await service.verifyInvitation(req.params.slug, req.body.code);
      const token = createSignedToken<InviteClaims>(
        { invitationId, slug: req.params.slug },
        env.AUTH_SECRET,
        INVITE_TTL_SECONDS,
      );
      res.cookie(INVITE_COOKIE, token, { ...cookieOptions, maxAge: INVITE_TTL_SECONDS * 1000 });
      res.json(view);
    },
  );

  // "Which invitation have I unlocked?" — null (not 401) when none, since that's the
  // normal state for a first-time visitor and shouldn't surface as an error.
  router.get('/weddings/:slug/invitation', async (req: Request<SlugParams>, res) => {
    const invitationId = currentInvite(req);
    res.json(invitationId ? await service.getInvitationView(invitationId) : null);
  });

  router.delete('/weddings/:slug/invitation', (_req, res) => {
    res.clearCookie(INVITE_COOKIE, cookieOptions);
    res.status(204).end();
  });

  router.put(
    '/weddings/:slug/rsvp',
    writeLimiter,
    validateBody(submitRsvpSchema),
    async (req: Request<SlugParams, unknown, SubmitRsvpInput>, res) => {
      const invitationId = requireInvite(req);
      const { view, isUpdate } = await service.submitRsvp(invitationId, req.body);
      res.json(view);
      // After responding: a slow or failing mail server never delays or breaks the guest's RSVP.
      if (onRsvp) {
        const baseUrl = (env.PUBLIC_URL ?? `${req.protocol}://${req.get('host')}`).replace(
          /\/$/,
          '',
        );
        onRsvp({ invitationId, view, isUpdate, message: req.body.message, baseUrl }).catch((err) =>
          req.log.error({ err }, 'RSVP notification failed'),
        );
      }
    },
  );

  return router;
}
