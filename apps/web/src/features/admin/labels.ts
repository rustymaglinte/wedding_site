import type { RsvpStatus } from '@wedding/shared';

export const RSVP_STATUS_LABEL: Record<RsvpStatus, string> = {
  attending: 'Attending',
  declined: 'Declined',
  partial: 'Partly answered',
  pending: 'No reply yet',
};
