import { z } from 'zod';

/**
 * Invite codes look like `ABCD-2345`: two groups of 4 characters from an
 * alphabet without ambiguous characters (no 0/O, 1/I/L).
 */
export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const INVITE_CODE_PATTERN = /^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/;

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(INVITE_CODE_PATTERN, 'Enter the code printed on your invitation');

export const verifyInvitationSchema = z.object({
  code: inviteCodeSchema,
});
export type VerifyInvitationInput = z.infer<typeof verifyInvitationSchema>;

/** Optional free text: trimmed, and empty strings (blank form fields) become undefined. */
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

export const guestRsvpSchema = z.object({
  guestId: z.string().min(1),
  attending: z.boolean(),
  mealChoice: optionalText(100),
  dietaryNotes: optionalText(500),
});
export type GuestRsvpInput = z.infer<typeof guestRsvpSchema>;

export const plusOneSchema = z.object({
  name: z.string().trim().min(1, 'Enter your guest’s name').max(120),
  mealChoice: optionalText(100),
  dietaryNotes: optionalText(500),
});
export type PlusOneInput = z.infer<typeof plusOneSchema>;

export const submitRsvpSchema = z.object({
  /** One response per invited (non plus-one) guest on the invitation. */
  responses: z.array(guestRsvpSchema).min(1),
  /** Omit or null to bring no plus-one (removes a previously added one). */
  plusOne: plusOneSchema.nullish(),
  message: optionalText(2000),
});
export type SubmitRsvpInput = z.infer<typeof submitRsvpSchema>;
