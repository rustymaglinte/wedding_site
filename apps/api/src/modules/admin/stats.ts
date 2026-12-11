import type { RsvpStatus, WeddingStatsDto } from '@wedding/shared';

interface GuestLike {
  isPlusOne: boolean;
  rsvp: { attending: boolean; mealChoice?: string | null } | null;
}

/**
 * Household status from the invited (non plus-one) guests' answers:
 * nobody answered → pending, everyone declined → declined,
 * everyone attending → attending, anything else → partial.
 */
export function invitationStatus(guests: GuestLike[]): RsvpStatus {
  const invited = guests.filter((g) => !g.isPlusOne);
  const answered = invited.filter((g) => g.rsvp);
  if (answered.length === 0) return 'pending';
  if (answered.length < invited.length) return 'partial';
  if (answered.every((g) => g.rsvp!.attending)) return 'attending';
  if (answered.every((g) => !g.rsvp!.attending)) return 'declined';
  return 'partial';
}

export function computeStats(invitations: { guests: GuestLike[] }[]): WeddingStatsDto {
  const guests = invitations.flatMap((i) => i.guests);
  const attending = guests.filter((g) => g.rsvp?.attending).length;
  const declined = guests.filter((g) => g.rsvp && !g.rsvp.attending).length;
  return {
    invitations: invitations.length,
    guests: guests.length,
    responded: invitations.filter((i) => invitationStatus(i.guests) !== 'pending').length,
    attending,
    declined,
    pending: guests.length - attending - declined,
  };
}

/** Meal counts among attending guests, e.g. { Beef: 12, Fish: 7 }. */
export function countMeals(invitations: { guests: GuestLike[] }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const guest of invitations.flatMap((i) => i.guests)) {
    const meal = guest.rsvp?.attending ? guest.rsvp.mealChoice : null;
    if (meal) counts[meal] = (counts[meal] ?? 0) + 1;
  }
  return counts;
}
