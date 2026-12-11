import { describe, expect, it } from 'vitest';
import { inviteCodeSchema, submitRsvpSchema } from './rsvp';
import { domainSchema } from './admin';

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

describe('domainSchema', () => {
  it.each([
    ['angelinaandbrad.com', 'angelinaandbrad.com'],
    ['  WWW.IvyAndNoah.PH ', 'www.ivyandnoah.ph'],
    ['https://example.com/path?x=1', 'example.com'],
    ['example.co.uk.', 'example.co.uk'],
  ])('%j → %j', (input, expected) => {
    expect(domainSchema.parse(input)).toBe(expected);
  });

  it.each(['localhost', 'example', '-bad.com', 'exa mple.com', 'a'.repeat(64) + '.com'])(
    'rejects %j',
    (input) => {
      expect(domainSchema.safeParse(input).success).toBe(false);
    },
  );
});
