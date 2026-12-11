import { z } from 'zod';
import { inviteCodeSchema } from './rsvp';
import { THEME_PRESET_IDS, type ThemePresetId } from './themes';

// ─── Common ───────────────────────────────────────────────────────────────────

export const USER_ROLES = ['ADMIN', 'STAFF', 'CLIENT'] as const;
export type UserRole = (typeof USER_ROLES)[number];
export const MEMBER_ROLES = ['OWNER', 'VIEWER'] as const;
export type MemberRole = (typeof MEMBER_ROLES)[number];
export const WEDDING_STATUSES = ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const;
export type WeddingStatus = (typeof WEDDING_STATUSES)[number];

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const optionalEmail = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .refine((v) => v === '' || z.string().email().safeParse(v).success, 'Enter a valid email address')
  .transform((v) => v || null)
  .nullish();

export const slugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'At least 3 characters')
  .max(60, 'At most 60 characters')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and single hyphens');

/**
 * A bare hostname like "angelinaandbrad.com" or "www.ivyandnoah.ph". Accepts a
 * pasted URL ("https://Example.com/") and normalises it.
 */
export const domainSchema = z
  .string()
  .trim()
  .toLowerCase()
  .transform((v) =>
    v
      .replace(/^https?:\/\//, '')
      .replace(/\/.*$/, '')
      .replace(/\.$/, ''),
  )
  .pipe(
    z
      .string()
      .max(253)
      .regex(
        /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/,
        'Enter a domain like angelinaandbrad.com',
      ),
  );

export const timezoneSchema = z.string().refine((tz) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}, 'Unknown timezone');

const name = (max = 120) => z.string().trim().min(1, 'Required').max(max);

// ─── Weddings ─────────────────────────────────────────────────────────────────

export const createWeddingSchema = z.object({
  slug: slugSchema,
  partner1: name(),
  partner2: name(),
  timezone: timezoneSchema.default('Asia/Manila'),
});
export type CreateWeddingInput = z.input<typeof createWeddingSchema>;

export const updateWeddingSchema = z
  .object({
    slug: slugSchema,
    partner1: name(),
    partner2: name(),
    headline: z.string().trim().max(200).nullable(),
    status: z.enum(WEDDING_STATUSES),
    timezone: timezoneSchema,
    rsvpDeadline: z.iso.datetime({ offset: true }).nullable(),
    mealOptions: z.array(z.string().trim().min(1).max(100)).max(20),
    theme: z.object({ preset: z.enum(THEME_PRESET_IDS as [ThemePresetId, ...ThemePresetId[]]) }),
    /** Photo ids from this wedding's library (or null to clear). */
    heroImageId: z.string().min(1).nullable(),
    entourageImageId: z.string().min(1).nullable(),
    /** Own domain (paid upgrade); null to remove. */
    customDomain: domainSchema.nullable(),
  })
  .partial();
export type UpdateWeddingInput = z.input<typeof updateWeddingSchema>;

export interface WeddingStatsDto {
  invitations: number;
  guests: number;
  responded: number;
  attending: number;
  declined: number;
  pending: number;
}

export interface WeddingSummaryDto {
  id: string;
  slug: string;
  partner1: string;
  partner2: string;
  status: WeddingStatus;
  timezone: string;
  firstEventAt: string | null;
  stats: WeddingStatsDto;
  updatedAt: string;
}

export interface WeddingDetailDto {
  id: string;
  slug: string;
  partner1: string;
  partner2: string;
  headline: string | null;
  status: WeddingStatus;
  timezone: string;
  rsvpDeadline: string | null;
  mealOptions: string[];
  theme: Record<string, unknown>;
  heroImageId: string | null;
  entourageImageId: string | null;
  customDomain: string | null;
  createdAt: string;
  updatedAt: string;
}

// ─── Invitations ──────────────────────────────────────────────────────────────

const guestNames = z
  .array(name())
  .min(1, 'Add at least one guest')
  .max(20, 'At most 20 guests per invitation');

export const createInvitationSchema = z.object({
  householdName: name(),
  guests: guestNames,
  allowPlusOne: z.boolean().default(false),
  email: optionalEmail,
  /** Optional: keep a code that's already printed. Generated when omitted. */
  code: inviteCodeSchema.optional(),
});
export type CreateInvitationInput = z.input<typeof createInvitationSchema>;

export const updateInvitationSchema = z
  .object({
    householdName: name(),
    allowPlusOne: z.boolean(),
    email: optionalEmail,
    /** Full list of invited guests. Existing guests keep their id (and RSVP). */
    guests: z
      .array(z.object({ id: z.string().optional(), name: name() }))
      .min(1, 'Add at least one guest')
      .max(20),
  })
  .partial();
export type UpdateInvitationInput = z.input<typeof updateInvitationSchema>;

export const importInvitationsSchema = z.object({
  rows: z.array(createInvitationSchema).min(1, 'Nothing to import').max(1000),
});
export type ImportInvitationsInput = z.input<typeof importInvitationsSchema>;

export type RsvpStatus = 'attending' | 'declined' | 'partial' | 'pending';

export interface AdminGuestDto {
  id: string;
  name: string;
  isPlusOne: boolean;
  rsvp: {
    attending: boolean;
    mealChoice: string | null;
    dietaryNotes: string | null;
    respondedAt: string;
  } | null;
}

export interface AdminInvitationDto {
  id: string;
  householdName: string;
  code: string;
  allowPlusOne: boolean;
  email: string | null;
  respondedAt: string | null;
  status: RsvpStatus;
  guests: AdminGuestDto[];
  messages: { id: string; body: string; createdAt: string }[];
  createdAt: string;
}

export interface InvitationListDto {
  stats: WeddingStatsDto;
  meals: Record<string, number>;
  invitations: AdminInvitationDto[];
}

// ─── People ───────────────────────────────────────────────────────────────────

export const addMemberSchema = z.object({
  email,
  name: z.string().trim().max(120).optional(),
  role: z.enum(MEMBER_ROLES).default('OWNER'),
});
export type AddMemberInput = z.input<typeof addMemberSchema>;

export interface MemberDto {
  id: string;
  role: MemberRole;
  notifyOnRsvp: boolean;
  user: { id: string; email: string; name: string | null; lastSignInAt: string | null };
}

export const createStaffSchema = z.object({
  email,
  name: z.string().trim().max(120).optional(),
  role: z.enum(['ADMIN', 'STAFF']).default('STAFF'),
});
export type CreateStaffInput = z.input<typeof createStaffSchema>;

export const updateUserSchema = z
  .object({ name: z.string().trim().max(120).nullable(), role: z.enum(USER_ROLES) })
  .partial();
export type UpdateUserInput = z.input<typeof updateUserSchema>;

export interface UserDto {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  createdAt: string;
}

export interface MeDto extends UserDto {
  weddings: {
    id: string;
    slug: string;
    partner1: string;
    partner2: string;
    role: MemberRole;
    notifyOnRsvp: boolean;
  }[];
}

/** A couple member's own preferences for a wedding. */
export const updateMembershipSchema = z.object({ notifyOnRsvp: z.boolean() });
export type UpdateMembershipInput = z.input<typeof updateMembershipSchema>;
