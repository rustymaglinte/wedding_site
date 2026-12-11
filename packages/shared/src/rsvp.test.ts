import { describe, expect, it } from 'vitest';
import { inviteCodeSchema, submitRsvpSchema } from './rsvp';

describe('inviteCodeSchema', () => {
  it('accepts and normalises a valid code', () => {
    expect(inviteCodeSchema.parse(' abcd-2345 ')).toBe('ABCD-2345');
  });

  it.each(['ABCD2345', 'ABCD-0000', 'ABC-12345', 'ABCD-234I', ''])('rejects %s', (code) => {
    expect(inviteCodeSchema.safeParse(code).success).toBe(false);
  });
});

describe('submitRsvpSchema', () => {
  it('requires at least one guest response', () => {
    expect(submitRsvpSchema.safeParse({ responses: [] }).success).toBe(false);
  });

  it('accepts a minimal response', () => {
    const result = submitRsvpSchema.safeParse({ responses: [{ guestId: 'g1', attending: true }] });
    expect(result.success).toBe(true);
  });
});
