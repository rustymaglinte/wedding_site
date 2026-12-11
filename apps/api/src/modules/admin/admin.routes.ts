import { Router, type Request } from 'express';
import {
  addMemberSchema,
  createInvitationSchema,
  createStaffSchema,
  createWeddingSchema,
  importInvitationsSchema,
  updateInvitationSchema,
  updateUserSchema,
  updateWeddingSchema,
} from '@wedding/shared';
import type { Env } from '../../config/env';
import type { Db } from '../../lib/prisma';
import { validateBody } from '../../middleware/validate';
import {
  isStaff,
  requireRole,
  requireSameOrigin,
  requireUser,
  requireWeddingAccess,
} from '../auth/auth.middleware';
import { InvitationsService } from './invitations.service';
import { PeopleService } from './people.service';
import type {
  AddMemberOutput,
  CreateInvitationOutput,
  CreateStaffOutput,
  CreateWeddingSchemaOutput,
  UpdateInvitationOutput,
  UpdateUserOutput,
  UpdateWeddingSchemaOutput,
} from './types';
import { WeddingsService } from './weddings.service';

type W = { weddingId: string };
type WI = W & { invitationId: string };

/**
 * Authenticated API for the agency admin (and, in Phase 4, the couple dashboard).
 *
 * Access rules:
 *   ADMIN  – everything, incl. managing the agency team
 *   STAFF  – all weddings, guests and couple access
 *   CLIENT – reserved for the couple dashboard (Phase 4); no admin routes yet
 */
export function createAdminRouter(env: Env, db: Db) {
  const router = Router();
  const weddings = new WeddingsService(db);
  const invitations = new InvitationsService(db);
  const people = new PeopleService(db);
  const staff = requireRole('ADMIN', 'STAFF');
  const admin = requireRole('ADMIN');
  const weddingAccess = requireWeddingAccess(db);

  router.use(requireSameOrigin, requireUser);

  router.get('/me', async (req, res) => {
    res.json(await people.me(req.user!));
  });

  // ── Weddings ───────────────────────────────────────────────────────────────

  router.get('/weddings', async (req, res) => {
    const user = req.user!;
    if (isStaff(user.role)) return void res.json(await weddings.list());
    const me = await people.me(user);
    res.json(await weddings.list(me.weddings.map((w) => w.id)));
  });

  router.post(
    '/weddings',
    staff,
    validateBody(createWeddingSchema),
    async (req: Request<object, unknown, CreateWeddingSchemaOutput>, res) => {
      res.status(201).json(await weddings.create(req.body));
    },
  );

  router.get('/weddings/:weddingId', weddingAccess, async (req: Request<W>, res) => {
    res.json(await weddings.get(req.params.weddingId));
  });

  router.patch(
    '/weddings/:weddingId',
    staff,
    validateBody(updateWeddingSchema),
    async (req: Request<W, unknown, UpdateWeddingSchemaOutput>, res) => {
      res.json(await weddings.update(req.params.weddingId, req.body));
    },
  );

  router.delete('/weddings/:weddingId', admin, async (req: Request<W>, res) => {
    await weddings.delete(req.params.weddingId);
    res.status(204).end();
  });

  // ── Invitations / guests ───────────────────────────────────────────────────

  router.get('/weddings/:weddingId/invitations', weddingAccess, async (req: Request<W>, res) => {
    res.json(await invitations.list(req.params.weddingId));
  });

  router.get(
    '/weddings/:weddingId/invitations.csv',
    weddingAccess,
    async (req: Request<W>, res) => {
      const baseUrl = env.PUBLIC_URL ?? `${req.protocol}://${req.get('host')}`;
      const csv = await invitations.exportCsv(req.params.weddingId, baseUrl.replace(/\/$/, ''));
      res
        .type('text/csv; charset=utf-8')
        .attachment(`guest-list-${new Date().toISOString().slice(0, 10)}.csv`)
        .send(csv);
    },
  );

  router.post(
    '/weddings/:weddingId/invitations',
    staff,
    validateBody(createInvitationSchema),
    async (req: Request<W, unknown, CreateInvitationOutput>, res) => {
      res.status(201).json(await invitations.create(req.params.weddingId, req.body));
    },
  );

  router.post(
    '/weddings/:weddingId/invitations/import',
    staff,
    validateBody(importInvitationsSchema),
    async (req: Request<W, unknown, { rows: CreateInvitationOutput[] }>, res) => {
      const created = await invitations.import(req.params.weddingId, req.body.rows);
      res.status(201).json({ created: created.length, invitations: created });
    },
  );

  router.patch(
    '/weddings/:weddingId/invitations/:invitationId',
    staff,
    validateBody(updateInvitationSchema),
    async (req: Request<WI, unknown, UpdateInvitationOutput>, res) => {
      const { weddingId, invitationId } = req.params;
      res.json(await invitations.update(weddingId, invitationId, req.body));
    },
  );

  router.post(
    '/weddings/:weddingId/invitations/:invitationId/regenerate-code',
    staff,
    async (req: Request<WI>, res) => {
      const { weddingId, invitationId } = req.params;
      res.json(await invitations.regenerateCode(weddingId, invitationId));
    },
  );

  router.delete(
    '/weddings/:weddingId/invitations/:invitationId',
    staff,
    async (req: Request<WI>, res) => {
      await invitations.delete(req.params.weddingId, req.params.invitationId);
      res.status(204).end();
    },
  );

  // ── Couple access ──────────────────────────────────────────────────────────

  router.get('/weddings/:weddingId/members', staff, async (req: Request<W>, res) => {
    res.json(await people.listMembers(req.params.weddingId));
  });

  router.post(
    '/weddings/:weddingId/members',
    staff,
    validateBody(addMemberSchema),
    async (req: Request<W, unknown, AddMemberOutput>, res) => {
      res.status(201).json(await people.addMember(req.params.weddingId, req.body));
    },
  );

  router.delete(
    '/weddings/:weddingId/members/:memberId',
    staff,
    async (req: Request<W & { memberId: string }>, res) => {
      await people.removeMember(req.params.weddingId, req.params.memberId);
      res.status(204).end();
    },
  );

  // ── Agency team ────────────────────────────────────────────────────────────

  router.get('/users', admin, async (_req, res) => {
    res.json(await people.listUsers());
  });

  router.post(
    '/users',
    admin,
    validateBody(createStaffSchema),
    async (req: Request<object, unknown, CreateStaffOutput>, res) => {
      res.status(201).json(await people.createStaff(req.body));
    },
  );

  router.patch(
    '/users/:userId',
    admin,
    validateBody(updateUserSchema),
    async (req: Request<{ userId: string }, unknown, UpdateUserOutput>, res) => {
      res.json(await people.updateUser(req.user!, req.params.userId, req.body));
    },
  );

  router.delete('/users/:userId', admin, async (req: Request<{ userId: string }>, res) => {
    await people.deleteUser(req.user!, req.params.userId);
    res.status(204).end();
  });

  return router;
}
