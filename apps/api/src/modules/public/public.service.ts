import type { InvitationViewDto, PublicWeddingDto, SubmitRsvpInput } from '@wedding/shared';
import { badRequest, forbidden, notFound } from '../../lib/errors';
import type { Db } from '../../lib/prisma';
import {
  invitationViewInclude,
  isRsvpOpen,
  publicWeddingInclude,
  toInvitationViewDto,
  toPublicWeddingDto,
} from './public.mappers';

/** Same message for "no such code" and "code belongs to another wedding" so codes can't be probed. */
const INVITATION_NOT_FOUND = "We couldn't find an invitation with that code";

export class PublicService {
  constructor(private readonly db: Db) {}

  /** Published weddings only, unless `includeDrafts` (staff preview). */
  async getWedding(slug: string, { includeDrafts = false } = {}): Promise<PublicWeddingDto> {
    const wedding = await this.db.wedding.findFirst({
      where: { slug, ...(!includeDrafts && { status: 'PUBLISHED' as const }) },
      include: publicWeddingInclude,
    });
    if (!wedding) throw notFound('Wedding not found');
    return toPublicWeddingDto(wedding);
  }

  /** Minimal fields for link-preview meta tags. Returns null instead of throwing. */
  async getWeddingPreview(slug: string) {
    return this.db.wedding.findFirst({
      where: { slug, status: 'PUBLISHED' },
      select: {
        partner1: true,
        partner2: true,
        timezone: true,
        heroImage: { select: { url: true } },
        events: { orderBy: { sortOrder: 'asc' }, take: 1, select: { startsAt: true, venue: true } },
      },
    });
  }

  /** Looks up an invitation by code, scoped to a published wedding. Returns its id and view. */
  async verifyInvitation(slug: string, code: string) {
    const invitation = await this.db.invitation.findUnique({
      where: { code },
      include: { ...invitationViewInclude, wedding: { select: { slug: true, status: true } } },
    });
    if (
      !invitation ||
      invitation.wedding.slug !== slug ||
      invitation.wedding.status !== 'PUBLISHED'
    ) {
      throw notFound(INVITATION_NOT_FOUND);
    }
    return { invitationId: invitation.id, view: await this.getInvitationView(invitation.id) };
  }

  async getInvitationView(invitationId: string): Promise<InvitationViewDto> {
    const invitation = await this.db.invitation.findUnique({
      where: { id: invitationId },
      include: invitationViewInclude,
    });
    if (!invitation) throw notFound(INVITATION_NOT_FOUND);
    return toInvitationViewDto(invitation);
  }

  /**
   * Records (or updates) the household's RSVP. Every invited guest must get a
   * response; a plus-one is only allowed if the invitation permits it and at
   * least one invited guest is attending. Re-submitting replaces earlier answers.
   */
  async submitRsvp(
    invitationId: string,
    input: SubmitRsvpInput,
    now = new Date(),
  ): Promise<{ view: InvitationViewDto; isUpdate: boolean }> {
    const invitation = await this.db.invitation.findUnique({
      where: { id: invitationId },
      include: {
        wedding: { select: { rsvpDeadline: true, mealOptions: true } },
        guests: { select: { id: true, isPlusOne: true } },
      },
    });
    if (!invitation) throw notFound(INVITATION_NOT_FOUND);

    if (!isRsvpOpen(invitation.wedding.rsvpDeadline, now)) {
      throw forbidden('The RSVP deadline has passed. Please contact the couple directly.');
    }

    const invited = invitation.guests.filter((g) => !g.isPlusOne);
    const existingPlusOne = invitation.guests.find((g) => g.isPlusOne);

    const invitedIds = new Set(invited.map((g) => g.id));
    const answeredIds = new Set(input.responses.map((r) => r.guestId));
    if (answeredIds.size !== input.responses.length) {
      throw badRequest('Each guest can only be answered once');
    }
    if (
      answeredIds.size !== invitedIds.size ||
      [...answeredIds].some((id) => !invitedIds.has(id))
    ) {
      throw badRequest('Please answer for every guest on the invitation');
    }

    const { mealOptions } = invitation.wedding;
    const checkMeal = (meal: string | undefined, attending: boolean) => {
      if (!attending || mealOptions.length === 0) return undefined;
      if (!meal) throw badRequest('Please choose a meal for each attending guest');
      if (!mealOptions.includes(meal)) throw badRequest(`"${meal}" is not one of the meal options`);
      return meal;
    };

    const anyoneAttending = input.responses.some((r) => r.attending);
    if (input.plusOne) {
      if (!invitation.allowPlusOne) throw badRequest('This invitation does not include a plus-one');
      if (!anyoneAttending) throw badRequest('A plus-one can only come with an attending guest');
    }

    const responses = input.responses.map((r) => ({
      guestId: r.guestId,
      attending: r.attending,
      mealChoice: checkMeal(r.mealChoice, r.attending) ?? null,
      dietaryNotes: r.attending ? (r.dietaryNotes ?? null) : null,
    }));
    const plusOneMeal = input.plusOne ? checkMeal(input.plusOne.mealChoice, true) : undefined;

    await this.db.$transaction(async (tx) => {
      for (const { guestId, ...answer } of responses) {
        await tx.rsvp.upsert({
          where: { guestId },
          create: { guestId, ...answer, respondedAt: now },
          update: { ...answer, respondedAt: now },
        });
      }

      if (input.plusOne) {
        const answer = {
          attending: true,
          mealChoice: plusOneMeal ?? null,
          dietaryNotes: input.plusOne.dietaryNotes ?? null,
          respondedAt: now,
        };
        if (existingPlusOne) {
          await tx.guest.update({
            where: { id: existingPlusOne.id },
            data: {
              name: input.plusOne.name,
              rsvp: { upsert: { create: answer, update: answer } },
            },
          });
        } else {
          await tx.guest.create({
            data: {
              invitationId,
              name: input.plusOne.name,
              isPlusOne: true,
              rsvp: { create: answer },
            },
          });
        }
      } else if (existingPlusOne) {
        await tx.guest.delete({ where: { id: existingPlusOne.id } });
      }

      if (input.message) {
        await tx.invitationMessage.create({ data: { invitationId, body: input.message } });
      }

      await tx.invitation.update({ where: { id: invitationId }, data: { respondedAt: now } });
    });

    return {
      view: await this.getInvitationView(invitationId),
      isUpdate: invitation.respondedAt !== null,
    };
  }
}
