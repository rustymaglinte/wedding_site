import type { AdminInvitationDto, InvitationListDto } from '@wedding/shared';
import { Prisma } from '../../generated/prisma/client';
import { badRequest, conflict, notFound } from '../../lib/errors';
import { generateInviteCode } from '../../lib/invite-code';
import type { Db } from '../../lib/prisma';
import { computeStats, countMeals, invitationStatus } from './stats';
import type { CreateInvitationOutput, UpdateInvitationOutput } from './types';

const invitationInclude = {
  guests: {
    orderBy: [{ isPlusOne: 'asc' }, { createdAt: 'asc' }],
    include: { rsvp: true },
  },
  messages: { orderBy: { createdAt: 'asc' } },
} satisfies Prisma.InvitationInclude;

type InvitationRow = Prisma.InvitationGetPayload<{ include: typeof invitationInclude }>;
type Tx = Prisma.TransactionClient;

function toDto(inv: InvitationRow): AdminInvitationDto {
  return {
    id: inv.id,
    householdName: inv.householdName,
    code: inv.code,
    allowPlusOne: inv.allowPlusOne,
    email: inv.email,
    respondedAt: inv.respondedAt?.toISOString() ?? null,
    status: invitationStatus(inv.guests),
    guests: inv.guests.map((g) => ({
      id: g.id,
      name: g.name,
      isPlusOne: g.isPlusOne,
      rsvp: g.rsvp && {
        attending: g.rsvp.attending,
        mealChoice: g.rsvp.mealChoice,
        dietaryNotes: g.rsvp.dietaryNotes,
        respondedAt: g.rsvp.respondedAt.toISOString(),
      },
    })),
    messages: inv.messages.map((m) => ({
      id: m.id,
      body: m.body,
      createdAt: m.createdAt.toISOString(),
    })),
    createdAt: inv.createdAt.toISOString(),
  };
}

const isUniqueViolation = (err: unknown) =>
  err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002';

export class InvitationsService {
  constructor(private readonly db: Db) {}

  async list(weddingId: string): Promise<InvitationListDto> {
    const invitations = await this.db.invitation.findMany({
      where: { weddingId },
      orderBy: [{ householdName: 'asc' }],
      include: invitationInclude,
    });
    return {
      stats: computeStats(invitations),
      meals: countMeals(invitations),
      invitations: invitations.map(toDto),
    };
  }

  async create(weddingId: string, input: CreateInvitationOutput): Promise<AdminInvitationDto> {
    await this.assertWedding(weddingId);
    const [created] = await this.db.$transaction((tx) => this.createMany(tx, weddingId, [input]));
    return created!;
  }

  /** All-or-nothing bulk create (spreadsheet import). */
  async import(weddingId: string, rows: CreateInvitationOutput[]): Promise<AdminInvitationDto[]> {
    await this.assertWedding(weddingId);
    const codes = rows.map((r) => r.code).filter(Boolean);
    if (new Set(codes).size !== codes.length) {
      throw badRequest('The same code appears on more than one row');
    }
    return this.db.$transaction((tx) => this.createMany(tx, weddingId, rows), { timeout: 30_000 });
  }

  async update(
    weddingId: string,
    invitationId: string,
    input: UpdateInvitationOutput,
  ): Promise<AdminInvitationDto> {
    const existing = await this.find(weddingId, invitationId);
    const { guests, ...fields } = input;

    await this.db.$transaction(async (tx) => {
      await tx.invitation.update({ where: { id: invitationId }, data: fields });

      if (guests) {
        const invited = existing.guests.filter((g) => !g.isPlusOne);
        const invitedIds = new Set(invited.map((g) => g.id));
        for (const g of guests) {
          if (g.id && !invitedIds.has(g.id)) throw badRequest('Unknown guest on this invitation');
        }
        const keep = new Set(guests.map((g) => g.id).filter(Boolean));
        // Removed guests (and their RSVPs) are deleted; kept ones keep their RSVP.
        await tx.guest.deleteMany({
          where: { id: { in: invited.filter((g) => !keep.has(g.id)).map((g) => g.id) } },
        });
        for (const g of guests) {
          if (g.id) await tx.guest.update({ where: { id: g.id }, data: { name: g.name } });
          else await tx.guest.create({ data: { invitationId, name: g.name } });
        }
      }

      // Turning off plus-ones removes one the guest already added.
      if (fields.allowPlusOne === false) {
        await tx.guest.deleteMany({ where: { invitationId, isPlusOne: true } });
      }
    });

    return toDto(await this.find(weddingId, invitationId));
  }

  /** Issues a new code (e.g. if one was shared by mistake). The old code stops working. */
  async regenerateCode(weddingId: string, invitationId: string): Promise<AdminInvitationDto> {
    await this.find(weddingId, invitationId);
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        await this.db.invitation.update({
          where: { id: invitationId },
          data: { code: generateInviteCode() },
        });
        return toDto(await this.find(weddingId, invitationId));
      } catch (err) {
        if (!isUniqueViolation(err)) throw err;
      }
    }
    throw new Error('Could not generate a unique invite code');
  }

  async delete(weddingId: string, invitationId: string): Promise<void> {
    await this.find(weddingId, invitationId);
    await this.db.invitation.delete({ where: { id: invitationId } });
  }

  /** Spreadsheet of the guest list with codes, links and answers. */
  async exportCsv(weddingId: string, baseUrl: string): Promise<string> {
    const wedding = await this.db.wedding.findUnique({
      where: { id: weddingId },
      select: { slug: true, customDomain: true },
    });
    if (!wedding) throw notFound('Wedding not found');
    const { invitations } = await this.list(weddingId);
    // Weddings with their own domain get links on that domain.
    const linkFor = (code: string) =>
      wedding.customDomain
        ? `https://${wedding.customDomain}/rsvp?code=${code}`
        : `${baseUrl}/w/${wedding.slug}/rsvp?code=${code}`;

    const header = [
      'household',
      'guests',
      'plus_one_allowed',
      'email',
      'code',
      'invite_link',
      'status',
      'attending',
      'not_attending',
      'meals',
      'dietary_notes',
      'messages',
    ];
    const rows = invitations.map((inv) => {
      const invited = inv.guests.filter((g) => !g.isPlusOne);
      const attending = inv.guests.filter((g) => g.rsvp?.attending);
      return [
        inv.householdName,
        invited.map((g) => g.name).join('; '),
        inv.allowPlusOne ? 'yes' : 'no',
        inv.email ?? '',
        inv.code,
        linkFor(inv.code),
        inv.status,
        attending.map((g) => g.name).join('; '),
        inv.guests
          .filter((g) => g.rsvp && !g.rsvp.attending)
          .map((g) => g.name)
          .join('; '),
        attending
          .map((g) => g.rsvp?.mealChoice && `${g.name}: ${g.rsvp.mealChoice}`)
          .filter(Boolean)
          .join('; '),
        attending
          .map((g) => g.rsvp?.dietaryNotes && `${g.name}: ${g.rsvp.dietaryNotes}`)
          .filter(Boolean)
          .join('; '),
        inv.messages.map((m) => m.body).join(' | '),
      ];
    });
    return toCsv([header, ...rows]);
  }

  private async createMany(tx: Tx, weddingId: string, rows: CreateInvitationOutput[]) {
    const created: AdminInvitationDto[] = [];
    for (const [index, row] of rows.entries()) {
      const label = rows.length > 1 ? `Row ${index + 1} (${row.householdName}): ` : '';
      if (row.code) {
        const taken = await tx.invitation.findUnique({
          where: { code: row.code },
          select: { id: true },
        });
        if (taken) throw conflict(`${label}code ${row.code} is already in use`);
      }
      const code = row.code ?? (await this.freeCode(tx));
      const invitation = await tx.invitation.create({
        data: {
          weddingId,
          householdName: row.householdName,
          code,
          allowPlusOne: row.allowPlusOne,
          email: row.email ?? null,
          guests: { create: row.guests.map((name) => ({ name })) },
        },
        include: invitationInclude,
      });
      created.push(toDto(invitation));
    }
    return created;
  }

  /** A code not used by any invitation (31^8 space, so retries are vanishingly rare). */
  private async freeCode(tx: Tx): Promise<string> {
    for (let attempt = 0; attempt < 10; attempt++) {
      const code = generateInviteCode();
      const taken = await tx.invitation.findUnique({ where: { code }, select: { id: true } });
      if (!taken) return code;
    }
    throw new Error('Could not generate a unique invite code');
  }

  private async find(weddingId: string, invitationId: string): Promise<InvitationRow> {
    const invitation = await this.db.invitation.findFirst({
      where: { id: invitationId, weddingId },
      include: invitationInclude,
    });
    if (!invitation) throw notFound('Invitation not found');
    return invitation;
  }

  private async assertWedding(weddingId: string) {
    const wedding = await this.db.wedding.findUnique({
      where: { id: weddingId },
      select: { id: true },
    });
    if (!wedding) throw notFound('Wedding not found');
  }
}

/** RFC 4180 CSV with a BOM so Excel opens UTF-8 names (e.g. "Peña") correctly. */
export function toCsv(rows: string[][]): string {
  const cell = (value: string) => {
    // Neutralise spreadsheet formula injection (=, +, -, @ at the start of a cell).
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}
