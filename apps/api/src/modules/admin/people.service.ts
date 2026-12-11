import type { MeDto, MemberDto, UserDto } from '@wedding/shared';
import { badRequest, conflict, notFound } from '../../lib/errors';
import type { Db } from '../../lib/prisma';
import type { SessionUser } from '../auth/auth.config';
import type { AddMemberOutput, CreateStaffOutput, UpdateUserOutput } from './types';

type UserRow = {
  id: string;
  email: string;
  name: string | null;
  role: UserDto['role'];
  createdAt: Date;
};

const toUserDto = (u: UserRow): UserDto => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  createdAt: u.createdAt.toISOString(),
});

export class PeopleService {
  constructor(private readonly db: Db) {}

  async me(user: SessionUser): Promise<MeDto> {
    const row = await this.db.user.findUniqueOrThrow({
      where: { id: user.id },
      include: {
        memberships: {
          include: {
            wedding: { select: { id: true, slug: true, partner1: true, partner2: true } },
          },
        },
      },
    });
    return {
      ...toUserDto(row),
      weddings: row.memberships.map((m) => ({
        ...m.wedding,
        role: m.role,
        notifyOnRsvp: m.notifyOnRsvp,
      })),
    };
  }

  /** A member updates their own preferences for a wedding (e.g. RSVP emails). */
  async updateMyMembership(user: SessionUser, weddingId: string, notifyOnRsvp: boolean) {
    const member = await this.db.weddingMember.findUnique({
      where: { weddingId_userId: { weddingId, userId: user.id } },
    });
    if (!member) throw notFound('You’re not a member of this wedding');
    await this.db.weddingMember.update({ where: { id: member.id }, data: { notifyOnRsvp } });
    return { notifyOnRsvp };
  }

  // ── Couple access to a wedding ────────────────────────────────────────────

  async listMembers(weddingId: string): Promise<MemberDto[]> {
    const members = await this.db.weddingMember.findMany({
      where: { weddingId },
      orderBy: { createdAt: 'asc' },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
            sessions: { orderBy: { createdAt: 'desc' }, take: 1, select: { createdAt: true } },
          },
        },
      },
    });
    return members.map((m) => ({
      id: m.id,
      role: m.role,
      notifyOnRsvp: m.notifyOnRsvp,
      user: {
        id: m.user.id,
        email: m.user.email,
        name: m.user.name,
        lastSignInAt: m.user.sessions[0]?.createdAt.toISOString() ?? null,
      },
    }));
  }

  /** Gives someone access to a wedding, creating them as a CLIENT user if new. */
  async addMember(weddingId: string, input: AddMemberOutput): Promise<MemberDto> {
    const wedding = await this.db.wedding.findUnique({
      where: { id: weddingId },
      select: { id: true },
    });
    if (!wedding) throw notFound('Wedding not found');

    const user = await this.db.user.upsert({
      where: { email: input.email },
      create: { email: input.email, name: input.name || null, role: 'CLIENT' },
      update: {},
    });
    const existing = await this.db.weddingMember.findUnique({
      where: { weddingId_userId: { weddingId, userId: user.id } },
    });
    if (existing) throw conflict(`${input.email} already has access to this wedding`);

    await this.db.weddingMember.create({ data: { weddingId, userId: user.id, role: input.role } });
    const members = await this.listMembers(weddingId);
    return members.find((m) => m.user.id === user.id)!;
  }

  async removeMember(weddingId: string, memberId: string): Promise<void> {
    const member = await this.db.weddingMember.findFirst({ where: { id: memberId, weddingId } });
    if (!member) throw notFound('Member not found');
    await this.db.weddingMember.delete({ where: { id: memberId } });
  }

  // ── Agency team (ADMIN only) ──────────────────────────────────────────────

  async listUsers(): Promise<UserDto[]> {
    const users = await this.db.user.findMany({ orderBy: [{ role: 'asc' }, { email: 'asc' }] });
    return users.map(toUserDto);
  }

  async createStaff(input: CreateStaffOutput): Promise<UserDto> {
    const existing = await this.db.user.findUnique({ where: { email: input.email } });
    if (existing) throw conflict(`${input.email} already has an account (role: ${existing.role})`);
    const user = await this.db.user.create({
      data: { email: input.email, name: input.name || null, role: input.role },
    });
    return toUserDto(user);
  }

  async updateUser(actor: SessionUser, id: string, input: UpdateUserOutput): Promise<UserDto> {
    const user = await this.db.user.findUnique({ where: { id } });
    if (!user) throw notFound('User not found');
    if (input.role && input.role !== 'ADMIN' && user.role === 'ADMIN') {
      if (id === actor.id) throw badRequest('You can’t remove your own admin role');
      await this.assertAnotherAdmin(id);
    }
    const updated = await this.db.user.update({ where: { id }, data: input });
    return toUserDto(updated);
  }

  async deleteUser(actor: SessionUser, id: string): Promise<void> {
    if (id === actor.id) throw badRequest('You can’t delete your own account');
    const user = await this.db.user.findUnique({ where: { id } });
    if (!user) throw notFound('User not found');
    if (user.role === 'ADMIN') await this.assertAnotherAdmin(id);
    await this.db.user.delete({ where: { id } }); // cascades sessions, accounts, memberships
  }

  private async assertAnotherAdmin(exceptId: string) {
    const admins = await this.db.user.count({ where: { role: 'ADMIN', id: { not: exceptId } } });
    if (admins === 0) throw badRequest('There must always be at least one admin');
  }
}
