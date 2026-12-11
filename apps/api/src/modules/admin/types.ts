import type { z } from 'zod';
import type {
  addMemberSchema,
  createInvitationSchema,
  createStaffSchema,
  createWeddingSchema,
  updateInvitationSchema,
  updateUserSchema,
  updateWeddingSchema,
} from '@wedding/shared';

export type {
  AdminInvitationDto,
  InvitationListDto,
  MeDto,
  MemberDto,
  UserDto,
  WeddingDetailDto,
  WeddingSummaryDto,
} from '@wedding/shared';

// Parsed (post-validation) shapes, as services receive them.
export type CreateWeddingSchemaOutput = z.output<typeof createWeddingSchema>;
export type UpdateWeddingSchemaOutput = z.output<typeof updateWeddingSchema>;
export type CreateInvitationOutput = z.output<typeof createInvitationSchema>;
export type UpdateInvitationOutput = z.output<typeof updateInvitationSchema>;
export type AddMemberOutput = z.output<typeof addMemberSchema>;
export type CreateStaffOutput = z.output<typeof createStaffSchema>;
export type UpdateUserOutput = z.output<typeof updateUserSchema>;
