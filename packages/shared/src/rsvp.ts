import { z } from 'zod';

/**
 * Invite codes look like `ABCD-2345`: two groups of 4 characters from an
 * alphabet without ambiguous characters (no 0/O, 1/I/L).
 */
export const INVITE_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const inviteCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/, 'Enter the code printed on your invitation');

export const verifyInvitationSchema = z.object({
  code: inviteCodeSchema,
});
export type VerifyInvitationInput = z.infer<typeof verifyInvitationSchema>;

export const guestRsvpSchema = z.object({
  guestId: z.string().min(1),
  attending: z.boolean(),
  mealChoice: z.string().trim().max(100).optional(),
  dietaryNotes: z.string().trim().max(500).optional(),
});

export const submitRsvpSchema = z.object({
  responses: z.array(guestRsvpSchema).min(1),
  plusOneName: z.string().trim().max(120).optional(),
  message: z.string().trim().max(2000).optional(),
});
export type SubmitRsvpInput = z.infer<typeof submitRsvpSchema>;
