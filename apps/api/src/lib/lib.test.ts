import { describe, expect, it } from 'vitest';
import { inviteCodeSchema } from '@wedding/shared';
import { generateInviteCode } from './invite-code';
import { createSignedToken, verifySignedToken } from './signed-token';

const SECRET = 'x'.repeat(32);

describe('generateInviteCode', () => {
  it('produces codes that pass the shared validator', () => {
    for (let i = 0; i < 200; i++) {
      const code = generateInviteCode();
      expect(inviteCodeSchema.parse(code)).toBe(code);
    }
  });
});

describe('signed tokens', () => {
  it('round-trips a payload', () => {
    const token = createSignedToken({ id: 'abc' }, SECRET, 60);
    expect(verifySignedToken(token, SECRET)).toEqual({ id: 'abc' });
  });

  it('rejects a tampered payload', () => {
    const token = createSignedToken({ id: 'abc' }, SECRET, 60);
    const [, sig] = token.split('.');
    const forged = `${Buffer.from(JSON.stringify({ data: { id: 'evil' }, exp: 9e9 })).toString('base64url')}.${sig}`;
    expect(verifySignedToken(forged, SECRET)).toBeNull();
  });

  it('rejects a token signed with another secret', () => {
    const token = createSignedToken({ id: 'abc' }, 'y'.repeat(32), 60);
    expect(verifySignedToken(token, SECRET)).toBeNull();
  });

  it('rejects an expired token', () => {
    const issuedAt = Date.now() - 120_000;
    const token = createSignedToken({ id: 'abc' }, SECRET, 60, issuedAt);
    expect(verifySignedToken(token, SECRET)).toBeNull();
  });

  it.each(['', 'garbage', 'a.b.c', '.'])('rejects malformed token %j', (token) => {
    expect(verifySignedToken(token, SECRET)).toBeNull();
  });
});
