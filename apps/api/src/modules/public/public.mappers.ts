import type { InvitationViewDto, MediaDto, PublicWeddingDto, StoryBlockDto } from '@wedding/shared';
import type { Prisma } from '../../generated/prisma/client';

/** Prisma `include` used to load everything the public wedding page shows. */
export const publicWeddingInclude = {
  heroImage: true,
  entourageImage: true,
  events: { orderBy: { sortOrder: 'asc' } },
  storyBlocks: {
    orderBy: { sortOrder: 'asc' },
    include: { images: { orderBy: { sortOrder: 'asc' }, include: { media: true } } },
  },
  partyGroups: {
    orderBy: { sortOrder: 'asc' },
    include: { members: { orderBy: { sortOrder: 'asc' }, include: { photo: true } } },
  },
  entourageGroups: {
    orderBy: { sortOrder: 'asc' },
    include: { members: { orderBy: { sortOrder: 'asc' } } },
  },
} satisfies Prisma.WeddingInclude;

type PublicWedding = Prisma.WeddingGetPayload<{ include: typeof publicWeddingInclude }>;
type MediaRow = NonNullable<PublicWedding['heroImage']>;

export const invitationViewInclude = {
  wedding: { select: { mealOptions: true, rsvpDeadline: true } },
  guests: {
    // Invited guests first (in the order they were added), then any plus-one.
    orderBy: [{ isPlusOne: 'asc' }, { createdAt: 'asc' }],
    include: { rsvp: true },
  },
} satisfies Prisma.InvitationInclude;

type InvitationView = Prisma.InvitationGetPayload<{ include: typeof invitationViewInclude }>;

export function isRsvpOpen(rsvpDeadline: Date | null, now = new Date()): boolean {
  return rsvpDeadline === null || now <= rsvpDeadline;
}

function toMedia(media: MediaRow | null): MediaDto | null {
  if (!media) return null;
  return { url: media.url, alt: media.alt, width: media.width, height: media.height };
}

export function toPublicWeddingDto(wedding: PublicWedding, now = new Date()): PublicWeddingDto {
  return {
    slug: wedding.slug,
    partner1: wedding.partner1,
    partner2: wedding.partner2,
    headline: wedding.headline,
    theme: (wedding.theme ?? {}) as Record<string, unknown>,
    timezone: wedding.timezone,
    rsvpDeadline: wedding.rsvpDeadline?.toISOString() ?? null,
    rsvpOpen: isRsvpOpen(wedding.rsvpDeadline, now),
    heroImage: toMedia(wedding.heroImage),
    entourageImage: toMedia(wedding.entourageImage),
    events: wedding.events.map((e) => ({
      id: e.id,
      name: e.name,
      startsAt: e.startsAt.toISOString(),
      endsAt: e.endsAt?.toISOString() ?? null,
      venue: e.venue,
      address: e.address,
      mapUrl: e.mapUrl,
    })),
    story: wedding.storyBlocks.map((s): StoryBlockDto => ({
      id: s.id,
      title: s.title,
      body: s.body,
      images: s.images.map((i) => toMedia(i.media)).filter((m): m is MediaDto => m !== null),
    })),
    party: wedding.partyGroups.map((g) => ({
      id: g.id,
      title: g.title,
      members: g.members.map((m) => ({
        id: m.id,
        name: m.name,
        role: m.role,
        bio: m.bio,
        photo: toMedia(m.photo),
      })),
    })),
    entourage: wedding.entourageGroups.map((g) => ({
      id: g.id,
      title: g.title,
      members: g.members.map((m) => ({ id: m.id, name: m.name })),
    })),
  };
}

export function toInvitationViewDto(
  invitation: InvitationView,
  now = new Date(),
): InvitationViewDto {
  return {
    householdName: invitation.householdName,
    allowPlusOne: invitation.allowPlusOne,
    mealOptions: invitation.wedding.mealOptions,
    rsvpDeadline: invitation.wedding.rsvpDeadline?.toISOString() ?? null,
    rsvpOpen: isRsvpOpen(invitation.wedding.rsvpDeadline, now),
    respondedAt: invitation.respondedAt?.toISOString() ?? null,
    guests: invitation.guests.map((g) => ({
      id: g.id,
      name: g.name,
      isPlusOne: g.isPlusOne,
      rsvp: g.rsvp
        ? {
            attending: g.rsvp.attending,
            mealChoice: g.rsvp.mealChoice,
            dietaryNotes: g.rsvp.dietaryNotes,
            respondedAt: g.rsvp.respondedAt.toISOString(),
          }
        : null,
    })),
  };
}
