/**
 * API response shapes shared by the API and the web app.
 * Dates are ISO-8601 strings (JSON has no Date type).
 */

export interface MediaDto {
  url: string;
  alt: string;
  width: number | null;
  height: number | null;
}

export interface EventDto {
  id: string;
  name: string;
  startsAt: string;
  endsAt: string | null;
  venue: string;
  address: string | null;
  mapUrl: string | null;
}

export interface StoryBlockDto {
  id: string;
  title: string;
  body: string;
  /** One image renders as a framed photo; several as a carousel. */
  images: MediaDto[];
}

export interface PartyMemberDto {
  id: string;
  name: string;
  role: string | null;
  bio: string | null;
  photo: MediaDto | null;
}

export interface PartyGroupDto {
  id: string;
  title: string;
  members: PartyMemberDto[];
}

export interface EntourageGroupDto {
  id: string;
  title: string;
  members: { id: string; name: string }[];
}

export interface PublicWeddingDto {
  slug: string;
  partner1: string;
  partner2: string;
  headline: string | null;
  theme: Record<string, unknown>;
  timezone: string;
  rsvpDeadline: string | null;
  rsvpOpen: boolean;
  heroImage: MediaDto | null;
  entourageImage: MediaDto | null;
  events: EventDto[];
  story: StoryBlockDto[];
  party: PartyGroupDto[];
  entourage: EntourageGroupDto[];
}

export interface GuestRsvpDto {
  attending: boolean;
  mealChoice: string | null;
  dietaryNotes: string | null;
  respondedAt: string;
}

export interface InvitationGuestDto {
  id: string;
  name: string;
  isPlusOne: boolean;
  rsvp: GuestRsvpDto | null;
}

export interface InvitationViewDto {
  householdName: string;
  allowPlusOne: boolean;
  mealOptions: string[];
  rsvpDeadline: string | null;
  rsvpOpen: boolean;
  respondedAt: string | null;
  guests: InvitationGuestDto[];
}

export interface ApiErrorBody {
  error: string;
  details?: { path: string; message: string }[];
}
